<?php

namespace App\Services\System;

use App\Models\System\Session;
use App\Models\System\StudentPackage;
use App\Models\System\Task;
use Illuminate\Database\Eloquent\Model;

class TaskGenerator
{
    /**
     * Create a task for a domain record, idempotently. Re-dispatching the same
     * event for the same record will not create duplicates (matched on
     * type + related record). Returns the existing or newly-created task.
     */
    public function generate(string $type, ?Model $related, array $attributes): Task
    {
        $task = Task::firstOrCreate(
            $this->identity($type, $related),
            $this->withDefaults($type, $attributes),
        );

        if ($task->wasRecentlyCreated) {
            $this->notify($task);
        }

        return $task;
    }

    /** @return array{type:string, related_type:?string, related_id:mixed} */
    private function identity(string $type, ?Model $related): array
    {
        return [
            'type'         => $type,
            'related_type' => $related ? $related->getMorphClass() : null,
            'related_id'   => $related?->getKey(),
        ];
    }

    private function withDefaults(string $type, array $attributes): array
    {
        $meta = Task::TYPE_META[$type] ?? ['priority' => 'medium', 'role' => null];

        return array_merge([
            'priority'      => $meta['priority'],
            'assignee_role' => $meta['role'],
            'status'        => 'new',
        ], $attributes);
    }

    /** Package fully consumed → support reviews and prepares the next package. */
    public function forPackageComplete(StudentPackage $package): Task
    {
        $package->loadMissing([
            'student.assignedTeacher.user',
            'allocations.lesson.teacher.user',
            'lessons.teacher.user',
        ]);

        $student = $package->student;
        $teacher = $package->allocations
            ->sortByDesc(fn ($allocation) => $allocation->lesson?->scheduled_at?->getTimestamp() ?? 0)
            ->map(fn ($allocation) => $allocation->lesson?->teacher)
            ->first(fn ($candidate) => $candidate !== null)
            ?? $package->lessons
                ->sortByDesc(fn ($lesson) => $lesson->scheduled_at?->getTimestamp() ?? 0)
                ->map(fn ($lesson) => $lesson->teacher)
                ->first(fn ($candidate) => $candidate !== null)
            ?? $student?->assignedTeacher;

        $attributes = [
            'title'      => $student?->name ?? "Package #{$package->package_number}",
            'student_id' => $package->student_id,
            'teacher_id' => $teacher?->id,
            'payload'    => [
                'student_name'   => $student?->name,
                'teacher_name'   => $teacher?->user?->name,
                'package_number' => $package->package_number,
                'package_hours'  => $package->package_hours,
                'consumed_hours' => $package->consumed_hours,
                'tariff_minor'   => $package->tariff_at_time,
                'currency'       => $package->currency,
            ],
        ];

        // One task per completion, not one per package for ever. A package that "completed" while
        // it was a 1-hour placeholder (before the lead was closed) or before its hours were raised
        // already has a task, often closed long ago — and that old task silently swallowed the
        // real completion, so nobody chased the student for the next package.
        $identity = $this->identity('package_complete', $package);
        $latest   = Task::where($identity)->latest('id')->first();

        if (! $latest || (int) ($latest->payload['package_hours'] ?? $package->package_hours) === (int) $package->package_hours) {
            return $latest ?? $this->generate('package_complete', $package, $attributes);
        }

        // Still being worked on: bring its figures up to the package's real size.
        if ($latest->status !== 'done') {
            $latest->update($attributes);

            return $latest;
        }

        $task = Task::create($identity + $this->withDefaults('package_complete', $attributes));
        $this->notify($task);

        return $task;
    }

    /** A scheduled session was cancelled → support is informed of the schedule removal. */
    public function forSessionCancelled(Session $session): Task
    {
        $session->loadMissing(['student', 'teacher.user']);
        $student = $session->student;

        return $this->generate('schedule_removal', $session, [
            'title'      => $student?->name ?? "Session #{$session->id}",
            'student_id' => $session->student_id,
            'teacher_id' => $session->teacher_id,
            'payload'    => [
                'student_name'        => $student?->name,
                'teacher_name'        => $session->teacher?->user?->name,
                'scheduled_start'     => $session->scheduled_start?->toISOString(),
                'duration_min'        => $session->duration_min,
                'cancelled_by'        => $session->cancelled_by,
                'cancellation_reason' => $session->cancellation_reason,
            ],
        ]);
    }

    private function notify(Task $task): void
    {
        $role  = $task->assignee_role;
        $title = ucwords(str_replace('_', ' ', $task->type)) . ': ' . $task->title;
        $link  = "/tasks?focus={$task->id}";

        if ($role === 'supervisor' || $role === null) {
            NotificationService::pushToAdminsAndSupervisors('tasks.created', $title, $task->body, $link);
            return;
        }

        // Role-targeted task (quality, accountant, ...) → notify admins + that role.
        \App\Models\User::role(['admin', $role])->each(
            fn ($u) => NotificationService::push($u, 'tasks.created', $title, $task->body, $link)
        );
    }
}
