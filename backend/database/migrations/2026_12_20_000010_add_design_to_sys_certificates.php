<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Null on certificates issued before designs were stored: the panel draws
        // those with the standard template from their title, description and names.
        Schema::table('sys_certificates', function (Blueprint $t) {
            $t->string('template', 32)->nullable()->after('type');
            $t->json('design')->nullable()->after('description');
        });

        // One row per template the academy has customised; no row means the
        // template still looks the way it was shipped.
        Schema::create('sys_certificate_templates', function (Blueprint $t) {
            $t->id();
            $t->string('key', 32)->unique();
            $t->json('design');
            $t->foreignId('updated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sys_certificate_templates');

        Schema::table('sys_certificates', function (Blueprint $t) {
            $t->dropColumn(['template', 'design']);
        });
    }
};
