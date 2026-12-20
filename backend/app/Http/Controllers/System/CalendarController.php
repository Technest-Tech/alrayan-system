<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Resources\System\LessonResource;
use App\Models\System\Lesson;
use App\Support\System\ClientTimezone;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CalendarController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Lesson::class);

        $request->validate(['timezone' => ['nullable', ClientTimezone::RULE]]);

        // The days asked for are the viewer's days, which don't start at midnight UTC.
        $timezone = $request->input('timezone') ?: 'UTC';

        $start = $request->filled('start')
            ? Carbon::parse($request->input('start'), $timezone)->startOfDay()
            : Carbon::now($timezone)->startOfMonth()->startOfDay();

        $end = $request->filled('end')
            ? Carbon::parse($request->input('end'), $timezone)->endOfDay()
            : Carbon::now($timezone)->endOfMonth()->endOfDay();

        $query = Lesson::query()
            ->whereBetween('scheduled_at', [$start->utc(), $end->utc()])
            ->with(['package', 'teacher.user', 'student', 'subject', 'evaluation'])
            ->orderBy('scheduled_at');

        if ($request->filled('teacher_id')) {
            $query->where('teacher_id', $request->input('teacher_id'));
        }

        // A teacher only ever sees their own lessons, regardless of any filter.
        if (auth()->user()->role === 'teacher') {
            $query->where('teacher_id', auth()->user()->teacher?->id);
        }

        if ($request->filled('student_id')) {
            $studentIds = (array) $request->input('student_id');
            $query->whereIn('student_id', $studentIds);
        }

        $lessons = $query->get();

        $grouped = $lessons
            ->groupBy(fn($lesson) => $lesson->scheduled_at->copy()->setTimezone($timezone)->format('Y-m-d'))
            ->sortKeys()
            ->map(fn($dayLessons, $date) => [
                'date'    => $date,
                'lessons' => LessonResource::collection(
                    $dayLessons->sortBy('scheduled_at')->values()
                ),
            ])
            ->values();

        return response()->json(['data' => $grouped]);
    }
}
