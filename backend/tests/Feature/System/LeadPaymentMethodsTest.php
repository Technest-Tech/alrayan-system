<?php

namespace Tests\Feature\System;

use App\Models\System\Lead;
use App\Support\System\LeadPaymentMethods;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;
use Tests\SystemTestCase;

/**
 * Settings → Payment methods: the list the lead form offers. The academy's real channels
 * ("Sp Fatima FR", "Sp Abdullah suisse") used to be typed into a free-text box on every lead.
 */
class LeadPaymentMethodsTest extends SystemTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Role::firstOrCreate(['name' => 'student', 'guard_name' => 'web']);
        Http::fake();
    }

    private function save(array $methods)
    {
        return $this->putJson('/api/system/settings/payment-methods', ['methods' => $methods]);
    }

    private function newLead(array $extra = [])
    {
        return $this->postJson('/api/system/leads', ['name' => 'Payment Probe', 'source' => 'manual_entry'] + $extra);
    }

    public function test_the_list_starts_with_the_methods_the_form_always_offered(): void
    {
        $this->asAdmin()->getJson('/api/system/settings/payment-methods')
            ->assertOk()
            ->assertJsonPath('data', LeadPaymentMethods::DEFAULTS);
    }

    public function test_an_admin_customises_the_list_and_renaming_keeps_the_id_leads_point_at(): void
    {
        $this->asAdmin();
        $this->save([['id' => 'bank_transfer', 'name' => 'Virement'], ['name' => 'Sp Abdullah suisse'], ['name' => 'Sp Fatima FR']])
            ->assertOk()
            ->assertJsonPath('data', [
                ['id' => 'bank_transfer',      'name' => 'Virement'],
                ['id' => 'sp_abdullah_suisse', 'name' => 'Sp Abdullah suisse'],
                ['id' => 'sp_fatima_fr',       'name' => 'Sp Fatima FR'],
            ]);

        $this->getJson('/api/system/settings/payment-methods')->assertJsonCount(3, 'data');
    }

    public function test_two_methods_never_share_an_id_and_none_is_reserved(): void
    {
        $this->asAdmin();
        $ids = array_column($this->save([['name' => 'Sp Fatima FR'], ['name' => 'Sp Fatima Fr'], ['name' => 'None']])
            ->assertOk()->json('data'), 'id');

        $this->assertSame(['sp_fatima_fr', 'sp_fatima_fr_2', 'custom_none'], $ids);
    }

    public function test_a_lead_takes_a_configured_method_and_refuses_one_that_is_not_on_the_list(): void
    {
        $this->asAdmin();
        $this->save([['name' => 'Sp Abdullah suisse et Belgique francophone']]);
        $id = LeadPaymentMethods::ids()[0];
        $this->assertGreaterThan(20, strlen($id), 'longer than the old column allowed');

        $lead = $this->newLead(['payment_method' => $id])->assertCreated()->json('data.id');
        $this->assertSame($id, Lead::find($lead)->payment_method);

        $this->newLead(['payment_method' => 'card'])->assertUnprocessable()->assertJsonValidationErrors('payment_method');
        $this->newLead(['payment_method' => 'none'])->assertCreated();
    }

    public function test_a_lead_keeps_a_method_removed_from_the_list_when_it_is_saved_again(): void
    {
        $this->asAdmin();
        $id = $this->newLead(['payment_method' => 'cash'])->assertCreated()->json('data.id');
        $this->save([['name' => 'Sp Fatima FR']]);

        $this->patchJson("/api/system/leads/{$id}", ['payment_method' => 'cash', 'notes' => 'called back'])->assertOk();
        $this->patchJson("/api/system/leads/{$id}", ['payment_method' => 'bank_transfer'])
            ->assertUnprocessable()->assertJsonValidationErrors('payment_method');
    }

    public function test_whoever_fills_in_leads_can_read_the_lists_but_only_settings_can_change_them(): void
    {
        $this->actingAs($this->staffUser('supervisor'), 'sanctum');

        $this->getJson('/api/system/settings/payment-methods')->assertOk();
        $this->getJson('/api/system/settings/sections')->assertOk();
        $this->save([['name' => 'Sneaky']])->assertForbidden();
    }
}
