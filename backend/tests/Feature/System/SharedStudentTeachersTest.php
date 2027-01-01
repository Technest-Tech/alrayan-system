<?php

namespace Tests\Feature\System;

use App\Models\System\Lesson;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\SysNotification;
use App\Models\System\Teacher;
use App\Models\User;
use App\Support\System\NotificationTypes;
use Tests\SystemTestCase;

/**
 * One student taught by more than one teacher: the additional teacher sees the student, logs
 * lessons for them, and those lessons use up the same package as the main teacher's.
 */
class SharedStudentTeachersTest extends SystemTestCase
{
    private Teacher $main;
    private Teacher $second;
    private User $secondUser;

    protected function setUp(): void
    {
        parent::setUp();
        ['teacher' => $this->main] = $this->teacherUser();
        ['teacher' => $this->second, 'user' => $this->secondUser] = $this->teacherUser();
    }

    private function student(array $overrides = []): Student
    {
        return Student::factory()->withUser()->create([
            'assigned_teacher_id'   => $this->main->id,
            'package_hours_default' => 4,
            'hourly_rate_minor'     => 5000,
            'currency'              => 'USD',
            ...$overrides,
        ]);
    }

    private function shared(array $overrides = []): Student
    {
        $student = $this->student($overrides);
        $student->additionalTeachers()->attach($this->second->id);

        return $student;
    }

    private function logLesson(Teacher $teacher, Student $student, int $daysAgo, int $minutes = 60)
    {
        return $this->asTeacher($teacher)->postJson('/api/system/lessons', [
            // A teacher is always saved as themselves, whatever id is posted.
            'teacher_id'       => $this->main->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->subDays($daysAgo)->toIso8601String(),
            'duration_minutes' => $minutes,
            'status'           => 'attended',
        ]);
    }

    public function test_lessons_from_both_teachers_use_up_the_same_package(): void
    {
        $student = $this->shared();

        $this->logLesson($this->main, $student, 3)->assertCreated();
        $this->logLesson($this->second, $student, 2, 90)->assertCreated();
        $this->logLesson($this->main, $student, 1)->assertCreated();

        $packages = StudentPackage::where('student_id', $student->id)->orderBy('package_number')->get();

        $this->assertCount(1, $packages, 'one package for the student, not one per teacher');
        $this->assertEqualsWithDelta(3.5, $packages[0]->consumed_hours, 0.001);

        $this->assertSame(2, Lesson::where('student_id', $student->id)->where('teacher_id', $this->main->id)->count());
        $this->assertSame(1, Lesson::where('student_id', $student->id)->where('teacher_id', $this->second->id)->count());
    }

    public function test_a_lesson_that_overflows_the_shared_package_opens_the_next_one(): void
    {
        $student = $this->shared();

        $this->logLesson($this->main, $student, 3, 180)->assertCreated();
        $this->logLesson($this->second, $student, 2, 120)->assertCreated();

        $hours = StudentPackage::where('student_id', $student->id)->orderBy('package_number')->get()
            ->map(fn (StudentPackage $package) => round($package->consumed_hours, 2))
            ->all();

        $this->assertEquals([4.0, 1.0], $hours);
    }

    public function test_a_teacher_who_does_not_teach_the_student_cannot_log_a_lesson(): void
    {
        $student = $this->student();

        $this->logLesson($this->second, $student, 1)->assertForbidden();
        $this->assertSame(0, Lesson::where('student_id', $student->id)->count());
    }

    public function test_the_additional_teacher_sees_the_student_and_who_they_share_them_with(): void
    {
        $student = $this->shared();
        $other   = $this->student(['name' => 'Someone else']);

        $cards = $this->asTeacher($this->second)->getJson('/api/system/teachers/me/students')->assertOk()->json('data');

        $this->assertSame([$student->id], array_column($cards, 'id'));
        $this->assertSame([$this->main->user->name], $cards[0]['co_teachers']);

        $this->getJson("/api/system/teachers/me/students/{$student->id}")->assertOk()
            ->assertJsonPath('data.co_teachers', [$this->main->user->name]);
        $this->getJson("/api/system/teachers/me/students/{$other->id}")->assertNotFound();

        $mainCards = $this->asTeacher($this->main)->getJson('/api/system/teachers/me/students')->assertOk()->json('data');
        $this->assertSame([$this->second->user->name], collect($mainCards)->firstWhere('id', $student->id)['co_teachers']);
    }

    public function test_the_additional_teacher_sees_the_other_teachers_lessons_in_the_students_history(): void
    {
        $student = $this->shared();
        $this->logLesson($this->main, $student, 2)->assertCreated();
        $this->logLesson($this->second, $student, 1)->assertCreated();

        $lessons = $this->asTeacher($this->second)
            ->getJson("/api/system/teachers/me/students/{$student->id}/lessons")
            ->assertOk()->json('data');

        $this->assertCount(2, $lessons);
    }

