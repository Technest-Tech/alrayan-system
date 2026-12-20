<?php

namespace Tests\Feature\System;

use App\Models\System\Lead;
use App\Models\System\Lesson;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\Teacher;
use App\Services\System\PackageService;
use Tests\SystemTestCase;

class TeacherStudentProfileTest extends SystemTestCase
{
    private Teacher $teacher;

    protected function setUp(): void
    {
        parent::setUp();
        ['teacher' => $this->teacher] = $this->teacherUser();
    }

    private function student(array $overrides = []): Student
    {
        return Student::factory()->create([
            'assigned_teacher_id'   => $this->teacher->id,
            'package_hours_default' => 4,
            ...$overrides,
        ]);
    }

    private function lesson(Student $student, int $daysFromNow, array $overrides = []): Lesson
    {
        $lesson = Lesson::create([
            'package_id'       => app(PackageService::class)->resolvePackageForLesson($student)->id,
            'teacher_id'       => $this->teacher->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->addDays($daysFromNow),
            'duration_minutes' => 60,
            'status'           => 'attended',
            ...$overrides,
        ]);
        app(PackageService::class)->rebuild($student);

        return $lesson;
    }

    private function card(Student $student): array
    {
        $cards = $this->asTeacher($this->teacher)->getJson('/api/system/teachers/me/students')->assertOk()->json('data');

        return collect($cards)->firstWhere('id', $student->id);
    }

    /** Every key of the payload, at any depth. */
    private function keysOf(array $payload): array
    {
        $keys = [];
        array_walk_recursive($payload, function ($value, $key) use (&$keys) { $keys[] = $key; });

        return $keys;
    }

    public function test_the_card_shows_the_package_the_student_is_on_now(): void
    {
        $student = $this->student();
        foreach ([-9, -8, -7, -6, -5] as $day) {
            $this->lesson($student, $day);
        }
        $this->lesson($student, -4, ['duration_minutes' => 90]);

        $package = $this->card($student)['current_package'];

        // 4h filled package #0; the other 2.5h went into #1.
        $this->assertSame(1, $package['number']);
        $this->assertEquals(4, $package['hours']);
        $this->assertEquals(2.5, $package['used_hours']);
        $this->assertEquals(1.5, $package['remaining_hours']);
        $this->assertSame(2, $package['lessons_count']);
    }

    public function test_a_student_whose_lead_is_still_open_has_no_package_yet(): void
    {
        $student = $this->student();
        Lead::factory()->create(['student_id' => $student->id, 'status' => 'new_lead']);
        $this->lesson($student, -1);

        $this->assertNull($this->card($student)['current_package']);
    }

    public function test_the_profile_lists_every_package_with_used_and_remaining_hours(): void
    {
        $student = $this->student();
        app(PackageService::class)->ensureFirstPackage($student);
        StudentPackage::create([
            'student_id' => $student->id, 'package_number' => 1, 'package_hours' => 8,
            'tariff_at_time' => 9000, 'currency' => 'USD', 'status' => 'paid', 'is_manual' => true,
        ]);
        StudentPackage::create([
            'student_id' => $student->id, 'package_number' => 2, 'package_hours' => 8,
            'tariff_at_time' => 9000, 'currency' => 'USD', 'status' => 'paid', 'is_manual' => true,
        ]);
        foreach ([-9, -8, -7] as $day) {
            $this->lesson($student, $day);
        }
        // Straddles the boundary: 1h finishes #0, 1h opens #1.
        $this->lesson($student, -6, ['duration_minutes' => 120]);

        $data = $this->asTeacher($this->teacher)->getJson("/api/system/teachers/me/students/{$student->id}")->assertOk()->json('data');

        $this->assertSame(
            [[0, 'completed', 4], [1, 'current', 1], [2, 'upcoming', 0]],
            array_map(fn ($p) => [$p['number'], $p['state'], (int) $p['used_hours']], $data['packages']),
        );
        $this->assertSame([4, 1, 0], array_column($data['packages'], 'lessons_count'));
        $this->assertEquals([0, 7, 8], array_column($data['packages'], 'remaining_hours'));
        $this->assertSame(1, $data['current_package']['number']);
    }

