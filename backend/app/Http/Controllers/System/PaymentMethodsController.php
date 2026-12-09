<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Support\System\LeadPaymentMethods;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Settings → Payment methods: the choices offered on a lead. */
class PaymentMethodsController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => LeadPaymentMethods::all()]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate(LeadPaymentMethods::rules('methods'));

        return response()->json([
            'data'    => LeadPaymentMethods::save($validated['methods']),
            'message' => 'Payment methods saved.',
        ]);
    }
}
