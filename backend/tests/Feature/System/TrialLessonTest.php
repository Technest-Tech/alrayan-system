<?php

namespace Tests\Feature\System;

use App\Models\System\Lead;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\Task;
use App\Models\System\Teacher;
use App\Services\System\LeadToStudentConverter;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;
use Tests\SystemTestCase;

/**
 * The trial is free. Teachers record it as "Attended", and a student who came through the CRM
 * has no package size until the lead is closed, so that one lesson filled a 1-hour placeholder:
 * a package-completed task, a teacher notification and an unpaid package on the payments page,
 * all for a student who had only tried the academy.
 */
class TrialLessonTest extends SystemTestCase
{
    private Teacher $teacher;

    protected function setUp(): void
    {
        parent::setUp();
        Role::firstOrCreate(['name' => 'student', 'guard_name' => 'web']);
        Http::fake();
        $this->teacher = Teacher::factory()->create();
    }

    /** A CRM lead, which provisions its student up front with no package size. */
    private function lead(): Lead
    {
        $id = $this->asAdmin()
            ->postJson('/api/system/leads', ['name' => 'Trial Probe', 'source' => 'manual_entry'])
            ->assertCreated()
            ->json('data.id');

        return Lead::findOrFail($id);
    }

    private function recordLesson(Student $student, string $status, int $day, int $minutes = 60): array
    {
        return $this->postJson('/api/system/lessons', [
            'teacher_id'       => $this->teacher->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->subDays(30 - $day)->setTime(10, 0)->toDateTimeString(),
            'duration_minutes' => $minutes,
            'status'           => $status,
        ])->assertCreated()->json('data');
    }

    private function packages(Student $s)
    {
        return StudentPackage::where('student_id', $s->id)->orderBy('package_number')->get();
    }

    private function completionTasks(Student $s): int
    {
        return Task::where('type', 'package_complete')->where('student_id', $s->id)->count();
    }

    public function test_a_trial_recorded_as_attended_is_stored_as_the_trial_and_uses_nothing(): void
    {
        $lead    = $this->lead();
        $student = $lead->student;

        $lesson = $this->recordLesson($student, 'attended', 1);

        $this->assertSame('trial', $lesson['status']);
        $packages = $this->packages($student);
        $this->assertCount(1, $packages, 'no unpaid package opens on the payments page');
        $this->assertEquals(0, $packages[0]->consumed_hours);
        $this->assertSame(0, $this->completionTasks($student));
        $this->assertSame('waiting_for_payment', $lead->fresh()->status, 'the trial advances the lead');
    }

    public function test_marking_a_scheduled_trial_attended_stores_it_as_the_trial(): void
    {
        $student = $this->lead()->student;
        $lesson  = $this->recordLesson($student, 'scheduled', 1);

        $this->putJson("/api/system/lessons/{$lesson['id']}", ['status' => 'attended'])
            ->assertOk()
            ->assertJsonPath('data.status', 'trial');

        // Re-saving the trial from the edit form keeps it the trial, not a second one.
        $this->putJson("/api/system/lessons/{$lesson['id']}", ['status' => 'attended', 'notes' => 'went well'])
            ->assertOk()
            ->assertJsonPath('data.status', 'trial');
    }

    public function test_lessons_before_the_lead_closes_wait_in_the_first_package_then_count_once_it_is_sized(): void
    {
        $lead    = $this->lead();
        $student = $lead->student;

        $this->recordLesson($student, 'trial', 1);
        // Only one lesson is the trial: later ones stay attended and are charged once enrolled.
        $this->assertSame('attended', $this->recordLesson($student, 'attended', 2)['status']);
        $this->recordLesson($student, 'attended', 3);

        $packages = $this->packages($student->fresh());
        $this->assertCount(1, $packages, 'no package fills up before the student has enrolled');
        $this->assertEquals(2, $packages[0]->consumed_hours);
        $this->assertSame(0, $this->completionTasks($student));

        // Closing the lead sets the deal: 3 hours. The two lessons already given count against it.
        app(LeadToStudentConverter::class)->convert($lead->fresh(), ['package_hours' => 3, 'package_price_minor' => 9000]);
        $this->assertEquals(2, $this->packages($student)[0]->consumed_hours);

        // From here it is the normal cycle: the third hour fills #0 and the next package opens.
        $this->recordLesson($student, 'attended', 4);

        $packages = $this->packages($student);
        $this->assertCount(2, $packages);
        $this->assertEquals(3, $packages[0]->consumed_hours);
        $this->assertSame('pending', $packages[1]->status);
        $this->assertSame(1, $this->completionTasks($student));
    }

    public function test_an_enrolled_student_is_charged_for_attended_lessons(): void
    {
        $lead    = $this->lead();
        $student = $lead->student;
        app(LeadToStudentConverter::class)->convert($lead->fresh(), ['package_hours' => 4, 'package_price_minor' => 8000]);

        $this->assertSame('attended', $this->recordLesson($student, 'attended', 1)['status']);
        $this->assertEquals(1, $this->packages($student)[0]->consumed_hours);
    }

    public function test_a_student_who_never_came_through_the_crm_is_charged_for_attended_lessons(): void
    {
        $student = Student::factory()->create(['package_hours_default' => 4]);
        $this->asAdmin();

        $this->assertSame('attended', $this->recordLesson($student, 'attended', 1)['status']);
        $this->assertEquals(1, $this->packages($student)[0]->consumed_hours);
    }
}
