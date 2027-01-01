<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Requests\System\Student\StoreStudentRequest;
use App\Http\Requests\System\Student\UpdateStudentRequest;
use App\Http\Resources\System\StudentDetailResource;
use App\Http\Resources\System\StudentResource;
use App\Models\System\Guardian;
use App\Models\System\Student;
use App\Models\System\StudentNote;
use App\Models\System\StudentTimelineEntry;
use App\Models\TrialBooking;
use App\Services\System\AuditLog;
use App\Services\System\StudentCreator;
use App\Services\System\StudentTeachers;
use App\Services\System\StudentTimelineRecorder;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class StudentController extends Controller
{
    public function index(Request $request): \Illuminate\Http\Resources\Json\AnonymousResourceCollection
    {
        $this->authorize('viewAny', Student::class);

        $students = QueryBuilder::for(Student::class)
            ->allowedFilters([
                AllowedFilter::exact('status'),
                AllowedFilter::exact('course_id'),
                // Everyone the teacher teaches: as the main teacher or an additional one.
                AllowedFilter::callback('assigned_teacher_id', fn ($query, $value) => $query->taughtBy((int) $value)),
                AllowedFilter::exact('country'),
                AllowedFilter::exact('student_type'),
                AllowedFilter::scope('no_whatsapp'),
                AllowedFilter::scope('q', 'search'),
            ])
            ->allowedSorts(['created_at', 'enrolled_at', 'name'])
            ->defaultSort('-created_at')
            ->with(['course', 'assignedTeacher.user', 'additionalTeachers.user', 'guardian'])
            ->paginate($request->integer('per_page', 25));

        return StudentResource::collection($students);
    }

    public function show(Student $student): StudentDetailResource
    {
        $this->authorize('view', $student);

        $student->load([
            'guardian.students',
            'course',
            'assignedTeacher.user',
            'additionalTeachers.user',
            'siblings.course',
            'siblings.assignedTeacher.user',
            'timeline.actor',
            'notes.author',
        ]);

        return new StudentDetailResource($student);
    }

    public function store(StoreStudentRequest $request, StudentCreator $creator): StudentDetailResource
    {
        $this->authorize('create', Student::class);

        $student = $creator->create($request->validated(), auth()->id());

        return new StudentDetailResource($student->load(['guardian.students', 'course', 'assignedTeacher.user', 'additionalTeachers.user']));
    }

    public function update(UpdateStudentRequest $request, Student $student, StudentTeachers $teachers): StudentDetailResource
    {
        $this->authorize('update', $student);

        $old = $student->only(['assigned_teacher_id', 'monthly_price_minor', 'currency', 'sessions_per_month', 'session_duration_min']);

        // Additional teachers live in their own table, not on the student row.
        $student->update(Arr::except($request->validated(), ['additional_teacher_ids']));

        if ($request->has('additional_teacher_ids')) {
            $teachers->sync($student, $request->input('additional_teacher_ids') ?? []);
        }

        $recorder = app(StudentTimelineRecorder::class);

        if ($request->has('assigned_teacher_id') && $old['assigned_teacher_id'] !== $student->assigned_teacher_id) {
            $recorder->record($student, 'teacher_changed', [
                'old' => $old['assigned_teacher_id'],
                'new' => $student->assigned_teacher_id,
            ]);
        }

        if ($request->hasAny(['monthly_price_minor', 'currency', 'sessions_per_month', 'session_duration_min'])) {
            $newPrice = $student->only(['monthly_price_minor', 'currency', 'sessions_per_month', 'session_duration_min']);
            if ($old !== array_merge($old, $newPrice)) {
                $recorder->record($student, 'price_changed', ['old' => $old, 'new' => $newPrice]);
            }
        }

        return new StudentDetailResource($student->fresh()->load(['course', 'assignedTeacher.user', 'additionalTeachers.user']));
    }

    private function generateStudentEmail(string $name): string
    {
        $domain   = config('app.student_email_domain', 'students.alrayanquran.com');
        $slug     = Str::slug($name, '.');
        $email    = "{$slug}@{$domain}";
        $counter  = 2;

        while (Student::where('email', $email)->exists()) {
            $email = "{$slug}.{$counter}@{$domain}";
            $counter++;
        }

        return $email;
    }

    public function destroy(int $student): \Illuminate\Http\JsonResponse
    {
        $model = Student::findOrFail($student);

        $this->authorize('delete', $model);

        $model->delete();

        return response()->json(['deleted' => true]);
    }
}
