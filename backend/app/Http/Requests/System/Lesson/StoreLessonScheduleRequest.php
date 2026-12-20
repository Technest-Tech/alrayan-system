<?php

namespace App\Http\Requests\System\Lesson;

use App\Models\System\Lesson;
use App\Support\System\ClientTimezone;
use Illuminate\Foundation\Http\FormRequest;

class StoreLessonScheduleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'teacher_id'             => ['required', 'integer', 'exists:sys_teachers,id'],
            'student_id'             => ['required', 'integer', 'exists:sys_students,id'],
            'subject_id'             => ['nullable', 'integer', 'exists:sys_lesson_subjects,id'],
            'subject_ids'            => ['nullable', 'array'],
            'subject_ids.*'          => ['integer', 'exists:courses,id'],
            'recurrence'             => ['required', 'string', 'in:none,weekly,biweekly,every_4_weeks,custom'],
            'start_date'             => ['required', 'date'],
            // Whose clock start_date and the slot times are read off.
            'timezone'               => ['nullable', ClientTimezone::RULE],
            'slots'                  => ['required', 'array', 'min:1'],
            'slots.*.day_of_week'    => ['required', 'integer', 'between:0,6'],
            'slots.*.start_time'     => ['required', 'date_format:H:i'],
            'slots.*.duration_minutes' => ['required', ...Lesson::durationRules()],
        ];
    }
}
