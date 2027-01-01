<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Requests\System\UpdateMeProfileRequest;
use App\Http\Resources\System\PayrollDetailResource;
use App\Http\Resources\System\PayrollResource;
use App\Http\Resources\System\StudentResource;
use App\Http\Resources\System\TeacherStudentLessonResource;
use App\Models\System\Lesson;
use App\Models\System\Student;
use App\Models\System\Teacher;
use App\Services\System\LessonMetrics;
use App\Services\System\SalaryStatementBuilder;
use App\Services\System\SalaryTiers;
use App\Services\System\StudentPackageProgress;
use App\Services\System\UserProvisioner;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Arr;

/**
 * Self-service endpoints for the authenticated teacher's own portal. Every
 * action resolves the teacher from the auth token (never a route id), so no
 * permission gate is needed — a teacher can only ever act on their own record.
 */
class TeacherSelfController extends Controller
{
    private function currentTeacher(): Teacher
    {
        $teacher = auth()->user()->teacher;
        abort_unless($teacher, 403, 'No teacher profile linked to this account.');

        return $teacher;
    }

    /**
     * The students this teacher teaches (their own and the ones they share with another teacher),
     * for the "My Students" card grid, each with their current package.
     */
    public function students(Request $request, StudentPackageProgress $progress): JsonResponse
    {
        $teacher  = $this->currentTeacher();
        $students = $teacher->allStudents()
            ->with(['course', 'guardian', 'assignedTeacher.user', 'additionalTeachers.user'])
            ->orderBy('name')
            ->get();

        $packages = $progress->forStudents($students->pluck('id'));

        return response()->json([
            'data' => $students->map(fn (Student $student) => [
                ...(new StudentResource($student))->resolve($request),
                'current_package' => $progress->current($packages[$student->id]),
                'co_teachers'     => $this->coTeachers($student, $teacher),
            ]),
        ]);
    }

    /**
     * One of the teacher's own students: who they are, where they stand in their package and how
     * their lessons have gone. Nothing financial — see StudentPackageProgress.
     */
    public function student(Request $request, int $student, StudentPackageProgress $progress): JsonResponse
    {
        $student = $this->ownStudent($student);
        $student->load(['course', 'guardian', 'assignedTeacher.user', 'additionalTeachers.user']);

        $packages = $progress->forStudents(collect([$student->id]))[$student->id];

        $next = $student->lessons()->reorder('scheduled_at')
            ->where('status', 'scheduled')
            ->where('scheduled_at', '>=', now())
            ->first();

        return response()->json(['data' => [
            ...Arr::except(
                (new StudentResource($student))->resolve($request),
                ['currency', 'monthly_price_minor', 'custom_discount_pct'],
            ),
            'current_package' => $progress->current($packages),
            'co_teachers'     => $this->coTeachers($student, $this->currentTeacher()),
            'packages'        => $packages,
            'stats'           => $this->lessonStats($student),
            'next_lesson'     => $next ? [
                'id'               => $next->id,
                'scheduled_at'     => $next->scheduled_at,
                'duration_minutes' => $next->duration_minutes,
            ] : null,
        ]]);
    }

    /**
     * The student's lesson history, newest first. It covers lessons given by earlier teachers
     * too: the package hours count them, and whoever takes a student over needs to see where
     * they stopped.
     */
    public function studentLessons(Request $request, int $student): AnonymousResourceCollection
    {
        $student   = $this->ownStudent($student);
        $validated = $request->validate(['package_id' => ['nullable', 'integer']]);
        $packageId = $validated['package_id'] ?? null;

        $lessons = $this->pastLessons($student)
            ->with(['teacher.user', 'subject', 'evaluation', 'allocations.package'])
            // A lesson split over two packages belongs to both; its own package_id is the first.
            ->when($packageId, fn ($q) => $q->where(fn ($w) => $w
                ->where('package_id', $packageId)
                ->orWhereHas('allocations', fn ($a) => $a->where('package_id', $packageId))))
            ->orderByDesc('scheduled_at')
            ->orderByDesc('id')
            ->paginate(15);

        return TeacherStudentLessonResource::collection($lessons);
    }

    /** Another teacher's student reads as not found rather than forbidden. */
    private function ownStudent(int $id): Student
    {
        return $this->currentTeacher()->allStudents()->findOrFail($id);
    }

    /**
     * Names of the other teachers who teach this student. Their lessons use up the same package,
     * so the teacher needs to know the hours are not theirs alone.
     *
     * @return list<string>
     */
    private function coTeachers(Student $student, Teacher $me): array
    {
        return collect([$student->assignedTeacher])
            ->concat($student->additionalTeachers)
            ->filter()
            ->reject(fn (Teacher $teacher) => $teacher->id === $me->id)
            ->unique('id')
            ->map(fn (Teacher $teacher) => $teacher->user?->name)
            ->filter()
            ->values()
            ->all();
    }

    /** Everything but the lessons still to come, which a recurring schedule books weeks ahead. */
    private function pastLessons(Student $student): Builder
    {
        return Lesson::query()
            ->where('student_id', $student->id)
            ->where(fn ($q) => $q->where('status', '!=', 'scheduled')->orWhere('scheduled_at', '<', now()));
    }

