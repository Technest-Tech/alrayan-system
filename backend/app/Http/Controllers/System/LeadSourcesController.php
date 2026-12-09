<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Support\System\LeadSources;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Settings → Sources: where a lead can come from. */
class LeadSourcesController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => LeadSources::all()]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate(LeadSources::rules('sources'));

        return response()->json([
            'data'    => LeadSources::save($validated['sources']),
            'message' => 'Sources saved.',
        ]);
    }
}
