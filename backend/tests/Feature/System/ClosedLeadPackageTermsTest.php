<?php

namespace Tests\Feature\System;

use App\Models\System\Lead;
use App\Models\System\Student;
use App\Models\System\StudentPackage;
use App\Models\System\Teacher;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;
use Tests\SystemTestCase;

/**
 * Staff correct a student's deal on the closed lead (the Kanban edit form). Those figures used to
 * stay on the lead: the form said 5 hours while package #0 went on counting 4 — "the system
 * refuses to edit the package".
 */
class ClosedLeadPackageTermsTest extends SystemTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Role::firstOrCreate(['name' => 'student', 'guard_name' => 'web']);
        Http::fake();
    }

    /** What the edit form posts: every package field, changed or not. */
    private function form(array $overrides = []): array
    {
        return array_merge([
            'name'               => 'Deal Probe',
            'package_hours'      => 4,
            'subscription_price' => 40,
            'currency'           => 'EUR',
            'notes'              => null,
        ], $overrides);
    }

    /** A lead closed the way the dialog closes one: save the form, then convert. */
    private function closedLead(): Lead
    {
        $id = $this->asAdmin()
            ->postJson('/api/system/leads', ['name' => 'Deal Probe', 'source' => 'manual_entry'])
            ->assertCreated()
            ->json('data.id');

        $this->patchJson("/api/system/leads/{$id}", $this->form())->assertOk();
        $this->postJson("/api/system/leads/{$id}/convert", [
            'package_hours'       => 4,
            'package_price_minor' => 4000,
            'currency'            => 'EUR',
        ])->assertOk();

        return Lead::findOrFail($id);
    }

    private function first(Lead $lead): StudentPackage
    {
        return StudentPackage::where('student_id', $lead->student_id)->orderBy('package_number')->firstOrFail();
    }

    public function test_correcting_the_hours_and_price_on_a_closed_lead_resizes_package_zero(): void
    {
        $lead = $this->closedLead();
        $this->assertSame(4, (int) $this->first($lead)->package_hours);

        $this->patchJson("/api/system/leads/{$lead->id}", $this->form(['package_hours' => 5, 'subscription_price' => 30]))
            ->assertOk();

        $first = $this->first($lead);
        $this->assertSame(5, (int) $first->package_hours);
        $this->assertSame(3000, (int) $first->tariff_at_time);
        $this->assertSame('paid', $first->status, 'still the paid down payment');

        $student = Student::findOrFail($lead->student_id);
        $this->assertSame(5, $student->package_hours_default, 'later packages inherit the corrected deal');
        $this->assertSame(3000, $student->hourly_rate_minor);
    }

    public function test_the_new_size_re_shifts_the_lessons_already_given(): void
    {
        $lead    = $this->closedLead();
        $teacher = Teacher::factory()->create();
        foreach ([1, 2, 3, 4] as $day) {
            $this->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $lead->student_id,
                'scheduled_at'     => now()->subDays(30 - $day)->setTime(10, 0)->toDateTimeString(),
                'duration_minutes' => 60,
                'status'           => 'attended',
            ])->assertCreated();
        }
        $this->assertSame(2, StudentPackage::where('student_id', $lead->student_id)->count(), '#0 full, #1 owed');

        $this->patchJson("/api/system/leads/{$lead->id}", $this->form(['package_hours' => 5]))->assertOk();

        $packages = StudentPackage::where('student_id', $lead->student_id)->orderBy('package_number')->get();
        $this->assertCount(1, $packages, 'the 5-hour #0 still has room, so nothing is owed yet');
        $this->assertEquals(4, $packages[0]->consumed_hours);
    }

    public function test_re_saving_a_closed_lead_does_not_undo_a_correction_made_on_the_payments_page(): void
    {
        $lead  = $this->closedLead();
        $first = $this->first($lead);
        $this->patchJson("/api/system/student-packages/{$first->id}", ['package_hours' => 6, 'tariff_at_time' => 5500])->assertOk();

        // Fixing a note re-posts the lead's own (older) package figures untouched.
        $this->patchJson("/api/system/leads/{$lead->id}", $this->form(['notes' => 'called back']))->assertOk();

        $first->refresh();
        $this->assertSame(6, (int) $first->package_hours);
        $this->assertSame(5500, (int) $first->tariff_at_time);
    }

    public function test_clearing_the_figures_on_a_closed_lead_leaves_the_package_alone(): void
    {
        $lead = $this->closedLead();

        $this->patchJson("/api/system/leads/{$lead->id}", $this->form(['package_hours' => null, 'subscription_price' => null]))
            ->assertOk();

        $first = $this->first($lead);
        $this->assertSame(4, (int) $first->package_hours);
        $this->assertSame(4000, (int) $first->tariff_at_time);
    }

    public function test_an_open_leads_figures_do_not_touch_packages_before_it_is_closed(): void
    {
        $id = $this->asAdmin()
            ->postJson('/api/system/leads', ['name' => 'Deal Probe', 'source' => 'manual_entry'])
            ->assertCreated()
            ->json('data.id');
        $studentId = Lead::findOrFail($id)->student_id;
        $before    = StudentPackage::where('student_id', $studentId)->get(['id', 'package_hours', 'tariff_at_time'])->toArray();

        $this->patchJson("/api/system/leads/{$id}", $this->form(['package_hours' => 10, 'subscription_price' => 90]))->assertOk();

        $this->assertSame($before, StudentPackage::where('student_id', $studentId)->get(['id', 'package_hours', 'tariff_at_time'])->toArray());
    }
}
