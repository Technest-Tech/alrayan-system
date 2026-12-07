<?php

namespace Tests\Feature\System;

use App\Models\TeacherApplication;
use Tests\SystemTestCase;

class TeacherApplicationEndpointsTest extends SystemTestCase
{
    private function application(array $attributes = []): TeacherApplication
    {
        static $n = 0;
        $n++;

        return TeacherApplication::create(array_merge([
            'reference'  => sprintf('TA-2026-%04d', $n),
            'name'       => "Applicant {$n}",
            'email'      => "applicant{$n}@example.com",
            'phone'      => '+33 61234567' . ($n % 10),
            'gender'     => 'female',
            'subjects'   => ['quran'],
            'languages'  => ['arabic', 'french'],
            'has_ijazah' => true,
            'message'    => 'I would love to teach at the academy.',
        ], $attributes));
    }

    public function test_requires_the_site_permission(): void
    {
        $this->actingAs($this->staffUser('accountant'), 'sanctum')
            ->getJson('/api/system/site/teacher-applications')
            ->assertForbidden();
    }

    public function test_lists_new_applications_first(): void
    {
        $this->application(['name' => 'Already seen', 'status' => 'reviewing']);
        $this->application(['name' => 'Fresh one']);

        $names = $this->asAdmin()->getJson('/api/system/site/teacher-applications')
            ->assertOk()
            ->json('data.*.name');

        $this->assertSame('Fresh one', $names[0]);
    }

    public function test_filters_by_status_gender_subject_and_text(): void
    {
        $this->application(['name' => 'Amina', 'subjects' => ['quran', 'arabic']]);
        $this->application(['name' => 'Yusuf', 'gender' => 'male', 'status' => 'interview', 'subjects' => ['hifz']]);
        $this->application(['name' => 'Maryam', 'status' => 'rejected', 'subjects' => ['arabic']]);

        $total = fn (string $query) => $this->asAdmin()->getJson("/api/system/site/teacher-applications?{$query}")->json('total');

        $this->assertSame(1, $total('status=interview'));
        $this->assertSame(1, $total('gender=male'));
        $this->assertSame(2, $total('subject=arabic'));
        $this->assertSame(1, $total('search=Maryam'));
    }

    public function test_stats_count_every_status(): void
    {
        $this->application();
        $this->application();
        $this->application(['status' => 'accepted']);

        $this->asAdmin()->getJson('/api/system/site/teacher-applications/stats')
            ->assertOk()
            ->assertJsonPath('data.total', 3)
            ->assertJsonPath('data.by_status.new', 2)
            ->assertJsonPath('data.by_status.accepted', 1)
            ->assertJsonPath('data.by_status.rejected', 0);
    }

    public function test_moves_an_application_along_and_keeps_notes(): void
    {
        $application = $this->application();

        $this->asAdmin()
            ->patchJson("/api/system/site/teacher-applications/{$application->id}", [
                'status'      => 'interview',
                'admin_notes' => 'Call on Tuesday.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'interview');

        $this->assertSame('Call on Tuesday.', $application->fresh()->admin_notes);
    }

    public function test_refuses_an_unknown_status(): void
    {
        $application = $this->application();

        $this->asAdmin()
            ->patchJson("/api/system/site/teacher-applications/{$application->id}", ['status' => 'hired-yesterday'])
            ->assertUnprocessable();
    }

    public function test_deletes_an_application(): void
    {
        $application = $this->application();

        $this->asAdmin()->deleteJson("/api/system/site/teacher-applications/{$application->id}")->assertNoContent();

        $this->assertModelMissing($application);
    }
}
