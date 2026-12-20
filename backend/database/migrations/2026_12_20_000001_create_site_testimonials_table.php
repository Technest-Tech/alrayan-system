<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * What students say about the academy, shown on the public /testimonials page:
 * their video recordings (hosted on YouTube) and screenshots of their messages.
 * Managed in Site → Student testimonials.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_testimonials', function (Blueprint $table) {
            $table->id();
            $table->string('type', 20);                        // video | screenshot

            // Videos: only YouTube's id is kept, never the pasted link.
            $table->string('youtube_id', 20)->nullable();
            $table->boolean('portrait')->default(false);       // filmed upright on a phone

            // Screenshots: the size is stored so the page can reserve the space.
            $table->string('image_url', 500)->nullable();
            $table->unsignedInteger('image_width')->nullable();
            $table->unsignedInteger('image_height')->nullable();

            $table->string('name', 120)->nullable();
            $table->string('caption', 300)->nullable();
            $table->string('caption_fr', 300)->nullable();

            $table->boolean('published')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->index(['published', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('site_testimonials');
    }
};
