<?php

namespace App\Http\Requests\System\Certificate;

use App\Support\System\Certificates\CertificateDesignRules;
use Illuminate\Foundation\Http\FormRequest;

class SaveCertificateTemplateRequest extends FormRequest
{
    public function authorize(): bool { return true; }

    public function rules(): array
    {
        return CertificateDesignRules::rules(required: true);
    }
}
