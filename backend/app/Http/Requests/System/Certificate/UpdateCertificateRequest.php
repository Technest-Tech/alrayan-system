<?php

namespace App\Http\Requests\System\Certificate;

use App\Models\System\CertificateTemplate;
use App\Support\System\Certificates\CertificateDesignRules;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCertificateRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return [
            'type'        => ['sometimes', 'in:course_completion,hifz_milestone,ijazah,other'],
            'title'       => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'issued_on'   => ['sometimes', 'date'],
            'course_id'   => ['sometimes', 'nullable', 'integer', 'exists:courses,id'],
            'teacher_id'  => ['sometimes', 'nullable', 'integer', 'exists:sys_teachers,id'],
            'template'    => ['sometimes', 'required_with:design', Rule::in(CertificateTemplate::KEYS)],
            ...CertificateDesignRules::rules(),
        ];
    }
}
