<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The teachers who share a student with the student's main teacher.
 *
 * sys_students.assigned_teacher_id stays the main teacher. A row here lets one more teacher see
 * the student and log lessons for them. Packages belong to the student, so every teacher's
 * lessons count against the same package.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sys_student_teachers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('student_id')->constrained('sys_students')->cascadeOnDelete();
            $t->foreignId('teacher_id')->constrained('sys_teachers')->cascadeOnDelete();
            $t->timestamps();

            $t->unique(['student_id', 'teacher_id']);
            $t->index('teacher_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sys_student_teachers');
    }
};
