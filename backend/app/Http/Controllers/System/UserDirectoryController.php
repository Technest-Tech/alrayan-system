<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Requests\System\Users\StoreUserRequest;
use App\Http\Requests\System\Users\UpdateUserDirectoryRequest;
use App\Http\Resources\System\UserDirectoryResource;
use App\Models\System\Guardian;
use App\Models\System\Student;
use App\Models\System\Teacher;
use App\Models\User;
use App\Notifications\System\SystemUserInvitedNotification;
use App\Models\System\StudentPackage;
use App\Services\System\AuditLog;
use App\Services\System\PackageService;
use App\Services\System\StudentCreator;
use App\Services\System\StudentTeachers;
use App\Services\System\TeacherCreator;
use App\Services\System\UserProvisioner;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;

class UserDirectoryController extends Controller
{
    private const STAFF_ROLES = ['admin', 'supervisor', 'quality', 'accountant'];

    public function __construct(private PackageService $packages) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $users = QueryBuilder::for(User::class)
            ->allowedFilters([
                AllowedFilter::exact('role'),
                AllowedFilter::exact('status'),
                AllowedFilter::exact('language'),
                AllowedFilter::callback('q', fn ($query, $value) => $query->where(function ($q) use ($value) {
                    $q->where('name', 'like', "%{$value}%")
                      ->orWhere('email', 'like', "%{$value}%")
                      ->orWhere('whatsapp', 'like', "%{$value}%")
                      ->orWhereHas('emails', fn ($e) => $e->where('email', 'like', "%{$value}%"))
                      ->orWhereHas('phones', fn ($p) => $p->where('phone', 'like', "%{$value}%"));
                })),
                AllowedFilter::callback('activity', fn ($query, $value) => (int) $value === 30
                    ? $query->where('last_login_at', '>=', now()->subDays(30))
                    : $query),
                // Everyone the teacher teaches: as the main teacher or an additional one.
                AllowedFilter::callback('assigned_teacher', fn ($query, $value) => $query->whereHas(
                    'studentProfile',
                    fn ($s) => $s->taughtBy((int) $value),
                )),
                AllowedFilter::callback('course', fn ($query, $value) => $query->where(function ($q) use ($value) {
                    $q->whereHas('studentProfile', fn ($s) => $s->where('course_id', $value))
                      ->orWhereHas('teacherProfile', fn ($t) => $t->whereJsonContains('teachable_course_ids', (int) $value));
                })),
            ])
            ->allowedSorts([
                AllowedSort::field('name'),
                AllowedSort::field('created_at'),
                AllowedSort::field('last_login_at'),
            ])
            ->defaultSort('name')
            ->with([
                'roles',
                'emails',
                'phones',
                'studentProfile.course',
                'studentProfile.assignedTeacher.user',
                'studentProfile.additionalTeachers.user',
                'studentProfile.guardian',
                'teacherProfile',
                'guardianProfile',
            ])
            ->paginate($request->integer('per_page', 25))
            ->appends($request->query());

