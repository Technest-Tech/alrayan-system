<?php

namespace App\Services\System;

use App\Models\System\Student;

/**
 * Sets the teachers who share a student with the student's main teacher.
 *
 * The main teacher stays on sys_students.assigned_teacher_id; this only writes the additional
 * ones. Every screen that saves a student goes through here, so the list is cleaned the same way
 * everywhere and a teacher who has just been given a student is told about it.
 */
class StudentTeachers
{
    public function __construct(private TeacherNotifier $notifier) {}

    /**
     * @param  array<int, int|string>  $teacherIds  The full list wanted after the save.
     */
    public function sync(Student $student, array $teacherIds): void
    {
        // The main teacher already has the student: listing them twice would show them twice.
        $wanted = collect($teacherIds)
            ->map(fn ($id) => (int) $id)
            ->filter()
            ->reject(fn (int $id) => $id === (int) $student->assigned_teacher_id)
            ->unique()
            ->values();

        $changes = $student->additionalTeachers()->sync($wanted->all());

        if (! $changes['attached'] && ! $changes['detached']) {
            return;
        }

        AuditLog::record('student.additional_teachers_changed', $student, [
            'added'   => array_values($changes['attached']),
            'removed' => array_values($changes['detached']),
        ]);

        if ($changes['attached']) {
            $this->notifier->studentAssigned($student, array_values($changes['attached']));
        }
    }
}
