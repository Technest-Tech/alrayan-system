<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

/** A student's video or message screenshot on the public /testimonials page. */
class SiteTestimonial extends Model
{
    public const VIDEO = 'video';

    public const SCREENSHOT = 'screenshot';

    /** Where screenshots are uploaded, on the public disk. */
    public const IMAGE_FOLDER = 'system/testimonials';

    protected $fillable = [
        'type', 'youtube_id', 'portrait',
        'image_url', 'image_width', 'image_height',
        'name', 'caption', 'caption_fr',
        'published', 'sort_order',
    ];

    protected $casts = [
        'portrait'     => 'boolean',
        'image_width'  => 'integer',
        'image_height' => 'integer',
        'published'    => 'boolean',
        'sort_order'   => 'integer',
    ];

    /**
     * A screenshot shows a private conversation, and its file stays reachable by
     * URL after the row is gone. Removing it from the site has to remove the file.
     */
    protected static function booted(): void
    {
        static::deleted(function (self $testimonial) {
            if ($testimonial->image_url) {
                Storage::disk('public')->delete(
                    self::IMAGE_FOLDER . '/' . basename($testimonial->image_url)
                );
            }
        });
    }
}
