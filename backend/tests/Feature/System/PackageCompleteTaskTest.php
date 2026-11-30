<?php

namespace Tests\Feature\System;

use App\Models\System\Lesson;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\Task;
use App\Models\System\Teacher;
use App\Services\System\PackageService;
use Tests\SystemTestCase;

/**
 * A package that "completed" while it was still a 1-hour placeholder already had a task, and the
 * task was keyed on the package alone — so when the package later ran out at its real size, the
 * old (long closed) task swallowed it and nobody was told to chase the student's next payment.
 */
class PackageCompleteTaskTest extends SystemTestCase
{
    private Teacher $teacher;

    protected function setUp(): void
    {
        parent::setUp();
        $this->teacher = Teacher::factory()->create();
    }

    private function lesson(Student $student, int $day): void
    {
        Lesson::create([
            'package_id'       => app(PackageService::class)->resolvePackageForLesson($student)->id,
            'teacher_id'       => $this->teacher->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->subDays(30 - $day)->setTime(10, 0),
            'duration_minutes' => 60,
            'status'           => 'attended',
        ]);
        app(PackageService::class)->rebuild($student);
    }

    /** A student whose first package completed as a 1-hour placeholder, then got its real size. */
    private function resizedAfterPlaceholderCompletion(string $taskStatus): array
    {
        $student = Student::factory()->create(['package_hours_default' => 1, 'currency' => 'EUR']);
        $this->lesson($student, 1);

        $first = StudentPackage::where('student_id', $student->id)->where('package_number', 0)->firstOrFail();
        $placeholderTask = Task::where('type', 'package_complete')->where('related_id', $first->id)->sole();
        $this->assertSame(1, $placeholderTask->payload['package_hours']);
        $placeholderTask->update(['status' => $taskStatus]);

        // The real deal is 2 hours: the package is no longer full.
        $this->asAdmin()->patchJson("/api/system/student-packages/{$first->id}", ['package_hours' => 2])->assertOk();

        return [$student, $first];
    }

    private function tasksFor(StudentPackage $package)
    {
        return Task::where('type', 'package_complete')->where('related_id', $package->id)->orderBy('id')->get();
    }

    public function test_a_package_running_out_at_its_real_size_raises_a_new_task_after_the_placeholder_one_was_closed(): void
    {
        [$student, $first] = $this->resizedAfterPlaceholderCompletion('done');
        $this->assertCount(1, $this->tasksFor($first), 'not full at its real size yet');

        $this->lesson($student, 2);

        $tasks = $this->tasksFor($first);
        $this->assertCount(2, $tasks);
        $this->assertSame('new', $tasks[1]->status);
        $this->assertSame(2, $tasks[1]->payload['package_hours']);

        // Later rebuilds re-detect the same full package — still one task per completion.
        app(PackageService::class)->rebuild($student);
        $this->assertCount(2, $this->tasksFor($first));
    }

    public function test_a_placeholder_task_still_open_is_brought_up_to_the_real_size_instead_of_duplicated(): void
    {
        [$student, $first] = $this->resizedAfterPlaceholderCompletion('following_up');

        $this->lesson($student, 2);

        $tasks = $this->tasksFor($first);
        $this->assertCount(1, $tasks);
        $this->assertSame('following_up', $tasks[0]->status, 'whoever is on it keeps it');
        $this->assertSame(2, $tasks[0]->payload['package_hours']);
    }

    public function test_a_closed_task_for_the_same_completion_is_not_raised_again(): void
    {
        $student = Student::factory()->create(['package_hours_default' => 1, 'currency' => 'EUR']);
        $this->lesson($student, 1);
        $first = StudentPackage::where('student_id', $student->id)->where('package_number', 0)->firstOrFail();
        $this->tasksFor($first)->sole()->update(['status' => 'done']);

        app(PackageService::class)->rebuild($student);

        $this->assertCount(1, $this->tasksFor($first));
    }
}
