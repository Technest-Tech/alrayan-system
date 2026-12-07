<?php

namespace Tests\Feature\System;

use App\Models\Course;
use App\Models\System\Lead;
use App\Models\System\LeadFollowUp;
use App\Models\System\Teacher;
use App\Models\TrialBooking;
use App\Services\System\LeadFromTrialBookingConverter;
use App\Models\User;
use App\Support\System\Permissions\PermissionRegistry;
use Spatie\Permission\Models\Role;
use Tests\SystemTestCase;

class LeadEndpointsTest extends SystemTestCase
{
    /** A non-admin user that still holds every lead permission (e.g. supervisor). */
    private function supervisorUser(): User
    {
        $role = Role::firstOrCreate(['name' => 'supervisor', 'guard_name' => 'web']);
        $role->syncPermissions(array_values(array_filter(
            PermissionRegistry::all(),
            fn ($p) => str_starts_with($p, 'leads.') || str_starts_with($p, 'lead_followups.'),
        )));

        $user = User::factory()->create(['role' => 'supervisor', 'is_active' => true]);
        $user->syncRoles(['supervisor']);

        return $user->fresh();
    }

    private function makeCourse(): Course
    {
        return Course::create([
            'slug'              => 'course-' . uniqid(),
            'title'             => 'Test Course',
            'short_description' => 'Short description.',
            'long_description'  => 'Long description.',
            'icon'              => 'BookOpen',
            'level'             => 'Beginner',
            'features'          => ['Feature 1'],
            'seo_title'         => 'Test SEO Title',
            'seo_description'   => 'Test SEO Description.',
            'outcomes'          => ['Outcome 1'],
            'curriculum'        => [['module' => 'Module 1', 'topics' => ['Topic 1']]],
            'personas'          => [['title' => 'Persona 1', 'description' => 'Desc.']],
            'faqs'              => [['q' => 'Q?', 'a' => 'A.']],
            'related_slugs'     => [],
            'specialty_tags'    => ['Test'],
            'active'            => true,
            'sort_order'        => 0,
        ]);
    }

    // ---------------------------------------------------------------- READ ---

    public function test_admin_can_list_leads(): void
    {
        Lead::factory()->count(3)->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/leads')
            ->assertOk()
            ->assertJsonStructure(['data', 'meta']);
    }

    public function test_list_filters_by_status(): void
    {
        Lead::factory()->newLead()->count(2)->create();
        Lead::factory()->interested()->create();

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/leads?filter[status]=new_lead')
            ->assertOk();

        $this->assertCount(2, $response->json('data'));
        $this->assertSame('new_lead', $response->json('data.0.status'));
    }

    public function test_list_filters_by_platform_and_priority(): void
    {
        Lead::factory()->create(['platform' => 'instagram', 'priority' => 'high']);
        Lead::factory()->create(['platform' => 'facebook', 'priority' => 'low']);

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/leads?filter[platform]=instagram&filter[priority]=high')
            ->assertOk();

        $this->assertCount(1, $response->json('data'));
        $this->assertSame('instagram', $response->json('data.0.platform'));
    }

    public function test_list_can_search_by_name(): void
    {
        Lead::factory()->create(['name' => 'Zaynab Distinctive']);
        Lead::factory()->create(['name' => 'Someone Else']);

        $response = $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson('/api/system/leads?filter[q]=Distinctive')
            ->assertOk();

        $this->assertCount(1, $response->json('data'));
        $this->assertSame('Zaynab Distinctive', $response->json('data.0.name'));
    }

    public function test_admin_can_view_single_lead(): void
    {
        $lead = Lead::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/leads/{$lead->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $lead->id);
    }

    // -------------------------------------------------------------- CREATE ---

