<?php

namespace App\Support\System;

use Illuminate\Support\Str;

/**
 * A list of lead choices the academy edits in Settings — payment methods, sources. A lead stores
 * the choice's id; the name is only what people see.
 *
 * Renaming keeps the id, so every lead already using a choice shows the new name instead of being
 * orphaned. A new row gets an id made from its name. Until the list is first saved, the defaults
 * apply — and they are what leads saved before the list was configurable already store.
 */
abstract class ConfigurableLeadOptions
{
    /** sys_settings key the list is stored under. */
    public const KEY = '';

    /** @var list<array{id: string, name: string}> */
    public const DEFAULTS = [];

    /** Ids no row may take, because they mean something else on a lead. */
    public const RESERVED = [];

    /** The lead column holding the id is this wide. */
    public const MAX_ID_LENGTH = 60;

    /** @return list<array{id: string, name: string}> */
    public static function all(): array
    {
        $raw = Setting::get(static::KEY);
        if ($raw === null) {
            return static::DEFAULTS;
        }

        $decoded = is_array($raw) ? $raw : json_decode((string) $raw, true);

        return is_array($decoded) ? array_values($decoded) : static::DEFAULTS;
    }

    /** @return list<string> */
    public static function ids(): array
    {
        return array_column(static::all(), 'id');
    }

    /**
     * @param  array<int, array{id?: ?string, name?: ?string}>  $rows
     * @return list<array{id: string, name: string}>
     */
    public static function save(array $rows): array
    {
        $options = [];
        foreach ($rows as $row) {
            $name = trim((string) ($row['name'] ?? ''));
            if ($name === '') {
                continue;
            }

            $id = trim((string) ($row['id'] ?? ''));
            if ($id === '' || in_array($id, static::RESERVED, true) || isset($options[$id])) {
                $id = static::freshId($name, $options);
            }

            $options[$id] = ['id' => $id, 'name' => $name];
        }

        $options = array_values($options);
        Setting::set(static::KEY, $options);

        return $options;
    }

    /** Validation rules for a settings request saving this list under $field. */
    public static function rules(string $field): array
    {
        return [
            $field             => ['present', 'array', 'max:100'],
            "{$field}.*.id"    => ['nullable', 'string', 'max:'.static::MAX_ID_LENGTH, 'regex:/^[a-z0-9_-]+$/'],
            "{$field}.*.name"  => ['required', 'string', 'max:80'],
        ];
    }

    /** @param array<string, mixed> $taken */
    private static function freshId(string $name, array $taken): string
    {
        $base = Str::limit(Str::slug($name, '_'), static::MAX_ID_LENGTH - 4, '') ?: 'option';
        if (in_array($base, static::RESERVED, true)) {
            $base = "custom_{$base}";
        }

        $id = $base;
        for ($n = 2; isset($taken[$id]) || in_array($id, static::RESERVED, true); $n++) {
            $id = "{$base}_{$n}";
        }

        return $id;
    }
}
