<?php

namespace Tests\Feature\System;

use App\Models\Course;
use App\Models\System\Lesson;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\Teacher;
use App\Support\System\Setting;
use Tests\SystemTestCase;

class CalendarLessonEndpointsTest extends SystemTestCase
{
    /** Create a student configured so PackageService can build packages. */
    private function lessonStudent(array $overrides = []): Student
    {
        return Student::factory()->create(array_merge([
            'package_hours_default' => 8,
            'hourly_rate_minor'     => 5000,
            'currency'              => 'USD',
        ], $overrides));
    }

    private function makePackage(Student $student, array $overrides = []): StudentPackage
    {
        return StudentPackage::create(array_merge([
            'student_id'     => $student->id,
            'package_number' => 1,
            'package_hours'  => 8,
            'tariff_at_time' => 5000,
            'currency'       => 'USD',
            'status'         => 'pending',
        ], $overrides));
    }

    private function makeLesson(Student $student, Teacher $teacher, StudentPackage $package, array $overrides = []): Lesson
    {
        return Lesson::create(array_merge([
            'package_id'       => $package->id,
            'teacher_id'       => $teacher->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->setTime(10, 0),
            'duration_minutes' => 60,
            'status'           => 'scheduled',
        ], $overrides));
    }

    /** An academy subject (Settings → Subjects) a lesson can be tagged with. */
    private function makeSubject(string $title): Course
    {
        return Course::create([
            'slug'              => 'subject-' . uniqid(),
            'title'             => $title,
            'short_description' => $title,
            'long_description'  => $title,
            'icon'              => 'BookOpen',
            'level'             => 'All Levels',
            'features'          => [],
            'seo_title'         => $title,
            'seo_description'   => $title,
            'outcomes'          => [],
            'curriculum'        => [],
            'personas'          => [],
            'faqs'              => [],
            'related_slugs'     => [],
            'specialty_tags'    => [],
            'active'            => true,
            'sort_order'        => 0,
        ]);
    }

    /* ─────────────────────────────  AUTH  ───────────────────────────── */

    public function test_calendar_requires_authentication(): void
    {
        $this->getJson('/api/system/calendar')->assertStatus(401);
    }

    public function test_lessons_index_requires_authentication(): void
    {
        $this->getJson('/api/system/lessons')->assertStatus(401);
    }

    public function test_non_admin_without_permission_is_forbidden(): void
    {
        $this->actingAs($this->staffUser('accountant'), 'sanctum')
            ->getJson('/api/system/calendar')
            ->assertStatus(403);
    }

    /* ─────────────────────────────  CALENDAR  ───────────────────────── */

    public function test_admin_can_load_calendar_feed(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $this->makeLesson($student, $teacher, $package, [
            'scheduled_at' => now()->startOfMonth()->addDays(5)->setTime(10, 0),
        ]);

        $start = now()->startOfMonth()->format('Y-m-d');
        $end   = now()->endOfMonth()->format('Y-m-d');

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/calendar?start={$start}&end={$end}")
            ->assertOk()
            ->assertJsonStructure([
                'data' => [['date', 'lessons' => [['id', 'student', 'teacher', 'package', 'status']]]],
            ]);
    }

