<?php

namespace App\Http\Resources\System;

use App\Support\System\SubjectCatalog;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A lesson in the history of a teacher's student. Not LessonResource: that one nests the whole
 * package, with its payment status and finance notes, which a teacher has no use for here.
 */
class TeacherStudentLessonResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id'               => $this->id,
            'scheduled_at'     => $this->scheduled_at,
            'duration_minutes' => $this->duration_minutes,
            'status'           => $this->status,
            'subject'          => app(SubjectCatalog::class)->label($this->subject_ids) ?? $this->subject?->name,
            'evaluation'       => $this->evaluation?->label,
            'teacher_name'     => $this->teacher?->user?->name,
            'content'          => $this->content,
            'homework'         => $this->homework,
            'notes'            => $this->notes,
            // Empty when the lesson used no package hours; two entries when it was split.
            'packages'         => $this->allocations->map(fn ($a) => [
                'number' => $a->package?->package_number,
                'hours'  => $a->hours,
            ])->values(),
        ];
    }
}
