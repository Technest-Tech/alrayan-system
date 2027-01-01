<?php

namespace App\Http\Controllers\System;

use App\Http\Controllers\Controller;
use App\Http\Resources\System\PaymentRowResource;
use App\Models\System\StudentPackage;
use Illuminate\Http\Request;

class PaymentsController extends Controller
{
    public function index(Request $request)
    {
        // #0 counts. It opens already paid, so it adds no debt to chase — but excluding it hid
        // every freshly enrolled student from this page entirely, and with them the only route
        // to Manage Packages, where their enrolment hours and price can be corrected.
        $latestIds = StudentPackage::selectRaw('MAX(id) as id')
            ->whereNull('deleted_at')
            ->groupBy('student_id');

        $query = StudentPackage::whereIn('id', $latestIds)
            // Deleting a student soft-deletes only the student; their packages stay behind and
            // would list as blank rows with no name, teacher or phone.
            ->whereHas('student')
            ->with(['student.assignedTeacher.user', 'student.additionalTeachers.user', 'student.guardian'])
            ->when($request->payment_status, fn ($q, $s) => $q->where('status', $s))
            ->when($request->search, fn ($q, $s) => $q->whereHas('student', fn ($sq) =>
                $sq->where('name', 'like', "%{$s}%")
                   ->orWhere('whatsapp', 'like', "%{$s}%")
                   ->orWhereHas('guardian', fn ($gq) => $gq->where('whatsapp', 'like', "%{$s}%"))
            ))
            ->when($request->teacher_id, fn ($q, $tid) => $q->whereHas('student', fn ($sq) =>
                $sq->taughtBy((int) $tid)
            ));

        $sort = $request->sort_by ?? 'latest';

        if (in_array($sort, ['name_asc', 'name_desc'])) {
            $query->join('sys_students as sort_s', 'sort_s.id', '=', 'sys_student_packages.student_id')
                  ->select('sys_student_packages.*')
                  ->orderBy('sort_s.name', $sort === 'name_asc' ? 'asc' : 'desc');
        } elseif ($sort === 'tariff_asc') {
            $query->orderBy('tariff_at_time');
        } elseif ($sort === 'tariff_desc') {
            $query->orderByDesc('tariff_at_time');
        } else {
            $query->orderByDesc('sys_student_packages.id');
        }

        $perPage = min((int) ($request->per_page ?? 20), 100);

        return PaymentRowResource::collection($query->paginate($perPage));
    }

    public function stats()
    {
        // Matches index() so the counters describe the same rows the list shows. #0 is always
        // paid, so it can never add to the pending tally below.
        // Packages of deleted students are left behind by the delete; they count for nothing here.
        $live = fn () => StudentPackage::query()->whereHas('student');

        $latestIds = StudentPackage::selectRaw('MAX(id) as id')
            ->whereNull('deleted_at')
            ->groupBy('student_id');

        $pendingStudents = $live()->whereIn('id', $latestIds)
            ->where('status', 'pending')
            ->count();

        $multipleUnpaid = $live()
            ->where('status', 'pending')
            ->select('student_id')
            ->groupBy('student_id')
            ->havingRaw('COUNT(*) > 1')
            ->get()
            ->count();

        $totalPendingMinor = $live()
            ->where('status', 'pending')
            ->sum('tariff_at_time');

        $receivedMinor = $live()
            ->where('status', 'paid')
            ->whereNotNull('paid_at')
            ->whereMonth('paid_at', now()->month)
            ->whereYear('paid_at', now()->year)
            ->sum('tariff_at_time');

        $currency = $live()
            ->whereNotNull('currency')
            ->value('currency') ?? 'USD';

        return response()->json([
            'pending_students'     => $pendingStudents,
            'multiple_unpaid'      => $multipleUnpaid,
            'total_pending_minor'  => (int) $totalPendingMinor,
            'received_month_minor' => (int) $receivedMinor,
            'currency'             => $currency,
        ]);
    }
}
