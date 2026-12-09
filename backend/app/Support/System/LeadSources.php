<?php

namespace App\Support\System;

/**
 * Where a lead came from (Settings → Sources).
 *
 * The lead form used to offer a fixed list of seven, so the academy's real channels went into a
 * free-text box under "Manual entry" — "Leboncoin", "Le Boncoin", "le boncoin", "Le Boncon" — and
 * could not be filtered or counted together.
 */
class LeadSources extends ConfigurableLeadOptions
{
    public const KEY = 'leads.sources';

    /** The original fixed list: what every lead saved before the list was configurable stores. */
    public const DEFAULTS = [
        ['id' => 'google_ads',       'name' => 'Google Ads'],
        ['id' => 'facebook_ads',     'name' => 'Facebook Ads'],
        ['id' => 'instagram_ads',    'name' => 'Instagram'],
        ['id' => 'whatsapp_direct',  'name' => 'WhatsApp'],
        ['id' => 'student_referral', 'name' => 'Student referral'],
        ['id' => 'website_form',     'name' => 'Website form'],
        ['id' => 'manual_entry',     'name' => 'Manual entry'],
    ];

    /** The public site's contact form and free-trial bookings create leads with this source. */
    public const WEBSITE_FORM = 'website_form';

    /** A lead added by hand with no source picked, or with one typed into "Other". */
    public const MANUAL_ENTRY = 'manual_entry';

    /**
     * Sources the code itself writes, so they stay valid on a lead even when the academy removes
     * them from the list.
     */
    public const SYSTEM = [self::WEBSITE_FORM, self::MANUAL_ENTRY];

    /** @return list<string> every id a lead may be saved with */
    public static function allowedIds(?string $current = null): array
    {
        return array_values(array_unique(array_filter([...static::ids(), ...self::SYSTEM, $current])));
    }
}