    public function test_the_additional_teacher_can_schedule_the_student(): void
    {
        $student = $this->shared();

        $this->asTeacher($this->second)->postJson('/api/system/lesson-schedules', [
            'teacher_id' => $this->second->id,
            'student_id' => $student->id,
            'recurrence' => 'weekly',
            'start_date' => now()->toDateString(),
            'slots'      => [['day_of_week' => 1, 'start_time' => '10:00', 'duration_minutes' => 60]],
        ])->assertCreated();

        $this->assertDatabaseHas('sys_lesson_schedules', ['student_id' => $student->id, 'teacher_id' => $this->second->id]);
    }

    public function test_admin_sets_additional_teachers_from_the_user_form(): void
    {
        $student = $this->student();
        $assigned = fn (int $userId) => SysNotification::where('user_id', $userId)
            ->where('type', NotificationTypes::TEACHER_STUDENT_ASSIGNED)->count();
        $mainBefore = $assigned($this->main->user_id);

        $this->asAdmin()->patchJson("/api/system/users/directory/{$student->user_id}", [
            // The main teacher is posted too: they must not end up listed twice.
            'additional_teacher_ids' => [$this->second->id, $this->main->id],
        ])->assertOk()
            ->assertJsonPath('data.profile.assigned_teacher.id', $this->main->id)
            ->assertJsonPath('data.profile.additional_teachers.0.id', $this->second->id)
            ->assertJsonCount(1, 'data.profile.additional_teachers');

        $this->assertTrue($student->fresh()->isTaughtBy($this->second->id));

        // Only the teacher who was added hears about it.
        $this->assertSame(1, $assigned($this->secondUser->id));
        $this->assertSame($mainBefore, $assigned($this->main->user_id));

        // Saving something else leaves the list alone; an empty list clears it.
        $this->patchJson("/api/system/users/directory/{$student->user_id}", ['country' => 'FR'])->assertOk();
        $this->assertTrue($student->fresh()->isTaughtBy($this->second->id));

        $this->patchJson("/api/system/users/directory/{$student->user_id}", ['additional_teacher_ids' => []])->assertOk();
        $this->assertFalse($student->fresh()->isTaughtBy($this->second->id));
    }

    public function test_admin_sets_additional_teachers_from_the_student_page(): void
    {
        $student = $this->student();

        $this->asAdmin()->patchJson("/api/system/students/{$student->id}", [
            'additional_teacher_ids' => [$this->second->id],
        ])->assertOk()->assertJsonPath('data.additional_teachers.0.id', $this->second->id);

        $this->assertDatabaseHas('sys_student_teachers', ['student_id' => $student->id, 'teacher_id' => $this->second->id]);
    }

    public function test_making_an_additional_teacher_the_main_one_lists_them_once(): void
    {
        $student = $this->shared();

        $this->asAdmin()->patchJson("/api/system/users/directory/{$student->user_id}", [
            'assigned_teacher_id' => $this->second->id,
        ])->assertOk()->assertJsonCount(0, 'data.profile.additional_teachers');

        $this->assertDatabaseMissing('sys_student_teachers', ['student_id' => $student->id]);
        $this->assertFalse($student->fresh()->isTaughtBy($this->main->id));
    }

    public function test_filtering_students_by_teacher_includes_the_ones_they_share(): void
    {
        $shared = $this->shared();
        $this->student(['name' => 'Main only']);

        $ids = $this->asAdmin()
            ->getJson("/api/system/students?filter[assigned_teacher_id]={$this->second->id}")
            ->assertOk()->json('data.*.id');

        $this->assertSame([$shared->id], $ids);
    }

    public function test_both_teachers_are_told_when_the_shared_package_is_completed(): void
    {
        $student = $this->shared(['package_hours_default' => 1]);

        $this->logLesson($this->main, $student, 1)->assertCreated();

        foreach ([$this->main->user_id, $this->secondUser->id] as $userId) {
            $this->assertSame(1, SysNotification::where('user_id', $userId)
                ->where('type', NotificationTypes::TEACHER_PACKAGE_COMPLETED)->count());
        }
    }

    public function test_deleting_a_teacher_removes_them_from_the_students_they_shared(): void
    {
        $student = $this->shared();

        $this->asAdmin()->deleteJson("/api/system/users/directory/{$this->second->user_id}")->assertOk();

        $this->assertDatabaseMissing('sys_student_teachers', ['teacher_id' => $this->second->id]);
        $this->assertSame($this->main->id, $student->fresh()->assigned_teacher_id);
    }
}
