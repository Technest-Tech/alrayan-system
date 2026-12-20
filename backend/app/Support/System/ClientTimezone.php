<?php

namespace App\Support\System;

/**
 * Lessons are stored in UTC, but the dates and times staff type into the calendar are read off the
 * clock in front of them. The panel sends that clock's timezone with them.
 */
class ClientTimezone
{
    /** Browsers still report legacy names (Asia/Calcutta, Europe/Kiev) that the plain rule rejects. */
    public const RULE = 'timezone:all_with_bc';

    /** The given timezone, or the academy's own when the client sent none. */
    public static function orAcademy(?string $timezone): string
    {
        return $timezone
            ?: (Setting::get('academy.default_timezone') ?: config('system.default_timezone'));
    }
}
