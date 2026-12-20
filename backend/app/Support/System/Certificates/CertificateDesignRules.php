<?php

namespace App\Support\System\Certificates;

use Illuminate\Validation\Rule;

/**
 * What a certificate design may hold. The same shape is stored with an issued
 * certificate and with a customised template, and mirrors CertificateDesign in
 * the panel (lib/system/certificates/design.ts).
 */
class CertificateDesignRules
{
    private const COLOR = 'regex:/^#[0-9A-Fa-f]{6}$/';

    /** Signatures and logos live inside the design, so no signature has a public URL. */
    private const IMAGE = ['nullable', 'string', 'max:400000', 'regex:#^data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]++={0,2}$#D'];

    /** @return array<string, array<int, mixed>> */
    public static function rules(bool $required = false): array
    {
        return [
            'design'          => [$required ? 'required' : 'nullable', 'array'],
            'design.language' => ['required_with:design', 'in:en,fr'],

            'design.theme'                => ['required_with:design', 'array'],
            'design.theme.colors'         => ['required_with:design', 'array'],
            'design.theme.colors.paper'   => ['required_with:design', 'string', self::COLOR],
            'design.theme.colors.ink'     => ['required_with:design', 'string', self::COLOR],
            'design.theme.colors.primary' => ['required_with:design', 'string', self::COLOR],
            'design.theme.colors.accent'  => ['required_with:design', 'string', self::COLOR],
            'design.theme.font'           => ['required_with:design', Rule::in(['flared', 'script', 'editorial', 'modern'])],
            'design.theme.motif'          => ['required_with:design', Rule::in(['star', 'rosette', 'lattice'])],
            'design.theme.ornament'       => ['required_with:design', Rule::in(['soft', 'medium', 'strong'])],
            'design.theme.logo'           => self::IMAGE,

            'design.theme.show'             => ['required_with:design', 'array'],
            'design.theme.show.logo'        => ['boolean'],
            'design.theme.show.basmala'     => ['boolean'],
            'design.theme.show.arabicTitle' => ['boolean'],
            'design.theme.show.seal'        => ['boolean'],
            'design.theme.show.hijriDate'   => ['boolean'],
            'design.theme.show.number'      => ['boolean'],

            'design.content'                   => ['required_with:design', 'array'],
            'design.content.heading'           => ['nullable', 'string', 'max:120'],
            'design.content.arabicTitle'       => ['nullable', 'string', 'max:120'],
            'design.content.intro'             => ['nullable', 'string', 'max:160'],
            'design.content.studentName'       => ['nullable', 'string', 'max:160'],
            'design.content.lead'              => ['nullable', 'string', 'max:200'],
            'design.content.achievement'       => ['nullable', 'string', 'max:255'],
            'design.content.note'              => ['nullable', 'string', 'max:600'],
            'design.content.directorName'      => ['nullable', 'string', 'max:120'],
            'design.content.directorRole'      => ['nullable', 'string', 'max:120'],
            'design.content.directorSignature' => self::IMAGE,
            'design.content.teacherName'       => ['nullable', 'string', 'max:120'],
            'design.content.teacherRole'       => ['nullable', 'string', 'max:120'],
            'design.content.teacherSignature'  => self::IMAGE,
            'design.content.footer'            => ['nullable', 'string', 'max:120'],
        ];
    }
}
