<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Someone who applied to teach at the academy through the public site. */
class TeacherApplication extends Model
{
    public const STATUSES = ['new', 'reviewing', 'interview', 'accepted', 'rejected'];

    public const SUBJECTS = ['quran', 'tajweed', 'hifz', 'arabic', 'islamic_studies'];

    public const LANGUAGES = ['arabic', 'french', 'english', 'other'];

    protected $fillable = [
        'reference', 'name', 'email', 'phone', 'country', 'gender',
        'subjects', 'languages', 'years_experience', 'has_ijazah', 'teaches_children',
        'qualifications', 'message', 'cv_url', 'locale',
        'status', 'admin_notes',
    ];

    protected $casts = [
        'subjects'         => 'array',
        'languages'        => 'array',
        'years_experience' => 'integer',
        'has_ijazah'       => 'boolean',
        'teaches_children' => 'boolean',
    ];

    protected $attributes = [
        'status' => 'new',
    ];
}
