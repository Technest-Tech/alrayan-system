<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Models\TeacherApplication;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * The queue of applications sent from the public site's "Join us as a teacher"
 * form: read them, move them through the hiring steps, keep notes, delete spam.
 */
class TeacherApplicationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status'   => ['sometimes', 'nullable', Rule::in(TeacherApplication::STATUSES)],
            'gender'   => ['sometimes', 'nullable', Rule::in(['female', 'male'])],
            'subject'  => ['sometimes', 'nullable', Rule::in(TeacherApplication::SUBJECTS)],
            'search'   => ['sometimes', 'nullable', 'string', 'max:120'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);

        $applications = TeacherApplication::query()
            ->when($filters['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($filters['gender'] ?? null, fn ($q, $gender) => $q->where('gender', $gender))
            ->when($filters['subject'] ?? null, fn ($q, $subject) => $q->whereJsonContains('subjects', $subject))
            ->when($filters['search'] ?? null, function ($q, $term) {
                $like = '%' . $term . '%';
                $q->where(fn ($inner) => $inner
                    ->where('name', 'like', $like)
                    ->orWhere('email', 'like', $like)
                    ->orWhere('phone', 'like', $like)
                    ->orWhere('reference', 'like', $like)
                    ->orWhere('country', 'like', $like));
            })
            // Unread first: the queue should open on the work, not the archive.
            ->orderByRaw("case when status = 'new' then 0 else 1 end")
            ->latest('id')
            ->paginate($filters['per_page'] ?? 25);

        return response()->json($applications);
    }

    /** Counts per status for the header cards, unaffected by the current filters. */
    public function stats(): JsonResponse
    {
        $byStatus = TeacherApplication::query()
            ->selectRaw('status, count(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $counts = collect(TeacherApplication::STATUSES)
            ->mapWithKeys(fn ($s) => [$s => (int) ($byStatus[$s] ?? 0)]);

        return response()->json([
            'data' => [
                'total'     => $counts->sum(),
                'by_status' => $counts->all(),
            ],
        ]);
    }

    public function update(Request $request, TeacherApplication $application): JsonResponse
    {
        $data = $request->validate([
            'status'      => ['sometimes', Rule::in(TeacherApplication::STATUSES)],
            'admin_notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
        ]);

        $application->update($data);

        return response()->json(['data' => $application->fresh()]);
    }

    public function destroy(TeacherApplication $application): Response
    {
        $application->delete();

        return response()->noContent();
    }
}
