<?php

namespace Tests\Feature\System;

use App\Models\Course;
use App\Models\System\Certificate;
use App\Models\System\Student;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Tests\SystemTestCase;

class CertificateEndpointsTest extends SystemTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Cache::flush();
        Storage::fake('local');
    }

    public function test_admin_can_list_certificates(): void
    {
        Certificate::factory()->count(3)->create();

        $this->asAdmin()
            ->getJson('/api/system/certificates')
            ->assertOk()
            ->assertJsonStructure(['data', 'meta']);
    }

    public function test_list_certificates_requires_auth(): void
    {
        $this->getJson('/api/system/certificates')
            ->assertUnauthorized();
    }

    public function test_list_certificates_filter_by_type(): void
    {
        Certificate::factory()->create(['type' => 'ijazah']);
        Certificate::factory()->create(['type' => 'other']);

        $response = $this->asAdmin()
            ->getJson('/api/system/certificates?filter[type]=ijazah');

        $response->assertOk();
        foreach ($response->json('data') as $item) {
            $this->assertEquals('ijazah', $item['type']);
        }
    }

    public function test_list_certificates_filter_by_student_id(): void
    {
        $student = Student::factory()->create();
        Certificate::factory()->create(['student_id' => $student->id]);
        Certificate::factory()->create();

        $response = $this->asAdmin()
            ->getJson('/api/system/certificates?filter[student_id]=' . $student->id);

        $response->assertOk();
        $data = $response->json('data');
        $this->assertCount(1, $data);
        $this->assertEquals($student->id, $data[0]['student']['id']);
    }

    public function test_admin_can_show_certificate(): void
    {
        $cert = Certificate::factory()->create();

        $this->asAdmin()
            ->getJson('/api/system/certificates/' . $cert->id)
            ->assertOk()
            ->assertJsonPath('data.id', $cert->id);
    }

    public function test_show_certificate_returns_404_for_missing(): void
    {
        $this->asAdmin()
            ->getJson('/api/system/certificates/9999')
            ->assertNotFound();
    }

    public function test_admin_can_issue_certificate(): void
    {
        $student = Student::factory()->create();

        $payload = [
            'student_id' => $student->id,
            'type'       => 'course_completion',
            'title'      => 'Quran Memorization Certificate',
            'issued_on'  => '2026-05-01',
        ];

        $response = $this->asAdmin()
            ->postJson('/api/system/certificates', $payload);

        $response->assertCreated()
            ->assertJsonPath('data.type', 'course_completion')
            ->assertJsonPath('data.title', 'Quran Memorization Certificate');

        $certNumber = $response->json('data.certificate_number');
        $this->assertMatchesRegularExpression('/^CRT-\d{4}-\d{5}$/', $certNumber);

        $this->assertDatabaseHas('sys_certificates', [
            'student_id' => $student->id,
            'type'       => 'course_completion',
        ]);
    }

    public function test_issue_certificate_validates_required_fields(): void
    {
        $this->asAdmin()
            ->postJson('/api/system/certificates', [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['student_id', 'type', 'title', 'issued_on']);
    }

    public function test_certificate_number_format_is_crt_year_sequence(): void
    {
        $student = Student::factory()->create();

        $response = $this->asAdmin()->postJson('/api/system/certificates', [
            'student_id' => $student->id,
            'type'       => 'hifz_milestone',
            'title'      => 'Test cert',
            'issued_on'  => now()->toDateString(),
        ]);

        $response->assertCreated();
        $number = $response->json('data.certificate_number');
        $year = now()->year;
        $this->assertStringStartsWith("CRT-{$year}-", $number);
    }

    public function test_issuing_multiple_certificates_gives_sequential_numbers(): void
    {
        $student = Student::factory()->create();
        $year = now()->year;

        $payload = fn () => [
            'student_id' => $student->id,
            'type'       => 'other',
            'title'      => 'Cert',
            'issued_on'  => now()->toDateString(),
        ];

        $r1 = $this->asAdmin()->postJson('/api/system/certificates', $payload());
        $r2 = $this->asAdmin()->postJson('/api/system/certificates', $payload());

        $n1 = $r1->json('data.certificate_number');
        $n2 = $r2->json('data.certificate_number');

        $seq1 = (int) explode('-', $n1)[2];
        $seq2 = (int) explode('-', $n2)[2];

        $this->assertEquals(1, $seq2 - $seq1);
    }

    public function test_admin_can_revoke_certificate(): void
    {
        $cert = Certificate::factory()->create(['revoked_at' => null]);

        $this->asAdmin()
            ->postJson('/api/system/certificates/' . $cert->id . '/revoke')
            ->assertOk()
            ->assertJsonPath('data.id', $cert->id);

        $this->assertDatabaseHas('sys_certificates', [
            'id' => $cert->id,
        ]);

        $cert->refresh();
        $this->assertNotNull($cert->revoked_at);
    }

    public function test_revoke_returns_404_for_missing_certificate(): void
    {
        $this->asAdmin()
            ->postJson('/api/system/certificates/9999/revoke')
            ->assertNotFound();
    }

    public function test_teacher_without_permission_cannot_list_certificates(): void
    {
        ['user' => $user] = $this->teacherUser();

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/system/certificates')
            ->assertForbidden();
    }

    // ── Designs ───────────────────────────────────────────────────────────────

    private function design(array $theme = [], array $content = []): array
    {
        return [
            'language' => 'fr',
            'theme'    => array_merge([
                'colors'   => ['paper' => '#FFFFFF', 'ink' => '#12302A', 'primary' => '#18483C', 'accent' => '#C0A854'],
                'font'     => 'script',
                'motif'    => 'star',
                'ornament' => 'medium',
                'logo'     => null,
                'show'     => ['logo' => true, 'basmala' => true, 'arabicTitle' => true, 'seal' => true, 'hijriDate' => false, 'number' => true],
            ], $theme),
            'content' => array_merge([
                'heading'     => 'Certificat de réussite',
                'arabicTitle' => 'شهادة إتمام',
                'studentName' => 'Maryam Haddad',
                'achievement' => 'Juz Amma',
                'note'        => '',
            ], $content),
        ];
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'student_id' => Student::factory()->create()->id,
            'type'       => 'course_completion',
            'title'      => 'Juz Amma',
            'issued_on'  => '2026-12-20',
            'template'   => 'illumination',
            'design'     => $this->design(),
        ], $overrides);
    }

    public function test_a_certificate_keeps_the_design_it_was_issued_with(): void
    {
        $id = $this->asAdmin()
            ->postJson('/api/system/certificates', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.template', 'illumination')
            ->json('data.id');

        $this->asAdmin()
            ->getJson("/api/system/certificates/{$id}")
            ->assertOk()
            ->assertJsonPath('data.design.theme.font', 'script')
            ->assertJsonPath('data.design.content.arabicTitle', 'شهادة إتمام');
    }

    public function test_the_list_leaves_designs_out(): void
    {
        $this->asAdmin()->postJson('/api/system/certificates', $this->payload())->assertCreated();

        $this->asAdmin()
            ->getJson('/api/system/certificates')
            ->assertOk()
            ->assertJsonPath('data.0.template', 'illumination')
            ->assertJsonMissingPath('data.0.design');
    }

    public function test_the_list_can_be_searched_by_student_name(): void
    {
        $student = Student::factory()->create(['name' => 'Zaynab Unmistakable']);
        Certificate::factory()->create(['student_id' => $student->id]);
        Certificate::factory()->create();

        $this->asAdmin()
            ->getJson('/api/system/certificates?filter[q]=Unmistakable')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.student.name', 'Zaynab Unmistakable');
    }

    public function test_a_design_is_checked_before_it_is_stored(): void
    {
        $theme = $this->design()['theme'];

        $this->asAdmin()
            ->postJson('/api/system/certificates', $this->payload([
                'design' => $this->design(
                    ['font' => 'comic', 'colors' => ['accent' => 'red'] + $theme['colors'], 'logo' => 'https://example.com/logo.png'],
                    ['directorSignature' => 'data:text/html;base64,PHNjcmlwdD4='],
                ),
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors([
                'design.theme.font', 'design.theme.colors.accent', 'design.theme.logo', 'design.content.directorSignature',
            ]);
    }

    public function test_a_design_needs_to_name_its_template(): void
    {
        $this->asAdmin()
            ->postJson('/api/system/certificates', $this->payload(['template' => null]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['template']);

        $this->asAdmin()
            ->postJson('/api/system/certificates', $this->payload(['template' => 'classic']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['template']);
    }

    public function test_a_signature_image_is_stored_with_the_certificate(): void
    {
        $signature = 'data:image/png;base64,' . base64_encode(random_bytes(120_000));

        $this->asAdmin()
            ->postJson('/api/system/certificates', $this->payload([
                'design' => $this->design([], ['directorSignature' => $signature]),
            ]))
            ->assertCreated()
            ->assertJsonPath('data.design.content.directorSignature', $signature);
    }

    public function test_an_issued_certificate_can_be_corrected(): void
    {
        $id = $this->asAdmin()->postJson('/api/system/certificates', $this->payload())->json('data.id');
        $number = Certificate::find($id)->certificate_number;

        $this->asAdmin()
            ->patchJson("/api/system/certificates/{$id}", [
                'title'    => 'Juz Tabarak',
                'template' => 'dome',
                'design'   => $this->design([], ['achievement' => 'Juz Tabarak']),
            ])
            ->assertOk()
            ->assertJsonPath('data.certificate_number', $number)
            ->assertJsonPath('data.template', 'dome')
            ->assertJsonPath('data.design.content.achievement', 'Juz Tabarak');
    }

    public function test_a_revoked_certificate_cannot_be_edited(): void
    {
        $cert = Certificate::factory()->create(['revoked_at' => now(), 'title' => 'Before']);

        $this->asAdmin()
            ->patchJson("/api/system/certificates/{$cert->id}", ['title' => 'After'])
            ->assertUnprocessable();

        $this->assertSame('Before', $cert->fresh()->title);
    }

    public function test_a_certificate_names_its_teacher_and_course(): void
    {
        ['teacher' => $teacher, 'user' => $user] = $this->teacherUser();
        $course = Course::create([
            'slug' => 'tajweed', 'title' => 'Tajweed', 'short_description' => 'x', 'long_description' => 'x',
            'icon' => 'BookOpen', 'level' => 'Beginner', 'features' => ['x'], 'outcomes' => ['x'],
            'seo_title' => 'x', 'seo_description' => 'x',
            'curriculum' => [], 'personas' => [], 'faqs' => [], 'related_slugs' => [], 'specialty_tags' => [],
            'active' => true, 'sort_order' => 0,
        ]);
        $cert = Certificate::factory()->create(['teacher_id' => $teacher->id, 'course_id' => $course->id]);

        $this->asAdmin()
            ->getJson("/api/system/certificates/{$cert->id}")
            ->assertOk()
            ->assertJsonPath('data.teacher.name', $user->name)
            ->assertJsonPath('data.course.name', 'Tajweed');
    }

    // ── Templates ─────────────────────────────────────────────────────────────

    public function test_templates_are_empty_until_one_is_customised(): void
    {
        $response = $this->asAdmin()->getJson('/api/system/certificates/templates')->assertOk();

        $this->assertSame('{"data":{}}', $response->getContent());
    }

    public function test_a_template_can_be_customised_and_reset(): void
    {
        $this->asAdmin()
            ->putJson('/api/system/certificates/templates/mihrab', ['design' => $this->design(['motif' => 'lattice'])])
            ->assertOk();
        $this->asAdmin()
            ->putJson('/api/system/certificates/templates/mihrab', ['design' => $this->design(['motif' => 'rosette'])])
            ->assertOk();

        $this->asAdmin()
            ->getJson('/api/system/certificates/templates')
            ->assertOk()
            ->assertJsonPath('data.mihrab.theme.motif', 'rosette')
            ->assertJsonMissingPath('data.dome');

        $this->asAdmin()->deleteJson('/api/system/certificates/templates/mihrab')->assertNoContent();

        $this->asAdmin()
            ->getJson('/api/system/certificates/templates')
            ->assertJsonMissingPath('data.mihrab');
    }

    public function test_an_unknown_template_is_not_found(): void
    {
        $this->asAdmin()
            ->putJson('/api/system/certificates/templates/classic', ['design' => $this->design()])
            ->assertNotFound();
    }

    public function test_changing_a_template_leaves_issued_certificates_alone(): void
    {
        $id = $this->asAdmin()->postJson('/api/system/certificates', $this->payload())->json('data.id');

        $this->asAdmin()
            ->putJson('/api/system/certificates/templates/illumination', ['design' => $this->design(['font' => 'modern'])])
            ->assertOk();

        $this->assertSame('script', Certificate::find($id)->design['theme']['font']);
    }

    public function test_a_supervisor_sees_certificates_but_cannot_issue_or_redesign_them(): void
    {
        $supervisor = $this->staffUser('supervisor');
        $cert = Certificate::factory()->create();

        $this->actingAs($supervisor, 'sanctum');
        $this->getJson('/api/system/certificates')->assertOk();
        $this->getJson("/api/system/certificates/{$cert->id}")->assertOk();
        $this->getJson('/api/system/certificates/templates')->assertOk();

        $this->postJson('/api/system/certificates', $this->payload())->assertForbidden();
        $this->patchJson("/api/system/certificates/{$cert->id}", ['title' => 'x'])->assertForbidden();
        $this->putJson('/api/system/certificates/templates/dome', ['design' => $this->design()])->assertForbidden();
    }
}
