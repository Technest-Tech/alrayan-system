<?php

namespace App\Services\System;

use App\Events\System\PackageCompleted;
use App\Models\System\Lesson;
use App\Models\System\LessonPackageAllocation;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PackageService
{
    /**
     * Package statuses that are protected from auto-deletion: a rebuild never removes
     * their row even if they end up with no lessons. They still fully re-shift/re-count
     * like any other package — protection is only about keeping the record, not freezing it.
     */
    private const PROTECTED_STATUSES = ['paid', 'suspended'];

    /**
     * A student's first package is #0 — the enrolment down payment. It carries real hours and
     * is consumed by lessons exactly like any other package, but it is created already `paid`
     * (and dated, so it counts as received revenue), so its lessons are paid from the start and
     * it never lands on the payments page as owed. Numbering then continues 1, 2, … on the
     * normal pending → paid lifecycle.
     */
    public const FIRST_PACKAGE_NUMBER = 0;

    /**
     * A package's hours determine whether it consumes lessons. `package_hours > 0` is a real
     * lesson package (a "slot" the engine fills) — which now includes #0. `package_hours <= 0`
     * is a legacy down-payment record kept only for backwards compatibility: it never consumes
     * and is never auto-deleted.
     */

    /**
     * Return a live package to satisfy the lesson FK at creation time.
     * The real chronological assignment is done afterwards by rebuild().
     */
    public function resolvePackageForLesson(Student $student, ?Carbon $lessonDate = null): StudentPackage
    {
        $live = StudentPackage::where('student_id', $student->id)
            ->where('package_hours', '>', 0)
            ->orderByDesc('package_number')
            ->first();
        if ($live) {
            return $live;
        }

        $trashed = StudentPackage::withTrashed()
            ->where('student_id', $student->id)
            ->where('package_hours', '>', 0)
            ->orderBy('package_number')
            ->first();
        if ($trashed) {
            $trashed->restore();
            return $trashed;
        }

        return $this->createPackage($student, $this->nextPackageNumber($student));
    }

    /** #0 for a student with no packages yet (the down payment), then 1, 2, … */
    private function nextPackageNumber(Student $student): int
    {
        $max = StudentPackage::withTrashed()->where('student_id', $student->id)->max('package_number');

        return $max === null ? self::FIRST_PACKAGE_NUMBER : ((int) $max) + 1;
    }

    /** Create a new package for the student, snapshotting current rates. */
    public function createPackage(Student $student, int $packageNumber, ?int $hours = null): StudentPackage
    {
        // #0 is the down payment, already collected at enrolment: it opens paid (and dated, so it
        // counts as received) rather than going to the payments page to be chased.
        $isDownPayment = $packageNumber === self::FIRST_PACKAGE_NUMBER;

        // A follow-on package continues the deal the student is already on, so it inherits the
        // size, price and currency of their latest real package. Re-deriving them from the
        // student row is what used to make an edited package silently revert to the enrolment
        // defaults (and a EUR student's next package flip to the row's USD default).
        $terms = $this->followOnTerms($student, $this->latestRealPackage($student));
        if ($hours !== null) {
            $terms['package_hours'] = $hours;
        }

        return StudentPackage::create([
            'student_id'     => $student->id,
            'package_number' => $packageNumber,
            ...$terms,
            'status'         => $isDownPayment ? 'paid' : 'pending',
            'paid_at'        => $isDownPayment ? now() : null,
        ]);
    }

    /** The student's highest-numbered real package, optionally only those numbered below $below. */
    private function latestRealPackage(Student $student, ?int $below = null): ?StudentPackage
    {
        return StudentPackage::withTrashed()
            ->where('student_id', $student->id)
            ->where('package_hours', '>', 0)
            ->when($below !== null, fn ($q) => $q->where('package_number', '<', $below))
            ->orderByDesc('package_number')
            ->first();
    }

    /**
     * Hours, price and currency for a package that continues after $previous.
     *
     * @return array{package_hours:int, tariff_at_time:int, currency:string}
     */
    private function followOnTerms(Student $student, ?StudentPackage $previous): array
    {
        return [
            'package_hours'  => $this->inheritedHours($student, $previous),
            'tariff_at_time' => $this->inheritedPrice($student, $previous),
            'currency'       => $previous?->currency ?: $student->currency,
        ];
    }

    /** Size for a package nobody sized: the previous one's, else the student's enrolment default. */
    private function inheritedHours(Student $student, ?StudentPackage $previous): int
    {
        if ($previous && (int) $previous->package_hours > 0) {
            return (int) $previous->package_hours;
        }

        // 1 is a floor, not a preference: a zero-hour package can never consume a lesson and
        // would stall the engine.
        return max(1, (int) $student->package_hours_default);
    }

    /**
     * Price for a package nobody priced. `monthly_price_minor` is THE package price — on the
     * student form `hourly_rate_minor` is the *teacher's* tariff, so reading that as a package
     * price is only ever right for lead-converted students, where the converter is what stored
     * the agreed package price in that column. Charging a manually-created student their
     * teacher's hourly rate was the old behaviour of an unguarded `?:` fallback.
     */
    private function inheritedPrice(Student $student, ?StudentPackage $previous): int
    {
        if ($previous) {
            return (int) $previous->tariff_at_time;
        }

        if ((int) $student->monthly_price_minor > 0) {
            return (int) $student->monthly_price_minor;
        }

        return $student->source === 'lead' ? (int) $student->hourly_rate_minor : 0;
    }

    /**
     * Ensure the student's first lesson package exists — this IS the "down payment": Package #0,
     * carrying the enrolled hours and opening already paid, so every lesson it swallows counts as
     * paid and it never appears as owed. Idempotent: returns the existing first lesson package if
     * one is already present (restoring it if it was soft-deleted).
     */
    public function ensureFirstPackage(Student $student, ?int $hours = null): StudentPackage
    {
        // Upgrade a legacy #0 (formerly a zero-hour bill) in place. This keeps its accounting
        // history while turning it into the real lesson package required by the current rules.
        $existing = StudentPackage::withTrashed()
            ->where('student_id', $student->id)
            ->where('package_number', self::FIRST_PACKAGE_NUMBER)
            ->first();

        if (! $existing) {
            // Students who took a trial under the previous numbering may already have #1 but no
            // #0. Reuse that lesson-bearing row so its lesson foreign keys remain intact.
            $existing = StudentPackage::withTrashed()
                ->where('student_id', $student->id)
                ->where('package_hours', '>', 0)
                ->orderBy('package_number')
                ->first();
        }

        if ($existing) {
            if ($existing->trashed()) {
                $existing->restore();
            }

            $resolvedHours = $hours
                ?? ((int) $existing->package_hours > 0
                    ? (int) $existing->package_hours
                    : max(1, (int) $student->package_hours_default));

            $existing->update([
                'package_number' => self::FIRST_PACKAGE_NUMBER,
                'package_hours'  => $resolvedHours,
                'status'         => 'paid',
                'paid_at'        => $existing->paid_at ?? now(),
            ]);

            return $existing->fresh();
        }

        return $this->createPackage($student, self::FIRST_PACKAGE_NUMBER, $hours);
    }

    /** Hours consumed in a package (allocation-based, split-aware). */
    public function calculateConsumedHours(int $packageId): float
    {
        return (float) LessonPackageAllocation::where('package_id', $packageId)->sum('hours');
    }

    /**
     * THE canonical engine. Re-walks every lesson chronologically and rebuilds package
     * assignments, splits, allocations and session numbers for one student.
     *
     * Rules:
     *  - Only CONSUMING statuses (attended / paid_absence / cancelled_by_student) fill hours.
     *  - A lesson that crosses a package limit is split: it fills the current package exactly
     *    to its limit and the overflow flows into the next package (created if needed).
     *  - EVERY package re-shifts — paid/suspended packages re-count exactly like pending ones,
     *    so an edit cascades through all of them (each keeps its own package_hours limit). Paid/
     *    suspended packages are only PROTECTED from auto-deletion, never frozen against re-shift.
     *  - session_number_hours = cumulative consuming-hours within the lesson's (first) package.
     *    Non-consuming lessons keep a package pointer with 0 hours and no allocation.
     */
    public function rebuild(Student $student): void
    {
        $completedPackageIds = [];
        $fullBefore          = [];

        DB::transaction(function () use ($student, &$completedPackageIds, &$fullBefore) {
            // Serialize concurrent rebuilds for the same student.
            Student::whereKey($student->id)->lockForUpdate()->first();

            $packages = StudentPackage::withTrashed()
                ->where('student_id', $student->id)
                ->orderBy('package_number')
                ->get();

            // Every rebuild re-detects every full package, so remember which were full already:
            // only a package that fills up in THIS rebuild is news to the teacher.
            $fullBefore = $this->fullPackageIds($packages);

            // Every package is re-shiftable: drop all allocations and rebuild from scratch.
            $allPackageIds = $packages->pluck('id')->all();
            $heldLessons   = [];
            if ($allPackageIds) {
                $heldLessons = LessonPackageAllocation::whereIn('package_id', $allPackageIds)
                    ->distinct()
                    ->pluck('package_id')
                    ->flip()
                    ->all();
                LessonPackageAllocation::whereIn('package_id', $allPackageIds)->delete();
            }

            // Real lesson packages (hours > 0), in number order, are the slots we refill first
            // (new ones appended). Legacy 0-hour down-payment rows are never slots — they don't
            // consume lessons.
            $slots      = $packages
                ->where('package_hours', '>', 0)
                ->sortBy('package_number')
                ->values();
            $slotIndex  = 0;
            // Seed one below #0 when the student has no packages at all, so the first package the
            // engine has to invent is the paid down payment rather than a pending #1.
            $highest    = $packages->max('package_number');
            $maxNumber  = $highest === null ? self::FIRST_PACKAGE_NUMBER - 1 : (int) $highest;
            $firstNumber = (int) ($packages->min('package_number') ?? self::FIRST_PACKAGE_NUMBER);

            // Until the lead is closed there is no deal: the first package is only a placeholder
            // (1 hour, since nobody has entered a size yet). Lessons wait in it rather than
            // "completing" it — which raised a package-completed task, told the teacher and put a
            // new unpaid package on the payments page for a student who had only tried the
            // academy. Closing the lead sizes the package and the next rebuild counts as normal.
            $awaitingEnrolment = $student->awaitingEnrolment();
            $limitOf = fn (StudentPackage $pkg): int => $awaitingEnrolment && (int) $pkg->package_number === $firstNumber
                ? PHP_INT_MAX
                : max(1, (int) $pkg->package_hours) * 60;

            $nextPackage = function () use (&$slots, &$slotIndex, &$maxNumber, $student, $heldLessons, $firstNumber) {
                if ($slotIndex < $slots->count()) {
                    $pkg = $slots[$slotIndex++];
                    // An untouched follow-on package the engine opened ahead of time only carries
                    // the terms of the moment it was opened — often a 1-hour USD placeholder from
                    // before the lead was closed, binned when #0 grew and restored here once #0
                    // ran out. It has held no lessons yet, so start it on the current deal.
                    $untouched = $pkg->trashed() || ! isset($heldLessons[$pkg->id]);
                    if ($pkg->trashed()) {
                        $pkg->restore();
                    }
                    if ($untouched && ! $pkg->is_manual && $pkg->status === 'pending'
                        && (int) $pkg->package_number > $firstNumber) {
                        $terms = $this->followOnTerms(
                            $student,
                            $this->latestRealPackage($student, (int) $pkg->package_number),
                        );
                        $pkg->fill($terms);
                        if ($pkg->isDirty()) {
                            $pkg->save();
                        }
                    }
                    return $pkg;
                }
                $maxNumber++;
                // No size passed on purpose: createPackage() carries the student's latest package
                // forward, so an overflow package matches the deal they are actually on rather
                // than resetting to the enrolment default.
                return $this->createPackage($student, $maxNumber);
            };

            $lessons = Lesson::where('student_id', $student->id)
                ->orderBy('scheduled_at')
                ->orderBy('id')
                ->get();

            $current        = null;   // StudentPackage currently being filled
            $currentMin     = 0;      // minutes already placed in $current
            $usedPackageIds = [];
            $allocRows      = [];
            $lessonUpdates  = [];
            $now            = now()->toDateTimeString();

            foreach ($lessons as $lesson) {
                $duration = (int) $lesson->duration_minutes;

                if (!$lesson->isConsuming()) {
                    if ($current === null) { $current = $nextPackage(); $currentMin = 0; }
                    $lessonUpdates[$lesson->id] = ['package_id' => $current->id, 'session_number_hours' => 0];
                    $usedPackageIds[$current->id] = true;
                    continue;
                }

                $remaining = $duration;
                if ($remaining <= 0) {
                    continue;
                }

                $firstPkgId = null; $firstCum = null; $ordinal = 0;

                while ($remaining > 0) {
                    if ($current === null) { $current = $nextPackage(); $currentMin = 0; }
                    $limit = $limitOf($current);

                    if ($currentMin >= $limit) {
                        $completedPackageIds[$current->id] = true;
                        $current = $nextPackage(); $currentMin = 0;
                        $limit = $limitOf($current);
                    }

                    $place = min($remaining, $limit - $currentMin);
                    $currentMin += $place;
                    $ordinal++;
                    $cum = round($currentMin / 60, 2);

                    $allocRows[] = [
                        'lesson_id'        => $lesson->id,
                        'package_id'       => $current->id,
                        'hours'            => round($place / 60, 2),
                        'cumulative_hours' => $cum,
                        'ordinal'          => $ordinal,
                        'created_at'       => $now,
                        'updated_at'       => $now,
                    ];
                    $usedPackageIds[$current->id] = true;
                    if ($firstPkgId === null) { $firstPkgId = $current->id; $firstCum = $cum; }

                    $remaining -= $place;
                    if ($currentMin >= $limit && $remaining > 0) {
                        $completedPackageIds[$current->id] = true;
                        $current = $nextPackage(); $currentMin = 0;
                    }
                }

                $lessonUpdates[$lesson->id] = ['package_id' => $firstPkgId, 'session_number_hours' => $firstCum];
            }

            // A package that ended exactly full is complete. Nothing overflowed into a
            // successor, so open the next one here: a finished package with no pending
            // follow-up leaves the student invisible on the payments page even though the
            // completion task is telling support to chase them for the next one.
            if ($current !== null && $currentMin >= $limitOf($current)) {
                $completedPackageIds[$current->id] = true;

                $next = $nextPackage();
                // Marked used so the cleanup below keeps this (still empty) package alive.
                $usedPackageIds[$next->id] = true;
            }

            foreach ($lessonUpdates as $lessonId => $vals) {
                Lesson::whereKey($lessonId)->update($vals); // query-builder update = no model events / no log spam
            }
            if ($allocRows) {
                LessonPackageAllocation::insert($allocRows);
            }

            // Keep used packages live, paid/suspended ones protected, the first package (the down
            // payment, collected upfront) always kept, legacy 0-hour rows always kept, and any
            // package a human created or edited always kept; soft-delete the rest.
            foreach (StudentPackage::withTrashed()->where('student_id', $student->id)->get() as $p) {
                $isProtected = ((int) $p->package_number === $firstNumber && is_null($p->deleted_at))
                    || ((int) $p->package_hours <= 0)
                    || ($p->is_manual && is_null($p->deleted_at))
                    || (in_array($p->status, self::PROTECTED_STATUSES, true) && is_null($p->deleted_at));
                if (isset($usedPackageIds[$p->id]) || $isProtected) {
                    if ($p->trashed()) { $p->restore(); }
                } elseif (!$p->trashed()) {
                    $p->delete();
                }
            }
        });

        // Dispatch after commit so a rolled-back tx never spawns a task. Idempotent downstream.
        foreach (array_keys($completedPackageIds) as $pid) {
            $pkg = StudentPackage::find($pid);
            // A pending package running out needs chasing — and so does the down payment #0, whose
            // completion is exactly the moment the student moves onto the normal payable packages.
            // Later already-settled packages stay quiet.
            $worthATask = $pkg && ($pkg->status === 'pending'
                || (int) $pkg->package_number === self::FIRST_PACKAGE_NUMBER);
            if ($worthATask) {
                PackageCompleted::dispatch($pkg);
            }
            // The teacher hears about any package running out, paid or not — but only once.
            if ($pkg && ! isset($fullBefore[$pid])) {
                app(TeacherNotifier::class)->packageCompleted($pkg);
            }
        }
    }

    /**
     * Ids of real packages whose current allocations reach their hour limit. Allocation hours are
     * rounded to 2 decimals per lesson, so the sum is compared with a small tolerance.
     *
     * @param  Collection<int, StudentPackage>  $packages
     * @return array<int, true>
     */
    private function fullPackageIds(Collection $packages): array
    {
        $limits = $packages->where('package_hours', '>', 0)->pluck('package_hours', 'id');
        if ($limits->isEmpty()) {
            return [];
        }

        $consumed = LessonPackageAllocation::whereIn('package_id', $limits->keys())
            ->groupBy('package_id')
            ->selectRaw('package_id, SUM(hours) as total')
            ->pluck('total', 'package_id');

        $full = [];
        foreach ($consumed as $id => $total) {
            if ((float) $total >= (int) $limits[$id] - 0.05) {
                $full[$id] = true;
            }
        }

        return $full;
    }

    // ── Backwards-compatible shims (all consumption mutations funnel into rebuild) ──

    public function recalculateSessionNumbers(int $packageId): void
    {
        $pkg = StudentPackage::withTrashed()->find($packageId);
        if ($pkg && $pkg->student) {
            $this->rebuild($pkg->student);
        }
    }

    public function repackage(Student $student): void
    {
        $this->rebuild($student);
    }
}