    public function test_calendar_groups_lessons_by_date(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        $day = now()->startOfMonth()->addDays(3);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => $day->copy()->setTime(9, 0)]);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => $day->copy()->setTime(11, 0)]);

        $start = now()->startOfMonth()->format('Y-m-d');
        $end   = now()->endOfMonth()->format('Y-m-d');

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/calendar?start={$start}&end={$end}")
            ->assertOk()
            ->json('data');

        $this->assertCount(1, $data);
        $this->assertCount(2, $data[0]['lessons']);
    }

    public function test_calendar_respects_date_range(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => now()->setTime(10, 0)]);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => now()->addMonths(2)->setTime(10, 0)]);

        $start = now()->startOfMonth()->format('Y-m-d');
        $end   = now()->endOfMonth()->format('Y-m-d');

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/calendar?start={$start}&end={$end}")
            ->assertOk()
            ->json('data');

        // Only the in-range lesson should appear.
        $total = collect($data)->sum(fn ($d) => count($d['lessons']));
        $this->assertSame(1, $total);
    }

    public function test_calendar_filters_by_teacher(): void
    {
        $teacherA = Teacher::factory()->create();
        $teacherB = Teacher::factory()->create();
        $student  = $this->lessonStudent();
        $package  = $this->makePackage($student);

        $this->makeLesson($student, $teacherA, $package, ['scheduled_at' => now()->setTime(10, 0)]);
        $this->makeLesson($student, $teacherB, $package, ['scheduled_at' => now()->setTime(12, 0)]);

        $start = now()->startOfMonth()->format('Y-m-d');
        $end   = now()->endOfMonth()->format('Y-m-d');

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/calendar?start={$start}&end={$end}&teacher_id={$teacherA->id}")
            ->assertOk()
            ->json('data');

        $total = collect($data)->sum(fn ($d) => count($d['lessons']));
        $this->assertSame(1, $total);
    }

    public function test_calendar_filters_by_multiple_students(): void
    {
        $teacher  = Teacher::factory()->create();
        $studentA = $this->lessonStudent();
        $studentB = $this->lessonStudent();
        $studentC = $this->lessonStudent();
        $this->makeLesson($studentA, $teacher, $this->makePackage($studentA), ['scheduled_at' => now()->setTime(9, 0)]);
        $this->makeLesson($studentB, $teacher, $this->makePackage($studentB), ['scheduled_at' => now()->setTime(10, 0)]);
        $this->makeLesson($studentC, $teacher, $this->makePackage($studentC), ['scheduled_at' => now()->setTime(11, 0)]);

        $start = now()->startOfMonth()->format('Y-m-d');
        $end   = now()->endOfMonth()->format('Y-m-d');

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/calendar?start={$start}&end={$end}&student_id[]={$studentA->id}&student_id[]={$studentB->id}")
            ->assertOk()
            ->json('data');

        $total = collect($data)->sum(fn ($d) => count($d['lessons']));
        $this->assertSame(2, $total);
    }

    /* ─────────────────────────────  LESSONS INDEX  ──────────────────── */

    public function test_lessons_index_filters_by_several_students_before_paginating(): void
    {
        $teacher  = Teacher::factory()->create();
        $wanted   = Student::factory()->create(['assigned_teacher_id' => $teacher->id]);
        $also     = Student::factory()->create(['assigned_teacher_id' => $teacher->id]);
        $busy     = Student::factory()->create(['assigned_teacher_id' => $teacher->id]);

        // The busy student's lessons are newer, so a page of one row would hide the
        // others if the filter ran after pagination.
        $this->makeLesson($wanted, $teacher, $this->makePackage($wanted), ['scheduled_at' => now()->subDays(3)]);
        $this->makeLesson($also, $teacher, $this->makePackage($also), ['scheduled_at' => now()->subDays(2)]);
        $this->makeLesson($busy, $teacher, $this->makePackage($busy), ['scheduled_at' => now()->subDay()]);

        $admin = $this->adminUser();

        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/system/lessons?per_page=1&student_id[]={$wanted->id}&student_id[]={$also->id}")
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.student_id', $also->id);

        // The single-value form other screens send keeps working.
        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/system/lessons?student_id={$wanted->id}")
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.student_id', $wanted->id);
    }

    public function test_admin_can_list_lessons_paginated(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $this->makeLesson($student, $teacher, $package);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/lessons')
            ->assertOk()
            ->assertJsonStructure(['data', 'meta' => ['current_page', 'last_page', 'total']]);
    }

    public function test_lessons_index_filters_by_status(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $this->makeLesson($student, $teacher, $package, ['status' => 'attended', 'scheduled_at' => now()->setTime(9, 0)]);
        $this->makeLesson($student, $teacher, $package, ['status' => 'cancelled_by_teacher', 'scheduled_at' => now()->setTime(10, 0)]);

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/lessons?status=attended')
            ->assertOk()
            ->json('data');

        $this->assertCount(1, $data);
        $this->assertSame('attended', $data[0]['status']);
    }

    /**
     * The calendar's list view browses one month at a time; without a date window it
     * always showed the newest lessons no matter which month was selected.
     */
    public function test_lessons_index_filters_by_date_window(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-03-15 10:00:00']);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-04-01 10:00:00']);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-04-30 23:30:00']);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-05-02 10:00:00']);

        $data = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/lessons?from=2026-04-01&to=2026-04-30')
            ->assertOk()
            ->json('data');

        $this->assertCount(2, $data, 'only April lessons — the boundary days included');
        foreach ($data as $lesson) {
            $this->assertStringStartsWith('2026-04', $lesson['scheduled_at']);
        }
    }

    public function test_lessons_index_honours_per_page(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        foreach (range(0, 2) as $i) {
            $this->makeLesson($student, $teacher, $package, ['scheduled_at' => now()->addDays($i)->setTime(10, 0)]);
        }

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/lessons?per_page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.per_page', 2)
            ->assertJsonPath('meta.total', 3);
    }

    /* ─────────────────────────────  SHOW  ───────────────────────────── */

    public function test_admin_can_show_lesson(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $teacher, $package);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/lessons/{$lesson->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $lesson->id);
    }

    /* ─────────────────────────────  STORE  ──────────────────────────── */

    public function test_admin_can_create_lesson_and_package_is_auto_resolved(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();

        $payload = [
            'teacher_id'       => $teacher->id,
            'student_id'       => $student->id,
            'scheduled_at'     => now()->setTime(10, 0)->toDateTimeString(),
            'duration_minutes' => 60,
            'status'           => 'attended', // consuming -> counts toward the package
        ];

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lessons', $payload)
            ->assertCreated();

        $packageId = $response->json('data.package_id');
        $this->assertNotNull($packageId);
        $this->assertDatabaseHas('sys_student_packages', ['id' => $packageId, 'student_id' => $student->id]);
        $this->assertDatabaseHas('sys_lessons', [
            'student_id' => $student->id,
            'teacher_id' => $teacher->id,
            'package_id' => $packageId,
        ]);
        // session_number_hours recalculated -> first 60min lesson = 1.0h
        $this->assertEquals(1.0, $response->json('data.session_number_hours'));
    }

    /* ─────────────────────────  LESSON SUBJECTS  ────────────────────── */

    public function test_lesson_can_carry_several_subjects(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $quran   = $this->makeSubject('Quran for Kids');
        $tajweed = $this->makeSubject('Tajweed Course');

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'status'           => 'attended',
                'subject_ids'      => [$quran->id, $tajweed->id],
            ])
            ->assertCreated();

        $this->assertSame([$quran->id, $tajweed->id], $response->json('data.subject_ids'));
        $this->assertSame(
            ['Quran for Kids', 'Tajweed Course'],
            array_column($response->json('data.subjects'), 'name'),
        );
    }

    public function test_lesson_subjects_must_be_real_subjects(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'subject_ids'      => [999999],
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['subject_ids.0']);
    }

    public function test_lesson_subjects_can_be_replaced_on_edit(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $quran   = $this->makeSubject('Quran for Kids');
        $arabic  = $this->makeSubject('Arabic for Non-Arabs');
        $lesson  = $this->makeLesson($student, $teacher, $package, ['subject_ids' => [$quran->id]]);

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->putJson("/api/system/lessons/{$lesson->id}", ['subject_ids' => [$arabic->id]])
            ->assertOk();

        $this->assertSame([$arabic->id], $response->json('data.subject_ids'));
    }

    public function test_schedule_subjects_flow_down_to_generated_lessons(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $quran   = $this->makeSubject('Quran for Kids');
        $tajweed = $this->makeSubject('Tajweed Course');

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lesson-schedules', [
                'teacher_id'  => $teacher->id,
                'student_id'  => $student->id,
                'subject_ids' => [$quran->id, $tajweed->id],
                'recurrence'  => 'weekly',
                'start_date'  => now()->startOfWeek()->format('Y-m-d'),
                'slots'       => [[
                    'day_of_week'      => 1,
                    'start_time'       => '10:00',
                    'duration_minutes' => 60,
                ]],
            ])
            ->assertCreated();

        $this->assertSame([$quran->id, $tajweed->id], $response->json('data.subject_ids'));

        $generated = Lesson::where('schedule_id', $response->json('data.id'))->first();
        $this->assertNotNull($generated, 'the schedule should have generated lessons');
        $this->assertSame([$quran->id, $tajweed->id], $generated->subject_ids);
    }

    /**
     * Create a schedule through the API and return its lessons' start times as the given clock
     * shows them ("Mon 2026-12-21 18:00"), oldest first.
     *
     * @return list<string>
     */
    private function scheduledStarts(array $payload, string $clock): array
    {
        $id = $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lesson-schedules', array_merge([
                'teacher_id' => Teacher::factory()->create()->id,
                'student_id' => $this->lessonStudent()->id,
                'recurrence' => 'weekly',
            ], $payload))
            ->assertCreated()
            ->json('data.id');

        return Lesson::where('schedule_id', $id)->orderBy('scheduled_at')->get()
            ->map(fn (Lesson $l) => $l->scheduled_at->copy()->setTimezone($clock)->format('D Y-m-d H:i'))
            ->all();
    }

    private function slot(int $day, string $time): array
    {
        return ['day_of_week' => $day, 'start_time' => $time, 'duration_minutes' => 60];
    }

    public function test_schedule_lessons_start_at_the_time_entered_on_the_users_clock(): void
    {
        $this->travelTo('2026-12-20 12:00:00');

        $starts = $this->scheduledStarts([
            'start_date' => '2026-12-21',
            'timezone'   => 'Africa/Cairo',
            // Late evening and just after midnight: in UTC these fall on another day.
            'slots'      => [$this->slot(1, '18:00'), $this->slot(2, '00:30')],
        ], 'Africa/Cairo');

        $this->assertSame([
            'Mon 2026-12-21 18:00', 'Tue 2026-12-22 00:30',
            'Mon 2026-12-28 18:00', 'Tue 2026-12-29 00:30',
        ], array_slice($starts, 0, 4));

        $this->assertDatabaseHas('sys_lessons', ['scheduled_at' => '2026-12-21 16:00:00']);
    }

    /** Monday's time used to be generated on Friday too, and Friday's on Monday. */
    public function test_each_schedule_slot_only_generates_lessons_on_its_own_day(): void
    {
        $this->travelTo('2026-12-20 12:00:00');

        $starts = $this->scheduledStarts([
            'recurrence' => 'none',
            'start_date' => '2026-12-21',
            'timezone'   => 'Africa/Cairo',
            'slots'      => [$this->slot(5, '09:00'), $this->slot(1, '18:00')],
        ], 'Africa/Cairo');

        $this->assertSame(['Mon 2026-12-21 18:00', 'Fri 2026-12-25 09:00'], $starts);
    }

    public function test_schedule_keeps_its_clock_time_across_a_daylight_saving_change(): void
    {
        // Egypt leaves summer time on 30 October 2026, inside this schedule's horizon.
        $this->travelTo('2026-10-18 12:00:00');

        $starts = $this->scheduledStarts([
            'start_date' => '2026-10-19',
            'timezone'   => 'Africa/Cairo',
            'slots'      => [$this->slot(1, '18:00')],
        ], 'Africa/Cairo');

        $this->assertNotEmpty($starts);
        foreach ($starts as $start) {
            $this->assertMatchesRegularExpression('/^Mon .* 18:00$/', $start);
        }
        $this->assertDatabaseHas('sys_lessons', ['scheduled_at' => '2026-10-19 15:00:00']);
        $this->assertDatabaseHas('sys_lessons', ['scheduled_at' => '2026-11-02 16:00:00']);
    }

    public function test_schedule_without_a_timezone_uses_the_academys(): void
    {
        $this->travelTo('2026-12-20 12:00:00');
        Setting::set('academy.default_timezone', 'Africa/Cairo');

        $starts = $this->scheduledStarts([
            'recurrence' => 'none',
            'start_date' => '2026-12-21',
            'slots'      => [$this->slot(1, '18:00')],
        ], 'Africa/Cairo');

        $this->assertSame(['Mon 2026-12-21 18:00'], $starts);
        $this->assertDatabaseHas('sys_lesson_schedules', ['timezone' => 'Africa/Cairo']);
    }

    public function test_schedule_accepts_legacy_timezone_names_and_rejects_unknown_ones(): void
    {
        $this->travelTo('2026-12-20 12:00:00');

        // Chrome still reports this name for India.
        $this->assertSame(['Mon 2026-12-21 18:00'], $this->scheduledStarts([
            'recurrence' => 'none',
            'start_date' => '2026-12-21',
            'timezone'   => 'Asia/Calcutta',
            'slots'      => [$this->slot(1, '18:00')],
        ], 'Asia/Kolkata'));

        $this->postJson('/api/system/lesson-schedules', ['timezone' => 'Mars/Olympus'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['timezone']);
        $this->getJson('/api/system/calendar?timezone=Mars/Olympus')->assertStatus(422);
        $this->getJson('/api/system/lessons?timezone=Mars/Olympus')->assertStatus(422);
    }

    public function test_calendar_and_lessons_windows_follow_the_viewers_days(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        // On a Cairo clock: the 21st at 00:30, the 21st at 23:30, and the 22nd at 00:30.
        $justAfterMidnight = $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-12-20 22:30:00']);
        $lateEvening       = $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-12-21 21:30:00']);
        $this->makeLesson($student, $teacher, $package, ['scheduled_at' => '2026-12-21 22:30:00']);

        $this->actingAs($this->adminUser(), 'sanctum');
        $expected = [$justAfterMidnight->id, $lateEvening->id];

        $days = $this->getJson('/api/system/calendar?start=2026-12-21&end=2026-12-21&timezone=Africa/Cairo')
            ->assertOk()
            ->json('data');
        $this->assertSame(['2026-12-21'], array_column($days, 'date'));
        $this->assertSame($expected, array_column($days[0]['lessons'], 'id'));

        $listed = $this->getJson('/api/system/lessons?from=2026-12-21&to=2026-12-21&sort=scheduled_at&timezone=Africa/Cairo')
            ->assertOk()
            ->json('data');
        $this->assertSame($expected, array_column($listed, 'id'));
    }

    public function test_teacher_can_load_subject_options_without_course_permission(): void
    {
        $this->makeSubject('Quran for Kids');
        ['user' => $teacherUser] = $this->teacherUser();

        // The full course list stays off-limits — it carries enrolment analytics.
        $this->actingAs($teacherUser, 'sanctum')->getJson('/api/system/courses')->assertStatus(403);

        $this->actingAs($teacherUser, 'sanctum')
            ->getJson('/api/system/subjects')
            ->assertOk()
            ->assertJsonPath('data.0.name', 'Quran for Kids')
            ->assertJsonPath('data.0.is_active_for_system', true);
    }

    public function test_subject_options_require_authentication(): void
    {
        $this->getJson('/api/system/subjects')->assertStatus(401);
    }

    public function test_store_validates_required_fields(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lessons', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['teacher_id', 'student_id', 'scheduled_at', 'duration_minutes']);
    }

    public function test_store_rejects_invalid_duration(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $this->actingAs($this->adminUser(), 'sanctum');

        // Off the quarter-hour grid, or longer than three hours.
        foreach ([40, 195, 0] as $minutes) {
            $this->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->toDateTimeString(),
                'duration_minutes' => $minutes,
            ])
                ->assertStatus(422)
                ->assertJsonValidationErrors(['duration_minutes']);
        }
    }

    public function test_store_accepts_quarter_hour_durations_up_to_three_hours(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $this->actingAs($this->adminUser(), 'sanctum');

        foreach ([15, 45, 120, 180] as $i => $minutes) {
            $this->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->addDays($i + 1)->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => $minutes,
            ])
                ->assertCreated()
                ->assertJsonPath('data.duration_minutes', $minutes);
        }
    }

    public function test_schedule_slots_accept_the_same_durations_on_create_and_edit(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $this->actingAs($this->adminUser(), 'sanctum');

        $slot = fn (int $minutes) => ['day_of_week' => 1, 'start_time' => '18:00', 'duration_minutes' => $minutes];

        $id = $this->postJson('/api/system/lesson-schedules', [
            'teacher_id' => $teacher->id,
            'student_id' => $student->id,
            'recurrence' => 'none',
            'start_date' => now()->addWeek()->toDateString(),
            'slots'      => [$slot(15), $slot(45)],
        ])->assertCreated()->json('data.id');

        $this->putJson("/api/system/lesson-schedules/{$id}", ['slots' => [$slot(180)]])->assertOk();
        $this->putJson("/api/system/lesson-schedules/{$id}", ['slots' => [$slot(50)]])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['slots.0.duration_minutes']);
    }

    public function test_cumulative_session_numbers_across_multiple_lessons(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $admin   = $this->adminUser();

        $this->actingAs($admin, 'sanctum')->postJson('/api/system/lessons', [
            'teacher_id' => $teacher->id, 'student_id' => $student->id,
            'scheduled_at' => now()->setTime(9, 0)->toDateTimeString(), 'duration_minutes' => 60,
            'status' => 'attended',
        ])->assertCreated();

        $second = $this->actingAs($admin, 'sanctum')->postJson('/api/system/lessons', [
            'teacher_id' => $teacher->id, 'student_id' => $student->id,
            'scheduled_at' => now()->setTime(11, 0)->toDateTimeString(), 'duration_minutes' => 90,
            'status' => 'attended',
        ])->assertCreated();

        // Second lesson cumulative = 1.0 + 1.5 = 2.5
        $this->assertEquals(2.5, $second->json('data.session_number_hours'));
    }

    /* ────────────────────────  TEACHER SELF-SCOPING  ─────────────────── */

    public function test_teacher_can_create_lesson_for_own_student(): void
    {
        ['user' => $user, 'teacher' => $teacher] = $this->teacherUser();
        $student = $this->lessonStudent(['assigned_teacher_id' => $teacher->id]);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'status'           => 'scheduled',
            ])
            ->assertCreated();

        $this->assertDatabaseHas('sys_lessons', [
            'student_id' => $student->id,
            'teacher_id' => $teacher->id,
        ]);
    }

    public function test_teacher_lesson_is_forced_to_own_teacher_id(): void
    {
        ['user' => $user, 'teacher' => $teacher] = $this->teacherUser();
        $other   = Teacher::factory()->create();
        $student = $this->lessonStudent(['assigned_teacher_id' => $teacher->id]);

        // Even if a teacher spoofs another teacher_id, it's overridden with their own.
        $this->actingAs($user, 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $other->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->setTime(12, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'status'           => 'scheduled',
            ])
            ->assertCreated();

        $this->assertDatabaseHas('sys_lessons', ['student_id' => $student->id, 'teacher_id' => $teacher->id]);
        $this->assertDatabaseMissing('sys_lessons', ['student_id' => $student->id, 'teacher_id' => $other->id]);
    }

    public function test_teacher_cannot_create_lesson_for_another_teachers_student(): void
    {
        ['user' => $user, 'teacher' => $teacher] = $this->teacherUser();
        $other   = Teacher::factory()->create();
        $student = $this->lessonStudent(['assigned_teacher_id' => $other->id]);

        $this->actingAs($user, 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $student->id,
                'scheduled_at'     => now()->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'status'           => 'scheduled',
            ])
            ->assertStatus(403);
    }

    public function test_teacher_cannot_edit_another_teachers_lesson(): void
    {
        ['user' => $user] = $this->teacherUser();
        $other   = Teacher::factory()->create();
        $student = $this->lessonStudent(['assigned_teacher_id' => $other->id]);
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $other, $package);

        $this->actingAs($user, 'sanctum')
            ->putJson("/api/system/lessons/{$lesson->id}", ['status' => 'attended'])
            ->assertStatus(403);
    }

    /* ─────────────────────────────  UPDATE  ─────────────────────────── */

    public function test_admin_can_update_lesson(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $teacher, $package);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->putJson("/api/system/lessons/{$lesson->id}", [
                'status' => 'attended',
                'notes'  => 'Great progress',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'attended')
            ->assertJsonPath('data.notes', 'Great progress');

        $this->assertDatabaseHas('sys_lessons', ['id' => $lesson->id, 'status' => 'attended']);
    }

    /**
     * The whole point of editing: a report went out with the wrong text, and the
     * correction — including emptying a field outright — has to stick.
     */
    public function test_admin_can_correct_a_report_on_an_existing_lesson(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $teacher, $package, [
            'content'        => 'Wrong surah',
            'notes'          => 'Typo in the notes',
            'homework'       => 'Page 12',
            'souvenir_image' => 'https://cdn.example.com/old.png',
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->putJson("/api/system/lessons/{$lesson->id}", [
                'content'        => 'Surah Al-Fatiha',
                'notes'          => 'Corrected notes',
                'homework'       => null,
                'souvenir_image' => 'https://cdn.example.com/new.png',
            ])
            ->assertOk()
            ->assertJsonPath('data.content', 'Surah Al-Fatiha')
            ->assertJsonPath('data.notes', 'Corrected notes')
            ->assertJsonPath('data.homework', null);

        $lesson->refresh();
        $this->assertSame('Surah Al-Fatiha', $lesson->content);
        $this->assertSame('Corrected notes', $lesson->notes);
        $this->assertNull($lesson->homework);
        $this->assertSame('https://cdn.example.com/new.png', $lesson->souvenir_image);
    }

    public function test_update_rejects_invalid_status(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $teacher, $package);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/lessons/{$lesson->id}", ['status' => 'bogus'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }

    /* ─────────────────────────────  DELETE  ─────────────────────────── */

    public function test_admin_can_delete_lesson(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);
        $lesson  = $this->makeLesson($student, $teacher, $package);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->deleteJson("/api/system/lessons/{$lesson->id}")
            ->assertNoContent();

        $this->assertSoftDeleted('sys_lessons', ['id' => $lesson->id]);
    }

    public function test_delete_recalculates_remaining_session_numbers(): void
    {
        $teacher = Teacher::factory()->create();
        $student = $this->lessonStudent();
        $package = $this->makePackage($student);

        $l1 = $this->makeLesson($student, $teacher, $package, ['status' => 'attended', 'scheduled_at' => now()->setTime(9, 0), 'duration_minutes' => 60, 'session_number_hours' => 1.0]);
        $l2 = $this->makeLesson($student, $teacher, $package, ['status' => 'attended', 'scheduled_at' => now()->setTime(11, 0), 'duration_minutes' => 60, 'session_number_hours' => 2.0]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->deleteJson("/api/system/lessons/{$l1->id}")
            ->assertNoContent();

        // l2 becomes the only lesson -> cumulative 1.0
        $this->assertEquals(1.0, $l2->fresh()->session_number_hours);
    }

    /* ────────────────  Archived teacher / student still label lessons  ──────────────── */

    public function test_lessons_index_still_names_an_archived_teacher_and_student(): void
    {
        $student = $this->lessonStudent();
        $teacher = Teacher::factory()->create();
        $this->makeLesson($student, $teacher, $this->makePackage($student));

        // Archiving soft-deletes the profiles; the lesson must keep its labels.
        $teacher->delete();
        $student->delete();

        $row = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/lessons')
            ->assertOk()
            ->json('data.0');

        $this->assertNotNull($row['teacher'], 'archived teacher still resolves');
        $this->assertNotNull($row['student'], 'archived student still resolves');
        $this->assertSame($teacher->user->name, $row['teacher']['name']);
        $this->assertSame($student->name, $row['student']['name']);
    }
}
