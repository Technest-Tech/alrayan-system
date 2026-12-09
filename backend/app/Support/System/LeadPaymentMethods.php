<?php

namespace App\Support\System;

/**
 * The payment methods a lead can be marked with (Settings → Payment methods).
 *
 * The lead form used to offer a fixed Card / Cash / Bank transfer list, so the academy typed its
 * real channels ("Sp Fatima FR", "Sp Abdullah suisse"…) into a free-text box every time, spelled a
 * little differently each time.
 */
class LeadPaymentMethods extends ConfigurableLeadOptions
{
    public const KEY = 'leads.payment_methods';

    public const DEFAULTS = [
        ['id' => 'card',          'name' => 'Card'],
        ['id' => 'cash',          'name' => 'Cash'],
        ['id' => 'bank_transfer', 'name' => 'Bank transfer'],
    ];

    /** "No payment method yet" — always available, never part of the configurable list. */
    public const NONE = 'none';

    public const RESERVED = [self::NONE];
}
