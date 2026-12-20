<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Requests\System\Certificate\StoreCertificateRequest;
use App\Http\Requests\System\Certificate\UpdateCertificateRequest;
use App\Http\Resources\System\CertificateResource;
use App\Models\System\Certificate;
use App\Services\System\AuditLog;
use App\Services\System\CertificateNumberer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class CertificateController extends Controller
{
    public function __construct(
        private readonly CertificateNumberer $numberer,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = Certificate::with('student', 'course', 'teacher.user', 'issuedBy')
            ->when($request->input('filter.type'), fn($q, $v) => $q->where('type', $v))
            ->when($request->input('filter.student_id'), fn($q, $v) => $q->where('student_id', $v))
            ->when($request->input('filter.q'), fn($q, $v) => $q->where(fn($s) =>
                $s->where('title', 'like', "%{$v}%")
                    ->orWhere('certificate_number', 'like', "%{$v}%")
                    ->orWhereHas('student', fn($student) => $student->where('name', 'like', "%{$v}%"))
            ))
            ->orderByDesc('issued_on')
            ->orderByDesc('id');

        $paginated = $query->paginate($request->integer('per_page', 25));
        return response()->json(CertificateResource::collection($paginated)->response()->getData(true));
    }

    public function show(int $id): CertificateResource
    {
        return $this->detail(Certificate::findOrFail($id));
    }

    public function store(StoreCertificateRequest $request): JsonResponse
    {
        $number = $this->numberer->next(now()->year);

        $certificate = Certificate::create(array_merge(
            $request->validated(),
            [
                'certificate_number' => $number,
                'issued_by_user_id'  => $request->user()->id,
            ]
        ));

        AuditLog::record('certificates.issued', $request->user(), [
            'certificate_id'     => $certificate->id,
            'certificate_number' => $number,
            'student_id'         => $certificate->student_id,
        ]);

        return response()->json(['data' => $this->detail($certificate)], 201);
    }

    public function update(UpdateCertificateRequest $request, int $id): CertificateResource
    {
        $certificate = Certificate::findOrFail($id);

        if ($certificate->isRevoked()) {
            throw ValidationException::withMessages(['certificate' => 'A revoked certificate can no longer be edited.']);
        }

        $certificate->update($request->validated());

        AuditLog::record('certificates.updated', $request->user(), [
            'certificate_id'     => $certificate->id,
            'certificate_number' => $certificate->certificate_number,
        ]);

        return $this->detail($certificate);
    }

    public function revoke(Request $request, int $id): JsonResponse
    {
        $certificate = Certificate::findOrFail($id);
        $certificate->update(['revoked_at' => now()]);

        AuditLog::record('certificates.revoked', $request->user(), [
            'certificate_id'     => $certificate->id,
            'certificate_number' => $certificate->certificate_number,
        ]);

        return response()->json(['data' => $this->detail($certificate)]);
    }

    public function forStudent(int $studentId): JsonResponse
    {
        $certs = Certificate::with('course', 'teacher.user', 'issuedBy')
            ->where('student_id', $studentId)
            ->orderByDesc('issued_on')
            ->get();

        return response()->json(['data' => CertificateResource::collection($certs)]);
    }

    private function detail(Certificate $certificate): CertificateResource
    {
        return (new CertificateResource($certificate->load('student', 'course', 'teacher.user', 'issuedBy')))->withDesign();
    }
}
