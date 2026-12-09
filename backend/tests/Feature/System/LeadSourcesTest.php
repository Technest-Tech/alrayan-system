<?php

namespace Tests\Feature\System;

use App\Models\System\Lead;
use App\Support\System\LeadSources;
use Illuminate\Support\Facades\Http;
use Spatie\Permission\Models\Role;
use Tests\SystemTestCase;

/**
 * Settings → Sources: where a lead can come from. The fixed list of seven sent the academy's real
 * channels ("Leboncoin", "Sp Ezzat") into a free-text box under "Manual entry".
 */
class LeadSourcesTest extends SystemTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Role::firstOrCreate(['name' => 'student', 'guard_name' => 'web']);
        Http::fake();
    }

    private function save(array $sources)
    {
        return $this->putJson('/api/system/settings/lead-sources', ['sources' => $sources]);
    }

    private function newLead(array $extra = [])
    {
        return $this->postJson('/api/system/leads', ['name' => 'Source Probe'] + $extra);
    }

    public function test_the_list_starts_with_the_seven_sources_the_form_always_offered(): void
    {
        $this->asAdmin()->getJson('/api/system/settings/lead-sources')
            ->assertOk()
            ->assertJsonPath('data', LeadSources::DEFAULTS);
    }

    public function test_an_admin_adds_a_source_and_a_lead_is_saved_with_it(): void
    {
        $this->asAdmin();
        $this->save([...LeadSources::DEFAULTS, ['name' => 'Leboncoin'], ['name' => 'TikTok Ads']])
            ->assertOk()
            ->assertJsonPath('data.7', ['id' => 'leboncoin', 'name' => 'Leboncoin'])
            ->assertJsonPath('data.8', ['id' => 'tiktok_ads', 'name' => 'TikTok Ads']);

        $id = $this->newLead(['source' => 'leboncoin'])->assertCreated()->json('data.id');
        $this->assertSame('leboncoin', Lead::find($id)->source);

        $this->getJson('/api/system/leads?filter[source]=leboncoin')
            ->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_a_source_that_is_not_on_the_list_is_refused(): void
    {
        $this->asAdmin();
        $this->newLead(['source' => 'carrier_pigeon'])
            ->assertUnprocessable()->assertJsonValidationErrors('source');
    }

    public function test_renaming_a_source_keeps_the_id_its_leads_point_at(): void
    {
        $this->asAdmin();
        $id = $this->newLead(['source' => 'google_ads'])->assertCreated()->json('data.id');

        $this->save([['id' => 'google_ads', 'name' => 'Google']])
            ->assertOk()->assertJsonPath('data', [['id' => 'google_ads', 'name' => 'Google']]);

        $this->assertSame('google_ads', Lead::find($id)->source);
    }

    public function test_a_lead_keeps_a_removed_source_but_cannot_be_moved_to_one(): void
    {
        $this->asAdmin();
        $id = $this->newLead(['source' => 'instagram_ads'])->assertCreated()->json('data.id');
        $other = $this->newLead(['source' => 'google_ads'])->assertCreated()->json('data.id');
        $this->save([['name' => 'Leboncoin']]);

        $this->patchJson("/api/system/leads/{$id}", ['source' => 'instagram_ads', 'notes' => 'called back'])->assertOk();
        $this->patchJson("/api/system/leads/{$other}", ['source' => 'instagram_ads'])
            ->assertUnprocessable()->assertJsonValidationErrors('source');
    }

    public function test_the_sources_the_system_writes_itself_stay_valid_after_they_are_removed(): void
    {
        $this->asAdmin();
        $this->save([['name' => 'Leboncoin']]);

        $this->newLead()->assertCreated()->assertJsonPath('data.source', 'manual_entry');
        $this->newLead(['source' => 'manual_entry'])->assertCreated();
        $this->newLead(['source' => 'website_form'])->assertCreated();
    }

    public function test_a_source_id_is_as_long_as_the_column_allows(): void
    {
        $this->asAdmin();
        $name = 'Recommandation de la mosquée de Lyon et des familles du quartier';
        $id = $this->save([['name' => $name]])->assertOk()->json('data.0.id');

        $this->assertLessThanOrEqual(LeadSources::MAX_ID_LENGTH, strlen($id));
        $lead = $this->newLead(['source' => $id])->assertCreated()->json('data.id');
        $this->assertSame($id, Lead::find($lead)->source);
    }

    public function test_whoever_fills_in_leads_can_read_the_sources_but_only_settings_can_change_them(): void
    {
        $this->actingAs($this->staffUser('supervisor'), 'sanctum');

        $this->getJson('/api/system/settings/lead-sources')->assertOk();
        $this->save([['name' => 'Sneaky']])->assertForbidden();
    }
}
