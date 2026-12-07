<?php

namespace Tests\Feature\Api\V1;

use App\Models\TeacherApplication;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class TeacherApplicationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Http::fake([
            'https://challenges.cloudflare.com/turnstile/v0/siteverify' => Http::response(['success' => true], 200),
        ]);
    }

    private function validPayload(array $overrides = []): array
    {
        return array_merge([
            'name'             => 'Khadija Benali',
            'email'            => 'khadija@example.com',
            'phone'            => '+33 612345678',
            'country'          => 'France',
            'gender'           => 'female',
            'subjects'         => ['quran', 'tajweed'],
            'languages'        => ['arabic', 'french'],
            'years_experience' => 6,
            'has_ijazah'       => true,
            'teaches_children' => true,
            'qualifications'   => 'Ijazah in Hafs, licence in Arabic.',
            'message'          => 'I have taught Quran to children online for six years.',
            'cv_url'           => 'https://drive.google.com/file/d/abc',
            'locale'           => 'fr',
            'turnstileToken'   => 'test-token',
        ], $overrides);
    }

    public function test_saves_an_application_as_new_with_a_reference(): void
    {
        $this->postJson('/api/v1/teacher-applications', $this->validPayload())
            ->assertCreated()
            ->assertJsonPath('reference', fn ($ref) => str_starts_with($ref, 'TA-'));

        $application = TeacherApplication::sole();
        $this->assertSame('new', $application->status);
        $this->assertSame(['quran', 'tajweed'], $application->subjects);
        $this->assertSame(['arabic', 'french'], $application->languages);
        $this->assertTrue($application->has_ijazah);
    }

    public function test_requires_the_core_fields(): void
    {
        $this->postJson('/api/v1/teacher-applications', ['turnstileToken' => 'test-token'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['name', 'email', 'phone', 'gender', 'subjects', 'languages', 'has_ijazah', 'message']);
    }

    public function test_refuses_subjects_and_languages_outside_the_list(): void
    {
        $this->postJson('/api/v1/teacher-applications', $this->validPayload([
            'subjects'  => ['quran', 'astrology'],
            'languages' => ['klingon'],
        ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['subjects.1', 'languages.0']);
    }

    public function test_keeps_each_subject_once(): void
    {
        $this->postJson('/api/v1/teacher-applications', $this->validPayload(['subjects' => ['quran', 'quran', 'arabic']]))
            ->assertCreated();

        $this->assertSame(['quran', 'arabic'], TeacherApplication::sole()->subjects);
    }

    public function test_optional_fields_may_be_left_out(): void
    {
        $payload = $this->validPayload();
        unset($payload['country'], $payload['years_experience'], $payload['teaches_children'], $payload['qualifications'], $payload['cv_url'], $payload['locale']);

        $this->postJson('/api/v1/teacher-applications', $payload)->assertCreated();
    }
}
