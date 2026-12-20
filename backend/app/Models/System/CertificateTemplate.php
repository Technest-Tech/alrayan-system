<?php

namespace App\Models\System;

use Illuminate\Database\Eloquent\Model;

/** The academy's own look and wording for one of the certificate templates. */
class CertificateTemplate extends Model
{
    /** Drawn by the panel, one component each in components/system/certificates/templates. */
    public const KEYS = ['mihrab', 'illumination', 'dome'];

    protected $table = 'sys_certificate_templates';
    protected $guarded = [];
    protected $casts = ['design' => 'array'];
}
