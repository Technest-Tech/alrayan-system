<?php

namespace App\Services\System;

use App\Models\System\Lead;
use App\Models\System\LessonPackageAllocation;
use App\Models\System\StudentPackage;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Where students stand in their lesson packages: hours bought, used and left, and how many
 * lessons each package has held. Built for the teacher portal, so it deliberately carries
 * nothing financial — no price, currency, payment status or payment date, and not the package
 * notes either, which finance writes.
 */
class StudentPackageProgress
{
    /** Allocation hours are rounded to 2 decimals per lesson; PackageService allows the same gap. */
    private const FULL_TOLERANCE = 0.05;

    /**
     * Packages of each student, in number order. A student without a package deal yet gets an
     * empty list.
     *
     * @param  Collection<int, int>  $studentIds
     * @return Collection<int, list<array<string, mixed>>> keyed by student id
     */
    public function forStudents(Collection $studentIds): Collection
    {
        $enrolledIds = $studentIds->diff($this->awaitingEnrolment($studentIds))->values();

        // Zero-hour rows are legacy down-payment bills, not packages that hold lessons.
        $packages = StudentPackage::whereIn('student_id', $enrolledIds)
            ->where('package_hours', '>', 0)
            ->orderBy('package_number')
            // Not the model's consumed_hours accessor: that runs one query per package.
            ->get(['id', 'student_id', 'package_number', 'package_hours'])
            ->groupBy('student_id');

        $usage = $this->usage($packages->flatten(1)->pluck('id'));

        return $studentIds->mapWithKeys(fn (int $id) => [
            $id => $this->describe($packages->get($id, collect()), $usage),
        ]);
    }

    /**
     * The package the student is on now, out of the list forStudents() returned for them.
     *
     * @param  list<array<string, mixed>>  $packages
     * @return array<string, mixed>|null
     */
    public function current(array $packages): ?array
    {
        return collect($packages)->firstWhere('state', 'current') ?? (end($packages) ?: null);
    }

    /**
     * Lessons fill packages in number order, so the first one with room left is the current one:
     * everything before it is used up, everything after it has not been started.
     *
     * @param  Collection<int, StudentPackage>  $packages
     * @param  Collection<int, object>  $usage
     * @return list<array<string, mixed>>
     */
    private function describe(Collection $packages, Collection $usage): array
    {
        $currentFound = false;

        return $packages->map(function (StudentPackage $package) use ($usage, &$currentFound) {
            $row    = $usage->get($package->id);
            $hours  = (float) $package->package_hours;
            $used   = round((float) ($row->used ?? 0), 2);
            $isFull = $used >= $hours - self::FULL_TOLERANCE;

            $state = $isFull ? 'completed' : ($currentFound ? 'upcoming' : 'current');
            $currentFound = $currentFound || $state === 'current';

            return [
                'id'              => $package->id,
                'number'          => $package->package_number,
                'state'           => $state,
                'hours'           => $hours,
                'used_hours'      => $used,
                'remaining_hours' => $isFull ? 0.0 : round($hours - $used, 2),
                'lessons_count'   => (int) ($row->lessons ?? 0),
                'first_lesson_at' => $this->iso($row->first_at ?? null),
                'last_lesson_at'  => $this->iso($row->last_at ?? null),
            ];
        })->values()->all();
    }

    /**
     * Hours and lessons held by each package. A lesson split over a package boundary counts in
     * both, each with its own share of the hours.
     *
     * @param  Collection<int, int>  $packageIds
     * @return Collection<int, object> keyed by package id
     */
    private function usage(Collection $packageIds): Collection
    {
        if ($packageIds->isEmpty()) {
            return collect();
        }

        return LessonPackageAllocation::query()
            ->join('sys_lessons as l', 'l.id', '=', 'sys_lesson_package_allocations.lesson_id')
            ->whereIn('sys_lesson_package_allocations.package_id', $packageIds)
            ->groupBy('sys_lesson_package_allocations.package_id')
            ->selectRaw('sys_lesson_package_allocations.package_id as package_id')
            ->selectRaw('SUM(sys_lesson_package_allocations.hours) as used')
            ->selectRaw('COUNT(DISTINCT sys_lesson_package_allocations.lesson_id) as lessons')
            ->selectRaw('MIN(l.scheduled_at) as first_at, MAX(l.scheduled_at) as last_at')
            ->toBase()
            ->get()
            ->keyBy('package_id');
    }

    /**
     * Student::awaitingEnrolment() for many students at once. Until their lead is closed the
     * first package is a 1-hour placeholder, so showing it as "1 hour left" would be wrong.
     *
     * @param  Collection<int, int>  $studentIds
     * @return Collection<int, int>
     */
    private function awaitingEnrolment(Collection $studentIds): Collection
    {
        return Lead::whereIn('student_id', $studentIds)
            ->get(['student_id', 'status'])
            ->groupBy('student_id')
            ->reject(fn (Collection $leads) => $leads->contains('status', 'closed'))
            ->keys();
    }

    private function iso(?string $at): ?string
    {
        return $at ? Carbon::parse($at)->toIso8601ZuluString() : null;
    }
}