    public function test_admin_can_create_lead(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'   => 'Sara Ahmed',
                'email'  => 'sara@example.com',
                'phone'  => '+201001234567',
                'source' => 'website_form',
            ])
            ->assertCreated()
            ->assertJsonPath('data.name', 'Sara Ahmed')
            ->assertJsonPath('data.status', 'new_lead');

        $this->assertDatabaseHas('sys_leads', [
            'email'  => 'sara@example.com',
            'status' => 'new_lead',
        ]);

        // A new lead provisions a real student (+ user, role=student) with no payment data yet.
        $lead = \App\Models\System\Lead::where('email', 'sara@example.com')->firstOrFail();
        $this->assertNotNull($lead->student_id);
        $this->assertDatabaseHas('sys_students', ['id' => $lead->student_id, 'status' => 'trial']);
    }

    public function test_create_lead_without_source_defaults_to_manual_entry(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', ['name' => 'No Source'])
            ->assertCreated()
            ->assertJsonPath('data.source', 'manual_entry');
    }

    public function test_create_lead_with_an_email_already_in_use_succeeds(): void
    {
        $admin = $this->adminUser();

        // A sibling lead, and a lead sharing an existing staff address.
        foreach (['Sibling One' => 'family@example.com', 'Sibling Two' => 'family@example.com', 'Staff Twin' => $admin->email] as $name => $email) {
            $this->actingAs($admin, 'sanctum')
                ->postJson('/api/system/leads', ['name' => $name, 'email' => $email, 'source' => 'manual_entry'])
                ->assertCreated()
                ->assertJsonPath('data.email', $email);
        }

        // The second sibling's student identity falls back to a synthesized address.
        $second = Lead::where('name', 'Sibling Two')->firstOrFail();
        $this->assertNotNull($second->student_id);
        $this->assertNotSame('family@example.com', $second->student->user->email);
    }

    public function test_lead_assigned_teacher_flows_onto_provisioned_student(): void
    {
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'                => 'Yousef Ali',
                'source'              => 'manual_entry',
                'assigned_teacher_id' => $teacher->id,
            ])
            ->assertCreated();

        $lead = Lead::where('name', 'Yousef Ali')->firstOrFail();

        // The teacher is set on the student (not the lead) so it's filterable in the calendar.
        $this->assertDatabaseHas('sys_students', [
            'id'                  => $lead->student_id,
            'assigned_teacher_id' => $teacher->id,
        ]);

        // Assigning a teacher up front advances the lead to "waiting for trial".
        $this->assertSame('waiting_for_trial', $lead->status);

        // The student list endpoint filters by that teacher.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/students?filter[assigned_teacher_id]={$teacher->id}")
            ->assertOk()
            ->assertJsonPath('data.0.id', $lead->student_id);

        // The lead resource surfaces the assigned teacher (so the dialog can prefill it on close).
        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/leads/{$lead->id}")
            ->assertOk()
            ->assertJsonPath('data.assigned_teacher_id', $teacher->id);
    }

    public function test_assigning_teacher_on_update_advances_lead_to_waiting_for_trial(): void
    {
        // Lead created without a teacher → stays new_lead.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', ['name' => 'Late Assign', 'source' => 'manual_entry'])
            ->assertCreated();

        $lead    = Lead::where('name', 'Late Assign')->firstOrFail();
        $teacher = Teacher::factory()->create();
        $this->assertSame('new_lead', $lead->status);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['assigned_teacher_id' => $teacher->id])
            ->assertOk();

        $this->assertSame('waiting_for_trial', $lead->fresh()->status);
        $this->assertDatabaseHas('sys_students', ['id' => $lead->student_id, 'assigned_teacher_id' => $teacher->id]);
    }

    public function test_assigning_a_teacher_to_a_website_lead_reaches_the_teachers_students(): void
    {
        // Leads from the public booking form are created without a student. Assigning a
        // teacher used to be dropped silently while the lead still moved to "waiting for
        // trial", so the teacher never saw the student.
        $booking = TrialBooking::create([
            'reference'       => 'TB-TEST-1',
            'name'            => 'Website Visitor',
            'email'           => null,
            'phone'           => '+33612345678',
            'country'         => 'France',
            'age_group'       => 'kid-9-12',
            'course_interest' => 'Coran',
            'preferred_time'  => 'evening',
            'timezone'        => 'Europe/Paris',
        ]);
        $lead = app(LeadFromTrialBookingConverter::class)->convert($booking);
        $this->assertNull($lead->student_id);

        ['user' => $teacherUser, 'teacher' => $teacher] = $this->teacherUser();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['assigned_teacher_id' => $teacher->id])
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_for_trial');

        $lead->refresh();
        $this->assertNotNull($lead->student_id);
        $this->assertDatabaseHas('sys_students', ['id' => $lead->student_id, 'assigned_teacher_id' => $teacher->id]);

        $this->actingAs($teacherUser, 'sanctum')
            ->getJson('/api/system/teachers/me/students')
            ->assertOk()
            ->assertJsonFragment(['id' => $lead->student_id]);
    }

    public function test_creating_a_trial_lesson_advances_lead_to_waiting_for_payment(): void
    {
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name' => 'Trial Kid', 'source' => 'manual_entry', 'assigned_teacher_id' => $teacher->id,
            ])
            ->assertCreated();

        $lead = Lead::where('name', 'Trial Kid')->firstOrFail();
        $this->assertSame('waiting_for_trial', $lead->status);

        // The teacher logs a trial lesson + report for the student.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/lessons', [
                'teacher_id'       => $teacher->id,
                'student_id'       => $lead->student_id,
                'scheduled_at'     => now()->toISOString(),
                'duration_minutes' => 60,
                'status'           => 'trial',
            ])
            ->assertCreated();

        $this->assertSame('waiting_for_payment', $lead->fresh()->status);
    }

    public function test_create_lead_persists_extended_fields(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'               => 'Family Lead',
                'source'             => 'manual_entry',
                'platform'           => 'instagram',
                'priority'           => 'high',
                'age'                => 12,
                'gender'             => 'male',
                'city'               => 'Cairo',
                'package_hours'      => 8,
                'subscription_price' => 1200.50,
                'currency'           => 'EGP',
                'payment_method'     => 'cash',
                'is_family_lead'     => true,
            ])
            ->assertCreated()
            ->assertJsonPath('data.priority', 'high')
            ->assertJsonPath('data.is_family_lead', true);

        $this->assertDatabaseHas('sys_leads', [
            'name'     => 'Family Lead',
            'platform' => 'instagram',
            'city'     => 'Cairo',
        ]);
    }

    public function test_create_lead_accepts_explicit_nulls_for_empty_boxes(): void
    {
        // The form posts null (not undefined) for every box left empty, so that clearing one
        // on edit actually clears it. Creation has to swallow the same shape.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'                   => 'Bare Minimum',
                'source'                 => 'manual_entry',
                'email'                  => null,
                'phone'                  => null,
                'age'                    => null,
                'gender'                 => null,
                'country'                => null,
                'city'                   => null,
                'course_interest_id'     => null,
                'platform'               => null,
                'platform_url'           => null,
                'package_hours'          => null,
                'subscription_price'     => null,
                'currency'               => null,
                'payment_method'         => null,
                'notes'                  => null,
                'rejection_reason'       => null,
                'assigned_supervisor_id' => null,
                'assigned_teacher_id'    => null,
            ])
            ->assertCreated();

        $lead = Lead::where('name', 'Bare Minimum')->firstOrFail();
        $this->assertNotNull($lead->student, 'A lead still provisions a student.');
    }

    public function test_create_lead_validates_required_name(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', ['source' => 'manual_entry'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['name']);
    }

    public function test_create_lead_rejects_invalid_status(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'   => 'Bad Status',
                'source' => 'manual_entry',
                'status' => 'contacted', // legacy value, no longer valid
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }

    // -------------------------------------------------------------- UPDATE ---

    public function test_admin_can_update_lead_fields(): void
    {
        $lead = Lead::factory()->newLead()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", [
                'name'  => 'Renamed Lead',
                'notes' => 'Called, very interested',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Renamed Lead')
            ->assertJsonPath('data.notes', 'Called, very interested');
    }

    public function test_admin_can_advance_status_through_pipeline(): void
    {
        $lead = Lead::factory()->newLead()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'interested'])
            ->assertOk()
            ->assertJsonPath('data.status', 'interested');

        $this->assertDatabaseHas('sys_leads', ['id' => $lead->id, 'status' => 'interested']);
    }

    public function test_lead_can_move_freely_between_open_statuses(): void
    {
        // Free movement: new_lead -> waiting_for_payment (skipping stages) is now allowed.
        $lead = Lead::factory()->newLead()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'waiting_for_payment'])
            ->assertOk()
            ->assertJsonPath('data.status', 'waiting_for_payment');

        $this->assertDatabaseHas('sys_leads', ['id' => $lead->id, 'status' => 'waiting_for_payment']);
    }

    public function test_status_cannot_be_set_to_closed_via_update(): void
    {
        $lead = Lead::factory()->interested()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'closed'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }

    public function test_admin_can_reopen_lost_lead(): void
    {
        $lead = Lead::factory()->lost()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'interested'])
            ->assertOk()
            ->assertJsonPath('data.status', 'interested');
    }

    public function test_supervisor_can_move_owned_lead_backward(): void
    {
        // Free movement: a supervisor who owns the lead can move it to any open status,
        // including an earlier pipeline stage.
        $supervisor = $this->supervisorUser();
        $lead = Lead::factory()->interested()->create(['assigned_supervisor_id' => $supervisor->id]);

        $this->actingAs($supervisor, 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'new_lead'])
            ->assertOk()
            ->assertJsonPath('data.status', 'new_lead');
    }

    public function test_closed_lead_cannot_be_moved_back_through_pipeline(): void
    {
        $lead = Lead::factory()->closed()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'interested'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['status']);
    }

    public function test_a_terminal_lead_can_still_have_its_other_fields_edited(): void
    {
        // The edit form always posts back the status it loaded. Re-stating the current status
        // is a no-op, not a transition — otherwise no closed or lost lead could ever be edited.
        foreach (['closed', 'lost'] as $status) {
            $lead = Lead::factory()->{$status === 'closed' ? 'closed' : 'lost'}()->create();

            $this->actingAs($this->adminUser(), 'sanctum')
                ->patchJson("/api/system/leads/{$lead->id}", [
                    'name'   => "Edited {$status}",
                    'notes'  => 'Reached them again.',
                    'status' => $status,
                ])
                ->assertOk()
                ->assertJsonPath('data.name', "Edited {$status}");

            $this->assertDatabaseHas('sys_leads', [
                'id'     => $lead->id,
                'name'   => "Edited {$status}",
                'notes'  => 'Reached them again.',
                'status' => $status,
            ]);
        }
    }

    public function test_a_converted_lead_can_be_renamed_and_the_rename_reaches_its_student(): void
    {
        // The test above uses Lead::factory()->closed(), which has NO linked student, so it never
        // runs mirrorIdentityToStudent(). In production every lead provisions a student at
        // creation, so a real closed-lead edit always does. Drive the real path end to end.
        $admin = $this->adminUser();

        $leadId = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/system/leads', [
                'name'     => 'Original Name',
                'email'    => 'converted-rename@example.com',
                'phone'    => '+201000000001',
                'whatsapp' => '+201000000001',
                'source'   => 'manual_entry',
                'status'   => 'waiting_for_payment',
            ])
            ->assertCreated()
            ->json('data.id');

        $this->assertNotNull(Lead::findOrFail($leadId)->student_id, 'lead should provision a student');

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/system/leads/{$leadId}/convert", [
                'package_hours'       => 8,
                'package_price_minor' => 20000,
            ])
            ->assertSuccessful();

        $this->assertSame('closed', Lead::findOrFail($leadId)->status);

        // Exactly what AddLeadDialog sends for a closed lead: every field except `status`.
        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/system/leads/{$leadId}", [
                'name'     => 'Edited Name',
                'email'    => 'converted-rename@example.com',
                'phone'    => '+201000000001',
                'whatsapp' => '+201000000001',
                'payload'  => [
                    'emails' => [['value' => 'converted-rename@example.com', 'primary' => true]],
                    'phones' => [['value' => '+201000000001', 'primary' => true]],
                ],
            ])
            ->assertOk();

        $lead    = Lead::findOrFail($leadId);
        $student = $lead->student;

        $this->assertSame('Edited Name', $lead->name);
        $this->assertSame('closed', $lead->status, 'the rename must not disturb the status');
        $this->assertSame('Edited Name', $student->name, 'the student profile mirrors the rename');
        $this->assertSame('Edited Name', $student->user->name, 'the users row mirrors the rename');
    }

    public function test_marking_a_lead_lost_from_the_edit_form_derives_the_reason(): void
    {
        // The edit form collects a `rejection_reason`, never a `lost_reason` — the pipeline's
        // "a reason is required" guard must be satisfied from that rather than failing the save.
        $lead = Lead::factory()->newLead()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", [
                'status'           => 'lost',
                'rejection_reason' => 'price',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'lost');

        $this->assertSame('price', $lead->fresh()->lost_reason);
    }

    public function test_dragging_a_lead_to_lost_without_a_reason_still_works(): void
    {
        // The kanban drop sends nothing but the status.
        $lead = Lead::factory()->newLead()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['status' => 'lost'])
            ->assertOk()
            ->assertJsonPath('data.status', 'lost');

        $this->assertSame('other', $lead->fresh()->lost_reason);
    }

    public function test_an_explicit_status_wins_over_the_teacher_auto_advance(): void
    {
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', ['name' => 'Both At Once', 'source' => 'manual_entry'])
            ->assertCreated();

        $lead    = Lead::where('name', 'Both At Once')->firstOrFail();
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", [
                'assigned_teacher_id' => $teacher->id,
                'status'              => 'interested',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'interested');
    }

    public function test_a_teacher_can_be_unassigned_from_a_lead(): void
    {
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name' => 'Drop Teacher', 'source' => 'manual_entry', 'assigned_teacher_id' => $teacher->id,
            ])
            ->assertCreated();

        $lead = Lead::where('name', 'Drop Teacher')->firstOrFail();
        $this->assertSame($teacher->id, $lead->student->assigned_teacher_id);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['assigned_teacher_id' => null])
            ->assertOk();

        $this->assertNull($lead->fresh()->student->assigned_teacher_id);
    }

    public function test_editing_a_lead_mirrors_the_identity_onto_its_provisioned_student(): void
    {
        // Every lead provisions a real student + users row up front, and the directory,
        // calendar and WhatsApp report all read THAT record — not sys_leads.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', [
                'name'   => 'Original Name',
                'email'  => 'orig@example.com',
                'phone'  => '+1000',
                'source' => 'manual_entry',
            ])
            ->assertCreated();

        $lead = Lead::where('name', 'Original Name')->firstOrFail();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", [
                'name'    => 'Renamed Person',
                'email'   => 'new@example.com',
                'phone'   => '+2000',
                'country' => 'EG',
                'gender'  => 'male',
                'payload' => [
                    'emails' => [['value' => 'new@example.com', 'primary' => true]],
                    'phones' => [['value' => '+2000', 'primary' => true]],
                ],
            ])
            ->assertOk();

        $student = $lead->fresh()->student;

        $this->assertDatabaseHas('sys_students', [
            'id'       => $student->id,
            'name'     => 'Renamed Person',
            'email'    => 'new@example.com',
            'whatsapp' => '+2000',
            'country'  => 'EG',
        ]);

        $this->assertDatabaseHas('users', [
            'id'       => $student->user_id,
            'name'     => 'Renamed Person',
            'email'    => 'new@example.com',
            'whatsapp' => '+2000',
            'gender'   => 'male',
        ]);
    }

    public function test_an_email_already_taken_by_someone_else_does_not_break_the_edit(): void
    {
        $other = User::factory()->create(['email' => 'taken@example.com']);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads', ['name' => 'Clash', 'source' => 'manual_entry'])
            ->assertCreated();

        $lead = Lead::where('name', 'Clash')->firstOrFail();

        // The lead keeps the address; the identity row is simply left alone.
        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", [
                'name'  => 'Clash Renamed',
                'email' => 'taken@example.com',
            ])
            ->assertOk();

        $this->assertSame('taken@example.com', $lead->fresh()->email);
        $this->assertSame('Clash Renamed', $lead->fresh()->student->name);
        $this->assertNotSame('taken@example.com', $lead->fresh()->student->user->email);
        $this->assertSame($other->id, User::where('email', 'taken@example.com')->sole()->id);
    }

    public function test_a_cleared_field_is_actually_cleared(): void
    {
        $lead = Lead::factory()->newLead()->create(['city' => 'Cairo', 'notes' => 'old note', 'age' => 30]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/leads/{$lead->id}", ['city' => null, 'notes' => null, 'age' => null])
            ->assertOk();

        $fresh = $lead->fresh();
        $this->assertNull($fresh->city);
        $this->assertNull($fresh->notes);
        $this->assertNull($fresh->age);
    }

    // -------------------------------------------------------------- DELETE ---

    public function test_admin_can_delete_lead(): void
    {
        $lead = Lead::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->deleteJson("/api/system/leads/{$lead->id}")
            ->assertOk()
            ->assertJsonPath('message', 'Lead deleted.');

        $this->assertSoftDeleted('sys_leads', ['id' => $lead->id]);
    }

    // -------------------------------------------------------------- ASSIGN ---

    public function test_admin_can_assign_lead_to_supervisor(): void
    {
        $lead       = Lead::factory()->create();
        $supervisor = $this->supervisorUser();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/assign", [
                'supervisor_id' => $supervisor->id,
            ])
            ->assertOk()
            ->assertJsonPath('data.assigned_supervisor_id', $supervisor->id);

        $this->assertDatabaseHas('sys_leads', [
            'id'                     => $lead->id,
            'assigned_supervisor_id' => $supervisor->id,
        ]);
    }

    public function test_admin_can_bulk_assign_leads(): void
    {
        $leads      = Lead::factory()->count(3)->create();
        $supervisor = $this->supervisorUser();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson('/api/system/leads/bulk-assign', [
                'lead_ids'      => $leads->pluck('id')->all(),
                'supervisor_id' => $supervisor->id,
            ])
            ->assertOk()
            ->assertJsonPath('message', '3 leads assigned.');

        foreach ($leads as $lead) {
            $this->assertDatabaseHas('sys_leads', [
                'id'                     => $lead->id,
                'assigned_supervisor_id' => $supervisor->id,
            ]);
        }
    }

    // ------------------------------------------------------------ MARK LOST ---

    public function test_admin_can_mark_lead_as_lost(): void
    {
        $lead = Lead::factory()->interested()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/mark-lost", [
                'lost_reason' => 'price',
                'lost_notes'  => 'Too expensive for them',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'lost');

        $this->assertDatabaseHas('sys_leads', [
            'id'          => $lead->id,
            'status'      => 'lost',
            'lost_reason' => 'price',
        ]);
    }

    public function test_mark_lost_requires_reason(): void
    {
        $lead = Lead::factory()->interested()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/mark-lost", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lost_reason']);
    }

    // -------------------------------------------------------------- CONVERT ---

    public function test_admin_can_convert_lead_to_student(): void
    {
        $lead    = Lead::factory()->waitingForPayment()->create();
        $course  = $this->makeCourse();
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/convert", [
                'course_id'            => $course->id,
                'assigned_teacher_id'  => $teacher->id,
                'timezone'             => 'Africa/Cairo',
                'student_type'         => 'adult',
                'session_duration_min' => 60,
                'package_hours'        => 8,
                'package_price_minor'  => 120000,
                'currency'             => 'EGP',
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Lead converted to student.');

        $this->assertDatabaseHas('sys_leads', [
            'id'     => $lead->id,
            'status' => 'closed',
        ]);
        $this->assertDatabaseHas('sys_students', [
            'lead_id'               => $lead->id,
            'package_hours_default' => 8,
            'hourly_rate_minor'     => 120000,
        ]);

        // The down payment IS lesson Package #0 — a real package carrying the enrolled hours that
        // opens already paid, so its lessons are paid and it never shows up as owed.
        $student = \App\Models\System\Student::where('lead_id', $lead->id)->firstOrFail();
        $this->assertDatabaseHas('sys_student_packages', [
            'student_id'     => $student->id,
            'package_number' => 0,
            'package_hours'  => 8,
            'tariff_at_time' => 120000,
            'status'         => 'paid',
        ]);
        // Nothing pending is created upfront — #1 only appears once #0 is used up.
        $this->assertDatabaseMissing('sys_student_packages', [
            'student_id'     => $student->id,
            'package_number' => 1,
        ]);
    }

    public function test_quick_close_converts_with_only_hours_and_price(): void
    {
        // A lead that was already provisioned a student (as the store endpoint does) with its own
        // teacher/timezone/type. The quick "Closed" flow sends only package_hours + price.
        $teacher = Teacher::factory()->create();
        $lead    = Lead::factory()->waitingForPayment()->create();
        $student = \App\Models\System\Student::factory()->create([
            'timezone'            => 'Asia/Riyadh',
            'student_type'        => 'adult',
            'assigned_teacher_id' => $teacher->id,
            'lead_id'             => $lead->id,
            'status'              => 'trial',
        ]);
        $lead->update(['student_id' => $student->id]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/convert", [
                'package_hours'       => 6,
                'package_price_minor' => 90000,
            ])
            ->assertOk()
            ->assertJsonPath('message', 'Lead converted to student.');

        // Lead is closed; the provisioned student is now active and appears in /users.
        $this->assertDatabaseHas('sys_leads', ['id' => $lead->id, 'status' => 'closed']);
        $student->refresh();
        $this->assertSame('active', $student->status);
        // Enrollment details we did NOT send are kept from the provisioned student.
        $this->assertSame('Asia/Riyadh', $student->timezone, 'provisioned timezone preserved');
        $this->assertSame('adult', $student->student_type);
        $this->assertSame($teacher->id, $student->assigned_teacher_id, 'assigned teacher preserved');
        // The two values we DID send seed the package defaults + the first package (down payment).
        $this->assertSame(6, (int) $student->package_hours_default);
        $this->assertSame(90000, (int) $student->hourly_rate_minor);
        $this->assertDatabaseHas('sys_student_packages', [
            'student_id'     => $student->id,
            'package_number' => 0,
            'package_hours'  => 6,
            'tariff_at_time' => 90000,
            'status'         => 'paid',
        ]);
        $this->assertDatabaseMissing('sys_student_packages', [
            'student_id'     => $student->id,
            'package_number' => 1,
        ]);
    }

    public function test_convert_requires_package_hours_and_price(): void
    {
        $lead = Lead::factory()->waitingForPayment()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/convert", [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['package_hours', 'package_price_minor']);
    }

    public function test_cannot_convert_already_closed_lead(): void
    {
        $lead    = Lead::factory()->closed()->create();
        $course  = $this->makeCourse();
        $teacher = Teacher::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/convert", [
                'course_id'            => $course->id,
                'assigned_teacher_id'  => $teacher->id,
                'timezone'             => 'Africa/Cairo',
                'student_type'         => 'adult',
                'session_duration_min' => 60,
                'package_hours'        => 8,
                'package_price_minor'  => 120000,
                'currency'             => 'EGP',
            ])
            ->assertStatus(422)
            ->assertJsonPath('message', 'Lead is already converted.');
    }

    // ------------------------------------------------------------ FOLLOW-UPS ---

    public function test_admin_can_list_lead_follow_ups(): void
    {
        $lead = Lead::factory()->create();
        LeadFollowUp::factory()->count(2)->create([
            'lead_id'       => $lead->id,
            'actor_user_id' => $this->adminUser()->id,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->getJson("/api/system/leads/{$lead->id}/follow-ups")
            ->assertOk()
            ->assertJsonCount(2, 'data');
    }

    public function test_admin_can_add_follow_up_to_lead(): void
    {
        $lead = Lead::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/follow-ups", [
                'due_at' => now()->addDay()->toDateTimeString(),
                'action' => 'Call back',
                'notes'  => 'Discuss pricing options',
            ])
            ->assertCreated()
            ->assertJsonPath('data.action', 'Call back');

        $this->assertDatabaseHas('sys_lead_follow_ups', [
            'lead_id' => $lead->id,
            'action'  => 'Call back',
        ]);
    }

    public function test_follow_up_due_date_must_be_in_future(): void
    {
        $lead = Lead::factory()->create();

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/leads/{$lead->id}/follow-ups", [
                'due_at' => now()->subDay()->toDateTimeString(),
                'action' => 'Late call',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['due_at']);
    }

    public function test_admin_can_update_follow_up(): void
    {
        $lead     = Lead::factory()->create();
        $followUp = LeadFollowUp::factory()->create([
            'lead_id'       => $lead->id,
            'actor_user_id' => $this->adminUser()->id,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->patchJson("/api/system/lead-follow-ups/{$followUp->id}", [
                'action' => 'Updated action',
            ])
            ->assertOk()
            ->assertJsonPath('data.action', 'Updated action');
    }

    public function test_admin_can_complete_follow_up(): void
    {
        $lead     = Lead::factory()->create();
        $followUp = LeadFollowUp::factory()->create([
            'lead_id'       => $lead->id,
            'actor_user_id' => $this->adminUser()->id,
            'completed_at'  => null,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->postJson("/api/system/lead-follow-ups/{$followUp->id}/complete", [
                'completion_notes' => 'Done',
            ])
            ->assertOk();

        $this->assertNotNull($followUp->fresh()->completed_at);
    }

    public function test_admin_can_delete_follow_up(): void
    {
        $lead     = Lead::factory()->create();
        $followUp = LeadFollowUp::factory()->create([
            'lead_id'       => $lead->id,
            'actor_user_id' => $this->adminUser()->id,
        ]);

        $this->actingAs($this->adminUser(), 'sanctum')
            ->deleteJson("/api/system/lead-follow-ups/{$followUp->id}")
            ->assertOk()
            ->assertJsonPath('message', 'Follow-up deleted.');
    }

    // -------------------------------------------------------- AUTHORIZATION ---

    public function test_teacher_cannot_list_leads(): void
    {
        ['user' => $teacherUser] = $this->teacherUser();

        $this->actingAs($teacherUser, 'sanctum')
            ->getJson('/api/system/leads')
            ->assertForbidden();
    }

    public function test_teacher_cannot_create_lead(): void
    {
        ['user' => $teacherUser] = $this->teacherUser();

        $this->actingAs($teacherUser, 'sanctum')
            ->postJson('/api/system/leads', [
                'name'   => 'Test Lead',
                'source' => 'manual_entry',
            ])
            ->assertForbidden();
    }

    public function test_teacher_cannot_delete_lead(): void
    {
        $lead = Lead::factory()->create();
        ['user' => $teacherUser] = $this->teacherUser();

        $this->actingAs($teacherUser, 'sanctum')
            ->deleteJson("/api/system/leads/{$lead->id}")
            ->assertForbidden();
    }

    public function test_guest_cannot_access_leads(): void
    {
        $this->getJson('/api/system/leads')->assertUnauthorized();
    }
}
