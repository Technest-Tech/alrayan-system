<?php

namespace App\Services\System;

use App\Models\System\Guardian;
use App\Models\System\Lead;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\User;
use App\Support\System\IdentityEmail;
use Illuminate\Support\Facades\DB;

class LeadToStudentConverter
{
    public function __construct(
        private PackageService $packages,
        private UserProvisioner $provisioner,
        private TeacherNotifier $teacherNotifier,
        private TreasuryAutoPoster $treasury,
    ) {}

    public function convert(Lead $lead, array $studentData): Student
    {
        return DB::transaction(function () use ($lead, $studentData) {
            // Resolve or create guardian for child students
            $guardianId = null;
            if (($studentData['student_type'] ?? null) === 'child') {
                if (!empty($studentData['guardian_id'])) {
                    $guardianId = $studentData['guardian_id'];
                } else {
                    $guardian   = Guardian::create([
                        'name'     => $studentData['guardian_name'],
                        'whatsapp' => $studentData['guardian_whatsapp'],
                    ]);
                    $guardianId = $guardian->id;
                }
            }

            // Package-based enrollment: the entered hours/price seed the student's
            // package defaults and the first pending package (no monthly pricing).
            $packageHours = max(1, (int) ($studentData['package_hours'] ?? 1));
            $studentData['package_hours_default'] = $packageHours;
            $studentData['hourly_rate_minor']     = (int) ($studentData['package_price_minor'] ?? 0);

            unset(
                $studentData['guardian_name'],
                $studentData['guardian_whatsapp'],
                $studentData['package_hours'],
                $studentData['package_price_minor'],
            );

            // The quick "Closed" flow only sends package_hours + price. Any enrollment key that
            // wasn't supplied (or came through null) must NOT overwrite the value the student was
            // already provisioned with at lead-creation time — so drop those keys before updating.
            foreach (['course_id', 'assigned_teacher_id', 'timezone', 'student_type', 'session_duration_min', 'currency'] as $optional) {
                if (array_key_exists($optional, $studentData) && $studentData[$optional] === null) {
                    unset($studentData[$optional]);
                }
            }
            // Only (re)set guardianship when student_type was explicitly supplied (full form).
            if (array_key_exists('student_type', $studentData)) {
                $studentData['guardian_id'] = $guardianId;
            }
            // Closing finalises payment → the student becomes active.
            $studentData['status'] = 'active';

            // A lead provisions a student (+ user) at creation, so normally we finalise that
            // existing record. Legacy/factory leads without one fall back to a fresh student.
            $student = $lead->student;
            if ($student) {
                $student->update($studentData);
            } else {
                // No provisioned student → also mint the unified `users` identity row,
                // otherwise the converted student is invisible in the user directory.
                // users.email is unique — an address already taken falls back to a synthesized one.
                $email = $lead->email && ! User::where('email', $lead->email)->exists()
                    ? $lead->email
                    : IdentityEmail::forStudent($lead->name);
                $user  = $this->provisioner->create([
                    'name'     => $lead->name,
                    'email'    => $email,
                    'whatsapp' => $lead->whatsapp,
                    'status'   => $studentData['status'] ?? 'active',
                ], 'student');

                // Defaults cover the quick-close path where enrollment fields weren't collected.
                $student = Student::create(array_merge([
                    'user_id'              => $user->id,
                    'name'                 => $lead->name,
                    'email'                => $email,
                    'whatsapp'             => $lead->whatsapp,
                    'country'              => $lead->country,
                    'lead_id'              => $lead->id,
                    'timezone'             => 'UTC',
                    'student_type'         => 'adult',
                    'session_duration_min' => 30,
                ], $studentData));
            }

            // Closed before the rebuild below: until then the engine treats the student as only
            // trying the academy and won't let their first package fill up.
            $lead->update([
                'status'                  => 'closed',
                'converted_to_student_id' => $student->id,
                'student_id'              => $student->id,
            ]);

            // The student's down payment IS lesson Package #0: a real package carrying the enrolled
            // hours that opens already paid. ensureFirstPackage also upgrades the legacy forms of
            // this record (#0 with zero hours, or a trial package numbered #1) without losing lessons.
            $lessonPackage = $this->packages->ensureFirstPackage($student, $packageHours);
            $lessonPackage->update([
                'package_hours'  => $packageHours,
                'tariff_at_time' => $student->hourly_rate_minor,
                'currency'       => $student->currency,
                'status'         => 'paid',
                'paid_at'        => $lessonPackage->paid_at ?? now(),
            ]);
            $this->packages->rebuild($student);
            // Closing the lead is when the down payment is collected. #0 usually opened "paid"
            // back at the trial lesson, so there is no status change for the observer to see.
            $this->teacherNotifier->packagePaid($lessonPackage);
            rescue(fn () => $this->treasury->syncPackage($lessonPackage, moneyJustMoved: true));

            return $student;
        });
    }

    /**
     * A closed lead's package figures as the package stores them (price in minor units).
     *
     * @return array{package_hours:int, tariff_at_time:int, currency:?string}
     */
    public function termsOf(Lead $lead): array
    {
        return [
            'package_hours'  => (int) $lead->package_hours,
            'tariff_at_time' => (int) round((float) $lead->subscription_price * 100),
            'currency'       => $lead->currency ? strtoupper($lead->currency) : null,
        ];
    }

    /**
     * The hours, price and currency on a closed lead are the deal the student enrolled on, and
     * package #0 carries that deal. Correcting them on the lead used to save on the lead alone:
     * the form said 5 hours while the package went on counting 4, which looked like the system
     * refusing the edit.
     *
     * Only what this save actually changed is carried over — re-saving a lead to fix a phone
     * number must not undo a package someone corrected on the payments page since. A cleared box
     * means "no figure on file", never 0 hours or a free package.
     *
     * @param  array{package_hours:int, tariff_at_time:int, currency:?string}  $before  termsOf() before the edit
     */
    public function applyEditedTerms(Lead $lead, array $before): void
    {
        $student = $lead->student;
        if (! $student || $lead->status !== 'closed') {
            return;
        }

        $changed = array_filter(
            array_diff_assoc($this->termsOf($lead), $before),
            fn ($value) => is_string($value) ? $value !== '' : (int) $value > 0,
        );
        if (! $changed) {
            return;
        }

        $first = StudentPackage::where('student_id', $student->id)
            ->where('package_hours', '>', 0)
            ->orderBy('package_number')
            ->first();
        if (! $first) {
            return;
        }

        // The student's defaults follow, as at conversion, so packages opened later inherit them.
        $student->update(array_filter([
            'package_hours_default' => $changed['package_hours'] ?? null,
            'hourly_rate_minor'     => $changed['tariff_at_time'] ?? null,
            'currency'              => $changed['currency'] ?? null,
        ], fn ($value) => $value !== null));

        $first->update($changed);

        // New hours re-shift every lesson; a new price or currency reaches a follow-on package the
        // engine opened ahead of time and nobody has touched yet.
        $this->packages->rebuild($student->fresh());
    }
}
