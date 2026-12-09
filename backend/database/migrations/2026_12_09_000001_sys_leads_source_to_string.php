<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Lead sources are configured in Settings now, so the column can no longer be a fixed ENUM — it
 * holds the id of whichever source was chosen ("tiktok_ads", "leboncoin"…). Every existing value is
 * one of the old enum's, and those stay valid ids.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sys_leads', function (Blueprint $t) {
            $t->string('source', 60)->default('manual_entry')->change();
        });
    }

    public function down(): void
    {
        // Leads saved with a source the old enum doesn't know go back to manual entry first, or the
        // ENUM conversion would fail on them.
        DB::table('sys_leads')
            ->whereNotIn('source', ['google_ads', 'facebook_ads', 'instagram_ads', 'whatsapp_direct', 'student_referral', 'website_form', 'manual_entry'])
            ->update(['source' => 'manual_entry']);

        Schema::table('sys_leads', function (Blueprint $t) {
            $t->enum('source', ['google_ads', 'facebook_ads', 'instagram_ads', 'whatsapp_direct', 'student_referral', 'website_form', 'manual_entry'])
                ->default('manual_entry')->change();
        });
    }
};
