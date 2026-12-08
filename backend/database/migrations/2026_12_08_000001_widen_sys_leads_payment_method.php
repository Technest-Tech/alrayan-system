<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Payment methods are now configured in Settings and a lead stores the method's id, which is made
 * from its name ("sp_abdullah_suisse") — longer than the 20 characters the fixed card/cash list
 * needed.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sys_leads', function (Blueprint $t) {
            $t->string('payment_method', 60)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('sys_leads', function (Blueprint $t) {
            $t->string('payment_method', 20)->nullable()->change();
        });
    }
};
