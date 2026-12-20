<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Requests\System\Certificate\SaveCertificateTemplateRequest;
use App\Models\System\CertificateTemplate;
use App\Services\System\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CertificateTemplateController extends Controller
{
    /** The customised templates by key; one that is missing keeps its original look. */
    public function index(): JsonResponse
    {
        $designs = CertificateTemplate::whereIn('key', CertificateTemplate::KEYS)->pluck('design', 'key');

        // An empty collection would be encoded as a list rather than an object.
        return response()->json(['data' => (object) $designs->all()]);
    }

    public function update(SaveCertificateTemplateRequest $request, string $template): JsonResponse
    {
        $this->assertKnown($template);

        $row = CertificateTemplate::updateOrCreate(
            ['key' => $template],
            ['design' => $request->validated('design'), 'updated_by_user_id' => $request->user()->id],
        );

        AuditLog::record('certificates.template_saved', $row, ['template' => $template]);

        return response()->json(['data' => $row->design]);
    }

    /** Back to the original look and wording. Certificates already issued keep theirs. */
    public function destroy(string $template): JsonResponse
    {
        $this->assertKnown($template);

        CertificateTemplate::where('key', $template)->delete();

        AuditLog::record('certificates.template_reset', null, ['template' => $template]);

        return response()->json(null, 204);
    }

    private function assertKnown(string $template): void
    {
        abort_unless(in_array($template, CertificateTemplate::KEYS, true), 404);
    }
}
