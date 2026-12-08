<?php

namespace App\Support\System;

use Illuminate\Support\Str;

/**
 * The payment methods a lead can be marked with, configured in Settings.
 *
 * The lead form used to offer a fixed Card / Cash / Bank transfer list, so the academy typed its
 * real channels ("Sp Fatima FR", "Sp Abdullah suisse"…) into a free-text box every time, spelled a
 * little differently each time. The list is now theirs to edit; a lead stores the method's id.
 */
class LeadPaymentMethods
{
    public const KEY = 'leads.payment_methods';

    /** Also what leads saved before the list was configurable already store. */
    public const DEFAULTS = [
        ['id' => 'card',          'name' => 'Card'],
        ['id' => 'cash',          'name' => 'Cash'],
        ['id' => 'bank_transfer', 'name' => 'Bank transfer'],
    ];

    /** "No payment method yet" — always available, never part of the configurable list. */
    public const NONE = 'none';

    /** sys_leads.payment_method holds the id. */
    public const MAX_ID_LENGTH = 60;

    /** @return list<array{id: string, name: string}> */
    public static function all(): array
    {
        $raw = Setting::get(self::KEY);
        if ($raw === null) {
            return self::DEFAULTS;
        }

        $decoded = is_array($raw) ? $raw : json_decode((string) $raw, true);

        return is_array($decoded) ? array_values($decoded) : self::DEFAULTS;
    }

    /** @return list<string> */
    public static function ids(): array
    {
        return array_column(self::all(), 'id');
    }

    /**
     * Store an edited list. A row keeps the id it already had — leads point at it, so renaming
     * "Sp Fatima Fr" to "Sp Fatima FR" relabels every lead instead of orphaning them — and a new
     * row gets one made from its name.
     *
     * @param  array<int, array{id?: ?string, name?: ?string}>  $rows
     * @return list<array{id: string, name: string}>
     */
    public static function save(array $rows): array
    {
        $methods = [];
        foreach ($rows as $row) {
            $name = trim((string) ($row['name'] ?? ''));
            if ($name === '') {
                continue;
            }

            $id = trim((string) ($row['id'] ?? ''));
            if ($id === '' || $id === self::NONE || isset($methods[$id])) {
                $id = self::freshId($name, $methods);
            }

            $methods[$id] = ['id' => $id, 'name' => $name];
        }

        $methods = array_values($methods);
        Setting::set(self::KEY, $methods);

        return $methods;
    }

    /** @param array<string, mixed> $taken */
    private static function freshId(string $name, array $taken): string
    {
        $base = Str::limit(Str::slug($name, '_'), self::MAX_ID_LENGTH - 4, '') ?: 'method';
        if ($base === self::NONE) {
            $base = 'method_none';
        }

        $id = $base;
        for ($n = 2; isset($taken[$id]); $n++) {
            $id = "{$base}_{$n}";
        }

        return $id;
    }
}
