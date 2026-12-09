<?php

namespace App\Http\Requests\System\Lead;

use App\Support\System\LeadPaymentMethods;
use App\Support\System\LeadSources;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateLeadRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'name'                   => 'sometimes|string|max:100',
            // `closed` is accepted so an already-converted lead can still have its other
            // fields edited (the controller treats a same-status save as a no-op). Moving
            // a lead *into* `closed` still goes through the conversion flow, not here.
            'status'                 => 'sometimes|in:new_lead,interested,waiting_for_trial,waiting_for_payment,closed,not_interested,lost',
            'email'                  => 'sometimes|nullable|email|max:255',
            'phone'                  => 'sometimes|nullable|string|max:32',
            'whatsapp'               => 'sometimes|nullable|string|max:32',
            'age'                    => 'sometimes|nullable|integer|min:1|max:120',
            'gender'                 => 'sometimes|nullable|in:male,female,other',
            'country'                => 'sometimes|nullable|string|size:2',
            'city'                   => 'sometimes|nullable|string|max:100',
            'course_interest_id'     => 'sometimes|nullable|exists:courses,id',
            // One of the sources configured in Settings, or one the code writes itself. A lead keeps
            // the source it was saved with even after it is removed from the list.
            'source'                 => ['sometimes', 'nullable', 'string', Rule::in(LeadSources::allowedIds($this->route('lead')?->source))],
            'source_detail'          => 'sometimes|nullable|string|max:200',
            'platform'               => 'sometimes|nullable|in:website,facebook,instagram,youtube,whatsapp,tiktok,other',
            'platform_url'           => 'sometimes|nullable|url|max:500',
            'priority'               => 'sometimes|nullable|in:low,medium,high',
            'package_type'           => 'sometimes|nullable|integer|min:1',
            'package_hours'          => 'sometimes|nullable|integer|min:1',
            'subscription_price'     => 'sometimes|nullable|numeric|min:0',
            'currency'               => 'sometimes|nullable|string|size:3',
            // One of the methods configured in Settings. A lead keeps the method it was saved
            // with even after that method is removed from the list, so it can still be re-saved.
            'payment_method'         => ['sometimes', 'nullable', 'string', Rule::in(array_filter([
                ...LeadPaymentMethods::ids(), LeadPaymentMethods::NONE, $this->route('lead')?->payment_method,
            ]))],
            'notes'                  => 'sometimes|nullable|string|max:5000',
            'rejection_reason'       => 'sometimes|nullable|in:price,schedule,not_interested,no_response,other',
            'lost_reason'            => 'sometimes|nullable|in:price,schedule,teacher,no_response,personal,quality,other',
            'lost_notes'             => 'sometimes|nullable|string|max:5000',
            'is_family_lead'         => 'sometimes|nullable|boolean',
            'assigned_supervisor_id' => 'sometimes|nullable|exists:users,id',
            'assigned_teacher_id'    => 'sometimes|nullable|exists:sys_teachers,id',
            'payload'                => 'sometimes|nullable|array',
        ];
    }
}
