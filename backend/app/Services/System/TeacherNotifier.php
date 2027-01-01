<?php

namespace App\Services\System;

use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\User;
use App\Support\System\NotificationTypes;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * In-app notifications for a student's teachers: a student assigned to them, a package paid, a
 * package used up. A student shared by several teachers notifies each of them, because every
 * one of them teaches from the same package.
 *
 * Each one waits for the surrounding transaction to commit, so a rolled-back save never
 * notifies and the message reads committed data — enrolment creates the student's first
 * package in the same transaction that assigns the teacher, for one.
 *
 * The English title/body are a fallback; the panel renders these types from `payload` in
 * the teacher's own language. Prices are never included: pricing is finance-only.
 */
class TeacherNotifier
{
    /**
     * @param  list<int>|null  $teacherIds  Only these teachers (ones just added to a shared
     *                                      student); by default the student's main teacher.
     */
    public function studentAssigned(Student $student, ?array $teacherIds = null): void
    {
        $this->afterCommit(function () use ($student, $teacherIds) {
            $student = $student->fresh();
            if (! $student) {
                return;
            }

            $teachers = $teacherIds === null
                ? collect([$student->assignedTeacher?->user])->filter()
                : $this->teacherUsersFor($student, $teacherIds);

            if ($teachers->isEmpty()) {
                return;
            }

            $hours = $this->currentPackageHours($student);

            foreach ($teachers as $teacher) {
                NotificationService::push(
                    $teacher,
                    NotificationTypes::TEACHER_STUDENT_ASSIGNED,
                    'New student assigned',
                    "{$student->name} has been assigned to you." . ($hours > 0 ? " Package: {$hours} hours." : ''),
                    $this->studentLink($student),
                    [
                        'student_id'    => $student->id,
                        'student_name'  => $student->name,
                        'package_hours' => $hours,
                    ],
                );
            }
        });
    }

    public function packagePaid(StudentPackage $package): void
    {
        $this->afterCommit(function () use ($package) {
            $package = $package->fresh();
            // Reset to pending again before the commit: nothing was paid after all.
            if (! $package || $package->status !== 'paid') {
                return;
            }

            $this->pushForPackage(
                $package,
                NotificationTypes::TEACHER_PACKAGE_PAID,
                'New package paid',
                fn (string $name, string $label) => "{$name} paid {$label} ({$package->package_hours} hours).",
            );
        });
    }

    public function packageCompleted(StudentPackage $package): void
    {
        $this->afterCommit(function () use ($package) {
            $package = $package->fresh();
            if (! $package) {
                return;
            }

            $this->pushForPackage(
                $package,
                NotificationTypes::TEACHER_PACKAGE_COMPLETED,
                'Package completed',
                fn (string $name, string $label) => "{$name} has finished {$label} ({$package->package_hours} hours).",
            );
        });
    }

    /**
     * One notification per package and event, ever: the engine re-detects a full package on
     * every later lesson edit, and a package can be reset to pending and paid again.
     */
    private function pushForPackage(StudentPackage $package, string $type, string $title, callable $body): void
    {
        $student  = $package->student;
        $teachers = $this->teacherUsersFor($student);
        if ($teachers->isEmpty()) {
            return;
        }

        $label = (int) $package->package_number === PackageService::FIRST_PACKAGE_NUMBER
            ? 'the down-payment package'
            : "package #{$package->package_number}";

        foreach ($teachers as $teacher) {
            NotificationService::pushOnce(
                $teacher,
                $type,
                $title,
                $body($student->name, $label),
                $this->studentLink($student) . "&package={$package->id}",
                [
                    'student_id'     => $student->id,
                    'student_name'   => $student->name,
                    'package_id'     => $package->id,
                    'package_number' => (int) $package->package_number,
                    'package_hours'  => (int) $package->package_hours,
                ],
            );
        }
    }

    /**
     * Runs once the save has committed — and from then on it is final. A notification that
     * fails there must not surface as an error: the form would report a failed save that in
     * fact went through, and the retry would create the student a second time.
     */
    private function afterCommit(callable $notify): void
    {
        DB::afterCommit(fn () => rescue($notify));
    }

    /**
     * The accounts of the student's teachers: the main one and those who share the student.
     *
     * @param  list<int>|null  $only  Keep just these teacher ids.
     * @return Collection<int, User>
     */
    private function teacherUsersFor(?Student $student, ?array $only = null): Collection
    {
        if (! $student) {
            return collect();
        }

        return collect([$student->assignedTeacher])
            ->concat($student->additionalTeachers()->get())
            ->filter()
            ->when($only !== null, fn (Collection $teachers) => $teachers->whereIn('id', $only))
            ->unique('id')
            ->map(fn ($teacher) => $teacher->user)
            ->filter()
            ->values();
    }

    /** The deal the student is on: their latest real package, else the enrolment default. */
    private function currentPackageHours(Student $student): int
    {
        $latest = StudentPackage::where('student_id', $student->id)
            ->where('package_hours', '>', 0)
            ->orderByDesc('package_number')
            ->value('package_hours');

        return (int) ($latest ?? $student->package_hours_default ?? 0);
    }

    /** Opens the teacher's My Students page on this student. */
    private function studentLink(Student $student): string
    {
        return "/teacher/students?student={$student->id}";
    }
}
