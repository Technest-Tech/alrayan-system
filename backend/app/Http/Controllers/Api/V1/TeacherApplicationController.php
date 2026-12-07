<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\TeacherApplication;
use App\Services\BookingReferenceGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The public "Join us as a teacher" form. Applications land in the admin
 * console (Site → Teacher applications) with status `new`; the academy is also
 * emailed by the website through Web3Forms once this response confirms the save.
 */
class TeacherApplicationController extends Controller
{
    public function store(Request $request, BookingReferenceGenerator $refs): JsonResponse
    {
        $validated = $request->validate([
            'name'             => ['required', 'string', 'min:2', 'max:100'],
            'email'            => ['required', 'email', 'max:255'],
            'phone'            => ['required', 'string', 'max:40'],
            'country'          => ['nullable', 'string', 'max:100'],
            'gender'           => ['required', Rule::in(['female', 'male'])],
            'subjects'         => ['required', 'array', 'min:1'],
            'subjects.*'       => ['string', Rule::in(TeacherApplication::SUBJECTS)],
            'languages'        => ['required', 'array', 'min:1'],
            'languages.*'      => ['string', Rule::in(TeacherApplication::LANGUAGES)],
            'years_experience' => ['nullable', 'integer', 'min:0', 'max:60'],
            'has_ijazah'       => ['required', 'boolean'],
            'teaches_children' => ['nullable', 'boolean'],
            'qualifications'   => ['nullable', 'string', 'max:2000'],
            'message'          => ['required', 'string', 'min:20', 'max:3000'],
            'cv_url'           => ['nullable', 'url', 'max:500'],
            'locale'           => ['nullable', Rule::in(['en', 'fr'])],
        ]);

        $application = TeacherApplication::create([
            ...$validated,
            // Each choice once, in a stable order, whatever the client sent.
            'subjects'  => array_values(array_unique($validated['subjects'])),
            'languages' => array_values(array_unique($validated['languages'])),
            'reference' => $refs->forTeacherApplication(),
            'status'    => 'new',
        ]);

        return response()->json([
            'reference' => $application->reference,
            'message'   => 'Your application has been received.',
        ], 201);
    }
}
