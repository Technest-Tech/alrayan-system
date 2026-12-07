<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Applications sent from the public site's "Join us as a teacher" form. They
 * are reviewed in the admin console under Site → Teacher applications; nothing
 * here creates a user or a teacher profile on its own.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('teacher_applications', function (Blueprint $table) {
            $table->id();
            $table->string('reference', 20)->unique();

            $table->string('name', 100);
            $table->string('email');
            $table->string('phone', 40);
            $table->string('country', 100)->nullable();
            $table->string('gender', 10)->nullable();          // female | male

            $table->json('subjects');                           // quran, tajweed, hifz, arabic, islamic_studies
            $table->json('languages');                          // arabic, french, english, other
            $table->unsignedTinyInteger('years_experience')->nullable();
            $table->boolean('has_ijazah')->nullable();
            $table->boolean('teaches_children')->nullable();
            $table->text('qualifications')->nullable();
            $table->text('message');
            $table->string('cv_url', 500)->nullable();
            $table->string('locale', 5)->nullable();

            // new → reviewing → interview → accepted | rejected
            $table->string('status', 20)->default('new')->index();
            $table->text('admin_notes')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teacher_applications');
    }
};