    public function test_the_profile_sums_up_the_lessons_and_shows_the_next_one(): void
    {
        $student = $this->student();
        $this->lesson($student, -5, ['duration_minutes' => 90]);
        $this->lesson($student, -4, ['status' => 'absent']);
        $this->lesson($student, -3, ['status' => 'cancelled_by_teacher']);
        $this->lesson($student, 9, ['status' => 'scheduled']);
        $next = $this->lesson($student, 2, ['status' => 'scheduled']);

        $data = $this->asTeacher($this->teacher)->getJson("/api/system/teachers/me/students/{$student->id}")->assertOk()->json('data');

        $this->assertEquals(['lessons_taken' => 1, 'hours_taken' => 1.5, 'absences' => 1, 'cancelled' => 1], $data['stats']);
        $this->assertSame($next->id, $data['next_lesson']['id']);
    }

    public function test_the_history_is_newest_first_and_leaves_out_lessons_still_to_come(): void
    {
        $student  = $this->student();
        $previous = $this->teacherUser()['teacher'];
        $old      = $this->lesson($student, -9, ['teacher_id' => $previous->id, 'homework' => 'Al-Fatiha']);
        $recent   = $this->lesson($student, -2);
        $this->lesson($student, 3, ['status' => 'scheduled']);

        $rows = $this->asTeacher($this->teacher)->getJson("/api/system/teachers/me/students/{$student->id}/lessons")->assertOk()->json('data');

        $this->assertSame([$recent->id, $old->id], array_column($rows, 'id'));
        // What an earlier teacher left behind is part of the student's history.
        $this->assertSame('Al-Fatiha', $rows[1]['homework']);
        $this->assertSame($previous->user->name, $rows[1]['teacher_name']);
    }

    public function test_the_history_can_be_narrowed_to_one_package(): void
    {
        $student = $this->student(['package_hours_default' => 2]);
        $first   = $this->lesson($student, -9);
        $split   = $this->lesson($student, -8, ['duration_minutes' => 120]);
        $last    = $this->lesson($student, -7, ['duration_minutes' => 30]);
        $ids     = StudentPackage::where('student_id', $student->id)->orderBy('package_number')->pluck('id');

        $in = fn (int $packageId) => array_column(
            $this->asTeacher($this->teacher)
                ->getJson("/api/system/teachers/me/students/{$student->id}/lessons?package_id={$packageId}")
                ->assertOk()->json('data'),
            'id',
        );

        $this->assertSame([$split->id, $first->id], $in($ids[0]));
        $this->assertSame([$last->id, $split->id], $in($ids[1]));
    }

    public function test_nothing_financial_reaches_the_teacher(): void
    {
        $student = $this->student(['monthly_price_minor' => 123456]);
        $this->lesson($student, -1);
        StudentPackage::where('student_id', $student->id)->update(['tariff_at_time' => 123456, 'notes' => 'paid late']);

        $this->asTeacher($this->teacher);
        $base = "/api/system/teachers/me/students/{$student->id}";

        foreach ([$base, "{$base}/lessons"] as $url) {
            $response = $this->getJson($url)->assertOk();
            $this->assertStringNotContainsString('123456', $response->getContent());
            $this->assertStringNotContainsString('paid late', $response->getContent());
            $this->assertEmpty(array_intersect(
                $this->keysOf($response->json('data')),
                ['currency', 'tariff_at_time', 'monthly_price_minor', 'custom_discount_pct', 'paid_at'],
            ));
        }

        $this->assertNull($this->card($student)['monthly_price_minor']);
    }

    public function test_a_teacher_cannot_open_another_teachers_student(): void
    {
        $student = $this->student(['assigned_teacher_id' => $this->teacherUser()['teacher']->id]);

        $this->asTeacher($this->teacher);
        $this->getJson("/api/system/teachers/me/students/{$student->id}")->assertNotFound();
        $this->getJson("/api/system/teachers/me/students/{$student->id}/lessons")->assertNotFound();
    }

    public function test_an_account_without_a_teacher_profile_is_refused(): void
    {
        $student = $this->student();

        $this->asAdmin()->getJson("/api/system/teachers/me/students/{$student->id}")->assertForbidden();
    }
}
