<?php

namespace App\Services\System;

use App\Models\System\Lesson;
use App\Models\System\LessonSchedule;
use App\Models\System\LessonScheduleSlot;
use App\Support\System\ClientTimezone;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class LessonScheduleService
{
    const HORIZON_DAYS = 90;

    /** Generate scheduled lessons for a schedule (idempotent — skips existing). */
    public function generateLessons(LessonSchedule $schedule): void
    {
        $schedule->loadMissing('slots', 'student');
        $student = $schedule->student;
        $pkgSvc  = app(PackageService::class);

        DB::transaction(function () use ($schedule, $student, $pkgSvc) {
            foreach ($schedule->slots as $slot) {
                foreach ($this->getOccurrences($schedule, $slot) as $scheduledAt) {
                    $exists = Lesson::where('schedule_id', $schedule->id)
                        ->where('scheduled_at', $scheduledAt)
                        ->withTrashed()
                        ->exists();

                    if ($exists) continue;

                    // Placeholder package just to satisfy the FK — rebuild() reassigns below.
                    $package = $pkgSvc->resolvePackageForLesson($student, $scheduledAt);

                    Lesson::create([
                        'package_id'       => $package->id,
                        'schedule_id'      => $schedule->id,
                        'teacher_id'       => $schedule->teacher_id,
                        'student_id'       => $schedule->student_id,
                        'subject_id'       => $schedule->subject_id,
                        'subject_ids'      => $schedule->subject_ids,
                        'scheduled_at'     => $scheduledAt,
                        'duration_minutes' => $slot->duration_minutes,
                        'status'           => 'scheduled',
                        'added_by'         => auth()->id(),
                    ]);
                }
            }
        });

        // Re-distribute once after the whole batch (avoids O(n²) per-lesson rebuilds).
        $pkgSvc->rebuild($student);
    }

    /**
     * When one slot's lessons start, in UTC, within the horizon.
     *
     * The slot's day and time are wall-clock in the schedule's timezone, and each occurrence is
     * converted on its own so a weekly 18:00 stays 18:00 across a daylight-saving change.
     *
     * @return list<Carbon>
     */
    private function getOccurrences(LessonSchedule $schedule, LessonScheduleSlot $slot): array
    {
        $timezone = ClientTimezone::orAcademy($schedule->timezone);
        $horizon  = Carbon::now($timezone)->addDays(self::HORIZON_DAYS)->endOfDay();

        $intervalDays = match ($schedule->recurrence) {
            'weekly'        => 7,
            'biweekly'      => 14,
            'every_4_weeks' => 28,
            default         => null, // none or custom
        };

        // First occurrence of the slot's day on/after start_date.
        $date = Carbon::parse($schedule->start_date->toDateString(), $timezone);
        $date->addDays(($slot->day_of_week - $date->dayOfWeek + 7) % 7);

        $occurrences = [];

        while ($date->lte($horizon)) {
            $occurrences[] = $date->copy()->setTimeFromTimeString($slot->start_time)->utc();

            if ($intervalDays === null) break; // 'none': just one occurrence

            $date->addDays($intervalDays);
        }

        return $occurrences;
    }
}
