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
        $validated = $request->validate([
            'methods'        => ['present', 'array', 'max:100'],
            'methods.*.id'   => ['nullable', 'string', 'max:'.LeadPaymentMethods::MAX_ID_LENGTH, 'regex:/^[a-z0-9_-]+$/'],
            'methods.*.name' => ['required', 'string', 'max:80'],
        ]);

        $methods = LeadPaymentMethods::save($validated['methods']);

        return response()->json(['data' => $methods, 'message' => 'Payment methods saved.']);
    }
}