        return UserDirectoryResource::collection($users);
    }

    public function stats(): JsonResponse
    {
        $byRole   = User::selectRaw('role, count(*) as c')->groupBy('role')->pluck('c', 'role');
        $byStatus = User::selectRaw('status, count(*) as c')->groupBy('status')->pluck('c', 'status');

        $roleCount = fn (array $roles) => collect($roles)->sum(fn ($r) => (int) ($byRole[$r] ?? 0));

        return response()->json([
            'total'     => (int) $byRole->sum(),
            'students'  => (int) ($byRole['student'] ?? 0),
            'teachers'  => (int) ($byRole['teacher'] ?? 0),
            'parents'   => (int) ($byRole['parent'] ?? 0),
            'staff'     => $roleCount(self::STAFF_ROLES),
            'active'    => (int) ($byStatus['active'] ?? 0),
            'inactive'  => (int) ($byStatus['inactive'] ?? 0),
            'suspended' => (int) ($byStatus['suspended'] ?? 0),
            'archived'  => (int) ($byStatus['archived'] ?? 0),
        ]);
    }

    public function show(int $id): UserDirectoryResource
    {
        $user = User::with([
            'roles', 'permissions', 'emails', 'phones',
            'studentProfile.course', 'studentProfile.assignedTeacher.user', 'studentProfile.additionalTeachers.user',
            'studentProfile.guardian',
            'teacherProfile', 'guardianProfile',
        ])->findOrFail($id);

        return new UserDirectoryResource($user);
    }

    public function store(StoreUserRequest $request, StudentCreator $students, TeacherCreator $teachers, UserProvisioner $provisioner): JsonResponse
    {
        $data = $request->validated();
        $role = $data['role'];

        $user = DB::transaction(function () use ($data, $role, $students, $teachers, $provisioner) {
            $user = match ($role) {
                'student' => $students->create($data, auth()->id())->user,
                'teacher' => $teachers->create($data, auth()->id())->user,
                'parent'  => $this->createParent($data, $provisioner),
                default   => $this->createStaff($data, $role, $provisioner),
            };

            AuditLog::record('users.created', $user, ['role' => $role]);

            return $user;
        });

        return (new UserDirectoryResource($this->loadDirectory($user)))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateUserDirectoryRequest $request, UserProvisioner $provisioner, int $id): UserDirectoryResource
    {
        $user = User::findOrFail($id);
        $data = $request->validated();

        if (array_key_exists('role', $data) && $data['role'] !== $user->role) {
            $old = $user->role;
            $user->role = $data['role'];
            $user->syncRoles([$data['role']]);
            AuditLog::record('users.role_changed', $user, ['old' => $old, 'new' => $data['role']]);
        }

        $provisioner->update($user, $data);
        $this->updateProfile($user->fresh(), $data);

        return new UserDirectoryResource($this->loadDirectory($user->fresh()));
    }

    /**
     * Persist role-specific profile changes (student / teacher) on edit.
     *
     * sys_students and sys_guardians keep their own copy of the person's name and
     * contacts — the WhatsApp report and the billing exports read those, not the
     * users row — so an identity edit has to be mirrored onto them as well.
     *
     * @return array<string,mixed>
     */
    private function identityMirror(User $user, array $data, array $keys): array
    {
        $mirror = [
            'name'     => $user->name,
            'email'    => $user->email,
            'whatsapp' => $user->whatsapp,
        ];

        // Only mirror what the request actually touched — `email` and `whatsapp`
        // are absent on a partial patch, and copying a null over a good number
        // would silently cut the student off from their reports.
        return array_intersect_key($mirror, array_flip(array_intersect($keys, array_keys($data))));
    }

    private function updateProfile(User $user, array $data): void
    {
        if ($user->role === 'student' && $user->studentProfile) {
            $fields = array_intersect_key($data, array_flip([
                'student_type', 'country', 'timezone', 'course_id', 'assigned_teacher_id',
                'sessions_per_month', 'session_duration_min', 'currency', 'monthly_price_minor',
                'package_hours_default', 'hourly_rate_minor', 'source', 'guardian_id',
            ]));
            $fields += $this->identityMirror($user, $data, ['name', 'email', 'whatsapp']);

            // An empty tariff / session box posts null, but these columns are NOT NULL
            // with a 0 default — without this the whole save dies on a constraint
            // violation. Cleared means zero, which is what the default already says.
            foreach (['sessions_per_month', 'monthly_price_minor', 'hourly_rate_minor', 'package_hours_default'] as $counter) {
                if (array_key_exists($counter, $fields) && $fields[$counter] === null) {
                    $fields[$counter] = 0;
                }
            }

            if ($fields) {
                $user->studentProfile->update($fields);
                $this->syncOpenPackage($user->studentProfile->fresh(), $fields);
            }

            // After the update above, so a teacher who has just become the main one is dropped
            // from the additional list rather than kept in both places.
            if (array_key_exists('additional_teacher_ids', $data)) {
                app(StudentTeachers::class)->sync($user->studentProfile, $data['additional_teacher_ids'] ?? []);
            }
        }

        if ($user->role === 'parent' && $user->guardianProfile) {
            // sys_guardians holds no email, and its whatsapp is NOT NULL — mirror
            // only the columns that exist, and never blank the number.
            $fields = array_filter(
                $this->identityMirror($user, $data, ['name', 'whatsapp']),
                fn ($value) => $value !== null,
            );
            if ($fields) {
                $user->guardianProfile->update($fields);
            }
        }

        if ($user->role === 'teacher' && $user->teacherProfile) {
            $fields = array_intersect_key($data, array_flip([
                'payment_method', 'qualifications', 'payment_account_details', 'teachable_course_ids',
                'accepts_new_students', 'currency',
            ]));
            if (array_key_exists('hourly_rate', $data) && $data['hourly_rate'] !== null) {
                $perMinute = (int) round($data['hourly_rate'] / 60);
                $fields['hourly_rate'] = $data['hourly_rate'];
                $fields['per_minute_rate_30'] = $perMinute;
                $fields['per_minute_rate_45'] = $perMinute;
                $fields['per_minute_rate_60'] = $perMinute;
            }
            if ($fields) {
                $user->teacherProfile->update($fields);
            }
        }
    }

    /**
     * Carry an enrolment edit onto the student's open package.
     *
     * Every screen reads the *package*, never sys_students, so re-typing the tariff or the
     * package size on the user form used to look like it did nothing at all. Only the open
     * (pending) package moves — a paid one is a settled bill, and rewriting its price would
     * rewrite revenue that has already been reported. To correct a paid package, edit it
     * directly under Payments → Manage Packages.
     *
     * @param  array<string,mixed>  $fields  The student columns this request actually wrote.
     */
    private function syncOpenPackage(Student $student, array $fields): void
    {
        $priceTouched = array_key_exists('monthly_price_minor', $fields);
        $hoursTouched = array_key_exists('package_hours_default', $fields);

        if (! $priceTouched && ! $hoursTouched) {
            return;
        }

        $open = StudentPackage::where('student_id', $student->id)
            ->where('status', 'pending')
            ->orderByDesc('package_number')
            ->first();

        if (! $open) {
            return;
        }

        $updates = [];

        // A cleared box stores 0, which means "no figure on file" rather than "this package is
        // free / has no hours" — leave the package on the number it already carries.
        if ($priceTouched && (int) $student->monthly_price_minor > 0) {
            $updates['tariff_at_time'] = (int) $student->monthly_price_minor;
        }
        if ($hoursTouched && (int) $student->package_hours_default > 0) {
            $updates['package_hours'] = (int) $student->package_hours_default;
        }

        if (! $updates) {
            return;
        }

        $hoursChanged = array_key_exists('package_hours', $updates)
            && (int) $updates['package_hours'] !== (int) $open->package_hours;

        // Hand-set figures: the rebuild below must not treat this package as disposable.
        $open->update($updates + ['is_manual' => true]);

        if ($hoursChanged) {
            $this->packages->rebuild($student);
        }
    }

    public function activate(int $id): UserDirectoryResource
    {
        $user = User::findOrFail($id);
        $user->syncStatus('active');
        AuditLog::record('users.activated', $user);

        return new UserDirectoryResource($this->loadDirectory($user));
    }

    public function deactivate(Request $request, int $id): JsonResponse|UserDirectoryResource
    {
        return $this->transition($request, $id, 'inactive', 'users.deactivated');
    }

    public function suspend(Request $request, int $id): JsonResponse|UserDirectoryResource
    {
        return $this->transition($request, $id, 'suspended', 'users.suspended');
    }

    public function archive(Request $request, int $id): JsonResponse|UserDirectoryResource
    {
        return $this->transition($request, $id, 'archived', 'users.archived');
    }

    private function transition(Request $request, int $id, string $status, string $event): JsonResponse|UserDirectoryResource
    {
        if ($request->user()->id === $id) {
            return response()->json(['message' => 'You cannot change your own account status.'], 422);
        }

        $user = User::with('teacherProfile')->findOrFail($id);

        if ($user->teacherProfile && $user->teacherProfile->allStudents()->exists()) {
            return response()->json([
                'message' => 'Cannot suspend or archive a teacher with assigned students. Reassign their students first.',
            ], 422);
        }

        $user->syncStatus($status);
        AuditLog::record($event, $user);

        return new UserDirectoryResource($this->loadDirectory($user));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        if ($request->user()->id === $id) {
            return response()->json(['message' => 'You cannot delete your own account.'], 422);
        }

        $user = User::with(['studentProfile', 'guardianProfile'])->findOrFail($id);

        // withTrashed: a soft-deleted teacher row still exists, and sys_teachers.user_id
        // cascades off users.id — deleting the user would silently take it (and its
        // sessions/reports/reviews/schedules) with it.
        $teacher = Teacher::withTrashed()->where('user_id', $user->id)->first();
        if ($teacher) {
            return $this->destroyTeacher($user, $teacher);
        }

        DB::transaction(function () use ($user) {
            // Soft-delete the student profile (preserves billing/scheduling history),
            // hard-delete the guardian profile, then remove the user. The additive
            // user_id FKs are nullOnDelete so nothing else breaks.
            $user->studentProfile?->delete();
            $user->guardianProfile?->delete();
            AuditLog::record('users.deleted', $user, ['role' => $user->role]);
            $user->delete();
        });

        return response()->json(['deleted' => true]);
    }

    /**
     * Permanently remove a teacher — and only the teacher.
     *
     * sys_lessons, sys_sessions, sys_session_reports, sys_lesson_schedules and sys_payrolls all
     * hold teacher_id nullOnDelete, so those records survive and simply lose their link. The
     * cascade takes only what belongs to the teacher: their quality reviews, availability, notes
     * and leaves. Students are unassigned, never deleted, and their packages are untouched —
     * consumption is derived from lessons, and the lessons stay.
     */
    private function destroyTeacher(User $user, Teacher $teacher): JsonResponse
    {
        try {
            $unassigned = DB::transaction(function () use ($user, $teacher) {
                $unassigned = $this->unassignStudents($teacher);

                AuditLog::record('users.deleted', $user, [
                    'role'                => $user->role,
                    'students_unassigned' => $unassigned,
                ]);

                // Cascades sys_teachers off users.id; every other FK nulls out.
                $user->delete();

                return $unassigned;
            });
        } catch (QueryException $e) {
            // Something still holds a hard reference. Say what, instead of a bare 500.
            return response()->json([
                'deleted' => false,
                'message' => 'Could not delete this teacher — another record still references them: '
                    . $e->getMessage(),
            ], 409);
        }

        return response()->json(['deleted' => true, 'students_unassigned' => $unassigned]);
    }

    private function unassignStudents(Teacher $teacher): int
    {
        // Students they only shared keep their main teacher; the link alone goes.
        $teacher->additionalStudents()->detach();

        return Student::where('assigned_teacher_id', $teacher->id)
            ->update(['assigned_teacher_id' => null]);
    }

    private function createParent(array $data, UserProvisioner $provisioner): User
    {
        // Parents have no real email — synthesize a unique one.
        $data['email'] = $data['email'] ?? \App\Support\System\IdentityEmail::forGuardian($data['name']);

        $user = $provisioner->create($data, 'parent');

        Guardian::create([
            'user_id'  => $user->id,
            'name'     => $data['name'],
            'whatsapp' => $data['whatsapp'] ?? null,
        ]);

        return $user;
    }

    private function createStaff(array $data, string $role, UserProvisioner $provisioner): User
    {
        $user = $provisioner->create($data, $role);

        // Staff normally get their password at creation. Only fall back to an invite link
        // when none was supplied — mail is disabled here, so that link goes nowhere.
        if (empty($data['password'])) {
            $token = Password::createToken($user);
            $url   = config('system.frontend_url') . '/reset-password/' . $token . '?email=' . urlencode($user->email);
            $user->notify(new SystemUserInvitedNotification($url, auth()->user()));
        }

        return $user;
    }

    private function loadDirectory(User $user): User
    {
        return $user->load([
            'roles', 'permissions', 'emails', 'phones',
            'studentProfile.course', 'studentProfile.assignedTeacher.user', 'studentProfile.additionalTeachers.user',
            'studentProfile.guardian',
            'teacherProfile', 'guardianProfile',
        ]);
    }
}
