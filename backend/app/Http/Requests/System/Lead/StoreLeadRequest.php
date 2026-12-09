<?php

namespace App\Http\Requests\System\Lead;

use App\Support\System\LeadPaymentMethods;
use App\Support\System\LeadSources;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLeadRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'                   => 'required|string|max:100',
            'status'                 => 'nullable|in:new_lead,interested,waiting_for_trial,waiting_for_payment,not_interested,lost',
            'email'                  => 'nullable|email|max:255',
            'phone'                  => 'nullable|string|max:32',
            'whatsapp'               => 'nullable|string|max:32',
            'age'                    => 'nullable|integer|min:1|max:120',
            'gender'                 => 'nullable|in:male,female,other',
            'country'                => 'nullable|string|size:2',
            'city'                   => 'nullable|string|max:100',
            'course_interest_id'     => 'nullable|exists:courses,id',
            // One of the sources configured in Settings (Settings → Sources).
            'source'                 => ['nullable', 'string', Rule::in(LeadSources::allowedIds())],
            'source_detail'          => 'nullable|string|max:200',
            'platform'               => 'nullable|in:website,facebook,instagram,youtube,whatsapp,tiktok,other',
            'platform_url'           => 'nullable|url|max:500',
            'priority'               => 'nullable|in:low,medium,high',
            'package_type'           => 'nullable|integer|min:1',
            'package_hours'          => 'nullable|integer|min:1',
            'subscription_price'     => 'nullable|numeric|min:0',
            'currency'               => 'nullable|string|size:3',
            // One of the methods configured in Settings (Settings → Payment methods).
            'payment_method'         => ['nullable', 'string', Rule::in([...LeadPaymentMethods::ids(), LeadPaymentMethods::NONE])],
            'notes'                  => 'nullable|string|max:5000',
            'rejection_reason'       => 'nullable|in:price,schedule,not_interested,no_response,other',
            'is_family_lead'         => 'nullable|boolean',
            'assigned_supervisor_id' => 'nullable|exists:users,id',
            'assigned_teacher_id'    => 'nullable|exists:sys_teachers,id',
            'payload'                => 'nullable|array',
            // Walk-in: create the lead and close it in the same request (and transaction), so a
            // failed conversion leaves nothing behind for a retry to provision a second time.
            // Mirrors the quick-close subset of ConvertLeadRequest.
            'convert'                     => 'nullable|array',
            'convert.package_hours'       => 'required_with:convert|integer|min:1',
            'convert.package_price_minor' => 'required_with:convert|integer|min:0',
            'convert.course_id'           => 'nullable|exists:courses,id',
            'convert.currency'            => 'nullable|string|size:3',
        ];
    }
}
