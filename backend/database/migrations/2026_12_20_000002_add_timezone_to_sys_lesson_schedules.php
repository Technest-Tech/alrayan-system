<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    /**
     * A slot's start_time is a wall-clock time, so the schedule has to say whose clock. Schedules
     * made before this column had their lessons generated as if it were UTC; they are marked that way
     * so the stored times keep describing the lessons they produced.
     */
    public function up(): void
    {
        Schema::table('sys_lesson_schedules', function (Blueprint $t) {
            $t->string('timezone', 64)->nullable()->after('start_date');
        });

        DB::table('sys_lesson_schedules')->update(['timezone' => 'UTC']);
    }

    public function down(): void
    {
        Schema::table('sys_lesson_schedules', function (Blueprint $t) {
            $t->dropColumn('timezone');
        });
    }
};