    /** @return array{lessons_taken:int, hours_taken:float, absences:int, cancelled:int} */
    private function lessonStats(Student $student): array
    {
        $byStatus = $this->pastLessons($student)
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as lessons, SUM(duration_minutes) as minutes')
            ->toBase()
            ->get()
            ->keyBy('status');

        $sum = fn (string $column, array $statuses) => (int) $byStatus->only($statuses)->sum($column);

        return [
            'lessons_taken' => $sum('lessons', ['attended', 'trial', 'free']),
            'hours_taken'   => round($sum('minutes', ['attended', 'trial', 'free']) / 60, 2),
            'absences'      => $sum('lessons', ['absent', 'paid_absence']),
            'cancelled'     => $sum('lessons', ['cancelled_by_student', 'cancelled_by_teacher']),
        ];
    }

    /** The teacher's own profile (user identity + teacher payment fields). */
    public function profile(): JsonResponse
    {
        $teacher = $this->currentTeacher();

        return response()->json(['data' => $this->profilePayload($teacher)]);
    }

    /** Update the teacher's own profile — locked to a safe self-service field set. */
    public function updateProfile(UpdateMeProfileRequest $request, UserProvisioner $provisioner): JsonResponse
    {
        $teacher = $this->currentTeacher();
        $data    = $request->validated();

        $provisioner->update($teacher->user, array_intersect_key($data, array_flip([
            'name', 'phone', 'whatsapp', 'birthday', 'gender', 'language', 'photo_url', 'documents', 'relatives',
        ])));

        $teacher->fill(array_intersect_key($data, array_flip([
            'payment_method', 'payment_account_details',
        ])))->save();

        return response()->json(['data' => $this->profilePayload($teacher->fresh('user'))]);
    }

    /** The teacher's own salary statement (current period + history). */
    public function salaryStatement(Request $request, SalaryStatementBuilder $builder): JsonResponse
    {
        $teacher = $this->currentTeacher();

        $stmt = $builder->forTeacher($teacher, $request->integer('year') ?: null, $request->integer('month') ?: null);

        return response()->json([
            'teacher' => [
                'id'             => $stmt->teacher->id,
                'name'           => $stmt->teacher->user->name,
                'payment_method' => $stmt->teacher->payment_method,
            ],
            'current' => $stmt->current ? new PayrollDetailResource($stmt->current) : null,
            'history' => PayrollResource::collection($stmt->history),
        ]);
    }

    /**
     * Where the teacher stands on the hour ladder this month: hours taught,
     * the tier (and rate) those hours have earned, how far the next tier is,
     * and the last 6 months of attained tiers.
     */
    public function salaryTier(Request $request, LessonMetrics $metrics, SalaryTiers $tiers): JsonResponse
    {
        $teacher = $this->currentTeacher();

        $now   = Carbon::now();
        $validated = $request->validate([
            'month' => ['nullable', 'date_format:Y-m'],
        ]);
        $month = $validated['month'] ?? null;
        $start = is_string($month) && preg_match('/^\d{4}-\d{2}$/', $month)
            ? Carbon::createFromFormat('Y-m-d', $month . '-01')->startOfMonth()
            : $now->copy()->startOfMonth();
        $end = $start->copy()->endOfMonth();
        if ($end->greaterThan($now)) $end = $now->copy();

        $row      = $metrics->bucketedByTeacher($start, $end)->get($teacher->id);
        $hours    = round((int) ($row->total_min ?? 0) / 60, 2);
        $progress = $tiers->progress($hours);

        // Attained tier per month, oldest first — the ladder as a track record.
        $history = [];
        foreach (array_reverse(range(0, 5)) as $back) {
            $mStart = $now->copy()->subMonths($back)->startOfMonth();
            $mEnd   = $mStart->copy()->endOfMonth();
            if ($mEnd->greaterThan($now)) $mEnd = $now->copy();

            $mHours = $metrics->hoursForTeacher($teacher->id, $mStart, $mEnd);
            $mTier  = $tiers->tierForHours($mHours);

            $history[] = [
                'month'        => $mStart->format('Y-m'),
                'label'        => $mStart->format('M Y'),
                'hours'        => $mHours,
                'tier_index'   => $mTier['index'],
                'rate_minor'   => $mTier['rate_minor'],
                'salary_minor' => $tiers->salaryMinor($mHours),
            ];
        }

        return response()->json([
            'month'                  => $start->format('Y-m'),
            'currency'               => SalaryTiers::CURRENCY,
            'hours'                  => $progress['hours'],
            'lessons'                => (int) ($row->lessons ?? 0),
            'tier'                   => $progress['tier'],
            'next_tier'              => $progress['next_tier'],
            'hours_to_next'          => $progress['hours_to_next'],
            'progress_pct'           => $progress['progress_pct'],
            'rate_minor'             => $progress['rate_minor'],
            'salary_minor'           => $progress['salary_minor'],
            'next_tier_salary_minor' => $progress['next_tier_salary_minor'],
            'ladder'                 => $tiers->ladder(),
            'history'                => $history,
        ]);
    }

    /** @return array<string,mixed> */
    private function profilePayload(Teacher $teacher): array
    {
        $user = $teacher->user;

        return [
            'id'                      => $teacher->id,
            'user_id'                 => $user->id,
            'name'                    => $user->name,
            'email'                   => $user->email,
            'phone'                   => $user->phone,
            'whatsapp'                => $user->whatsapp,
            'birthday'                => optional($user->birthday)->toDateString(),
            'gender'                  => $user->gender,
            'language'                => $user->language,
            'photo_url'               => $user->photo_url,
            'documents'               => $user->documents ?? [],
            'relatives'               => $user->relatives ?? [],
            'payment_method'          => $teacher->payment_method,
            'payment_account_details' => $teacher->payment_account_details,
            'status'                  => $user->status,
            'role'                    => $user->role,
            'is_active'               => (bool) $user->is_active,
            'member_since'            => optional($user->created_at)->toIso8601String(),
        ];
    }
}
