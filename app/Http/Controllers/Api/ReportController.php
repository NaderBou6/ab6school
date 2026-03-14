<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Payment;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Teacher;
use Carbon\Carbon;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

class ReportController extends Controller
{
    public function students(Request $request)
    {
        $payload = $this->buildAnalyticsPayload($request);

        return response()->json($this->paginateCollection($payload['table'], $request));
    }

    public function analytics(Request $request)
    {
        return response()->json($this->buildAnalyticsPayload($request));
    }

    public function studentDetails(Request $request, Student $student)
    {
        [$from, $to] = $this->resolveDateRange($request);
        $student->load(['enrollments.schoolClass', 'attendance.session.schoolClass', 'payments']);

        $classId = $request->integer('class_id') ?: null;
        $classStatus = $request->string('class_status')->toString();
        if ($classStatus === '' || $classStatus === 'all') {
            $classStatus = null;
        }

        $subjects = $student->enrollments
            ->filter(function ($enrollment) use ($classId, $classStatus) {
                if (! $enrollment->schoolClass) {
                    return false;
                }

                if ($classId && $enrollment->class_id !== $classId) {
                    return false;
                }

                if ($classStatus && $enrollment->schoolClass->status !== $classStatus) {
                    return false;
                }

                return true;
            })
            ->map(function ($enrollment) use ($student, $from, $to) {
                $attendances = $student->attendance->filter(function (Attendance $attendance) use ($enrollment, $from, $to) {
                    if (! $attendance->session || $attendance->session->class_id !== $enrollment->class_id) {
                        return false;
                    }

                    $sessionDate = Carbon::parse($attendance->session->session_date);

                    return $sessionDate->between($from, $to);
                });

                $totalSessions = $attendances->count();
                $attended = $attendances->where('status', 'attended')->count();
                $absent = $attendances->where('status', 'absent')->count();
                $paidSessions = $attendances->where('payment_status', 'paid')->count();
                $paidAmount = $student->payments
                    ->where('payment_type', 'student_fee')
                    ->where('class_id', $enrollment->class_id)
                    ->filter(fn ($payment) => $payment->paid_at && Carbon::parse($payment->paid_at)->between($from, $to))
                    ->sum('amount');

                return [
                    'subject' => $enrollment->schoolClass?->subject,
                    'total_sessions' => $totalSessions,
                    'attended_sessions' => $attended,
                    'absent_sessions' => $absent,
                    'paid_sessions' => $paidSessions,
                    'remaining_sessions' => max($totalSessions - $paidSessions, 0),
                    'balance' => $paidAmount - $attendances->sum('fee_amount'),
                ];
            })
            ->values();

        return response()->json([
            'student' => [
                'id' => $student->id,
                'name' => $student->first_name.' '.$student->last_name,
                'birth_date' => $student->birth_date->toDateString(),
                'education_level' => $student->education_level,
                'academic_year' => $student->academic_year,
            ],
            'subjects' => $subjects,
        ]);
    }

    private function buildAnalyticsPayload(Request $request): array
    {
        [$from, $to] = $this->resolveDateRange($request);
        $classId = $request->integer('class_id') ?: null;
        $classStatus = $request->string('class_status')->toString();
        $classStatus = $classStatus === '' || $classStatus === 'all' ? null : $classStatus;

        $students = Student::query()
            ->with(['enrollments.schoolClass', 'attendance.session.schoolClass', 'payments'])
            ->when($request->string('education_level')->toString(), function ($query, $value) {
                if ($value !== 'all') {
                    $query->where('education_level', $value);
                }
            })
            ->when($request->string('academic_year')->toString(), function ($query, $value) {
                if ($value !== 'all') {
                    $query->where('academic_year', $value);
                }
            })
            ->when($request->string('student_status')->toString(), function ($query, $value) {
                if ($value !== 'all') {
                    $query->where('status', $value);
                }
            })
            ->when($request->string('search')->toString(), function ($query, $value) {
                $query->where(function ($inner) use ($value) {
                    $inner->where('first_name', 'like', "%{$value}%")
                        ->orWhere('last_name', 'like', "%{$value}%");
                });
            })
            ->when($classId || $classStatus, function ($query) use ($classId, $classStatus) {
                $query->whereHas('enrollments.schoolClass', function ($inner) use ($classId, $classStatus) {
                    if ($classId) {
                        $inner->where('classes.id', $classId);
                    }

                    if ($classStatus) {
                        $inner->where('classes.status', $classStatus);
                    }
                });
            })
            ->get();

        $table = $students->map(function (Student $student) use ($from, $to, $classId, $classStatus) {
            $attendance = $student->attendance->filter(function (Attendance $item) use ($from, $to, $classId, $classStatus) {
                if (! $item->session || ! $item->session->schoolClass) {
                    return false;
                }

                $sessionDate = Carbon::parse($item->session->session_date);

                if (! $sessionDate->between($from, $to)) {
                    return false;
                }

                if ($classId && $item->session->class_id !== $classId) {
                    return false;
                }

                if ($classStatus && $item->session->schoolClass->status !== $classStatus) {
                    return false;
                }

                return true;
            });

            $subjectsCount = $attendance->pluck('session.schoolClass.subject')->filter()->unique()->count();
            if ($subjectsCount === 0) {
                $subjectsCount = $student->enrollments
                    ->filter(function ($enrollment) use ($classId, $classStatus) {
                        if (! $enrollment->schoolClass) {
                            return false;
                        }

                        if ($classId && $enrollment->class_id !== $classId) {
                            return false;
                        }

                        if ($classStatus && $enrollment->schoolClass->status !== $classStatus) {
                            return false;
                        }

                        return true;
                    })
                    ->pluck('schoolClass.subject')
                    ->filter()
                    ->unique()
                    ->count();
            }

            $attendanceTotal = $attendance->count();
            $attended = $attendance->where('status', 'attended')->count();
            $absent = $attendance->where('status', 'absent')->count();
            $totalFees = $attendance->sum('fee_amount');
            $paidAmount = $student->payments
                ->where('payment_type', 'student_fee')
                ->filter(function ($payment) use ($from, $to, $classId) {
                    $paidAt = $payment->paid_at ? Carbon::parse($payment->paid_at) : null;
                    if (! $paidAt || ! $paidAt->between($from, $to)) {
                        return false;
                    }

                    if ($classId && $payment->class_id !== $classId) {
                        return false;
                    }

                    return true;
                })
                ->sum('amount');

            return [
                'id' => $student->id,
                'student_name' => $student->first_name.' '.$student->last_name,
                'birth_date' => $student->birth_date->toDateString(),
                'subjects_count' => $subjectsCount,
                'attendance_percentage' => $attendanceTotal > 0 ? round(($attended / $attendanceTotal) * 100, 1) : 0,
                'absence_percentage' => $attendanceTotal > 0 ? round(($absent / $attendanceTotal) * 100, 1) : 0,
                'total_fees' => $totalFees,
                'paid_amount' => $paidAmount,
                'remaining_amount' => max($totalFees - $paidAmount, 0),
                'balance' => $paidAmount - $totalFees,
            ];
        })->values();

        $periodBuckets = $this->buildPeriodBuckets($from, $to);
        $attendanceBuckets = $periodBuckets->map(function ($bucket) use ($classId, $classStatus) {
            $query = Attendance::query()->whereHas('session', function ($inner) use ($bucket, $classId, $classStatus) {
                $inner->whereBetween('session_date', [$bucket['from'], $bucket['to']]);
                if ($classId) {
                    $inner->where('class_id', $classId);
                }
                if ($classStatus) {
                    $inner->whereHas('schoolClass', fn ($q) => $q->where('status', $classStatus));
                }
            });

            return [
                'label' => $bucket['label'],
                'attendance' => (clone $query)->where('status', 'attended')->count(),
                'absence' => (clone $query)->where('status', 'absent')->count(),
            ];
        });

        $paymentsBuckets = $periodBuckets->map(function ($bucket) use ($classId, $classStatus) {
            $query = Payment::query()
                ->where('payment_type', 'student_fee')
                ->whereBetween('paid_at', [$bucket['from'], $bucket['to']]);

            if ($classId) {
                $query->where('class_id', $classId);
            }

            if ($classStatus) {
                $query->whereHas('schoolClass', fn ($q) => $q->where('status', $classStatus));
            }

            $paid = $query->sum('amount');

            return [
                'label' => $bucket['label'],
                'paid' => $paid,
                'unpaid' => max(600 - $paid, 0),
            ];
        });

        $registrations = $periodBuckets->map(function ($bucket) {
            return [
                'label' => $bucket['label'],
                'value' => Student::query()->whereBetween('registered_at', [$bucket['from'], $bucket['to']])->count(),
            ];
        });

        $totalFees = $table->sum('total_fees');
        $paidFees = $table->sum('paid_amount');
        $avgAttendance = $table->count() ? round($table->avg('attendance_percentage'), 1) : 0;
        $teachers = Teacher::query()
            ->with(['classes.enrollments', 'payments'])
            ->when($request->string('education_level')->toString(), function ($query, $value) {
                if ($value !== 'all') {
                    $query->where('education_level', $value);
                }
            })
            ->when($request->string('search')->toString(), function ($query, $value) {
                $query->where(function ($inner) use ($value) {
                    $inner->where('first_name', 'like', "%{$value}%")
                        ->orWhere('last_name', 'like', "%{$value}%");
                });
            })
            ->get()
            ->map(function (Teacher $teacher) use ($classId, $classStatus, $from, $to) {
                $classes = $teacher->classes->filter(function ($class) use ($classId, $classStatus) {
                    if ($classId && $class->id !== $classId) {
                        return false;
                    }
                    if ($classStatus && $class->status !== $classStatus) {
                        return false;
                    }

                    return true;
                });

                $classIds = $classes->pluck('id')->all();
                $studentsCount = $classes->flatMap(fn ($class) => $class->enrollments->pluck('student_id'))->unique()->count();

                $teacherDue = Payment::query()
                    ->where('teacher_id', $teacher->id)
                    ->where('payment_type', 'teacher_due')
                    ->whereBetween('paid_at', [$from->toDateString(), $to->toDateString()])
                    ->when(! empty($classIds), fn ($query) => $query->whereIn('class_id', $classIds))
                    ->sum('amount');

                $teacherPaid = Payment::query()
                    ->where('teacher_id', $teacher->id)
                    ->where('payment_type', 'teacher_payout')
                    ->whereBetween('paid_at', [$from->toDateString(), $to->toDateString()])
                    ->when(! empty($classIds), fn ($query) => $query->whereIn('class_id', $classIds))
                    ->sum('amount');

                return [
                    'id' => $teacher->id,
                    'teacher_name' => $teacher->first_name.' '.$teacher->last_name,
                    'education_level' => $teacher->education_level,
                    'classes_count' => $classes->count(),
                    'students_count' => $studentsCount,
                    'teacher_due' => $teacherDue,
                    'teacher_paid' => $teacherPaid,
                    'teacher_remaining' => max($teacherDue - $teacherPaid, 0),
                ];
            })
            ->values();

        return [
            'filters' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'period_mode' => $request->string('period_mode')->toString() ?: 'season',
            ],
            'summary' => [
                'students' => $table->count(),
                'teachers' => $teachers->count(),
                'total_fees' => $totalFees,
                'paid_fees' => $paidFees,
                'remaining_fees' => max($totalFees - $paidFees, 0),
                'avg_attendance' => $avgAttendance,
            ],
            'table' => $table,
            'teachers' => $teachers,
            'charts' => [
                'feesStatus' => [
                    ['name' => 'Paid', 'value' => $paidFees],
                    ['name' => 'Unpaid', 'value' => max($totalFees - $paidFees, 0)],
                ],
                'attendance' => [
                    ['name' => 'Attendance', 'value' => $attendanceBuckets->sum('attendance')],
                    ['name' => 'Absence', 'value' => $attendanceBuckets->sum('absence')],
                ],
                'studentsStatus' => [
                    ['name' => 'Active', 'value' => Student::query()->where('status', 'active')->count()],
                    ['name' => 'Inactive', 'value' => Student::query()->where('status', 'inactive')->count()],
                ],
                'registrations' => $registrations,
                'attendanceComparison' => $attendanceBuckets,
                'feesComparison' => $paymentsBuckets,
            ],
            'classes' => SchoolClass::query()
                ->select('id', 'subject', 'education_level', 'academic_year', 'status')
                ->orderBy('subject')
                ->get(),
        ];
    }

    private function resolveDateRange(Request $request): array
    {
        $mode = $request->string('period_mode')->toString() ?: 'season';
        if ($mode === 'custom') {
            $from = Carbon::parse($request->string('date_from')->toString() ?: now()->subMonth()->toDateString())->startOfDay();
            $to = Carbon::parse($request->string('date_to')->toString() ?: now()->toDateString())->endOfDay();
            if ($from->greaterThan($to)) {
                [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
            }

            return [$from, $to];
        }

        $year = now()->month >= 9 ? now()->year : now()->year - 1;
        $from = Carbon::create($year, 9, 1)->startOfDay();
        $to = Carbon::create($year + 1, 6, 30)->endOfDay();

        return [$from, $to];
    }

    private function buildPeriodBuckets(Carbon $from, Carbon $to): Collection
    {
        $weekly = $from->diffInDays($to) < 60;
        $buckets = collect();

        if ($weekly) {
            $cursor = $from->copy()->startOfWeek();
            $index = 1;
            while ($cursor->lessThanOrEqualTo($to)) {
                $end = $cursor->copy()->endOfWeek();
                $buckets->push([
                    'label' => 'W'.$index,
                    'from' => $cursor->copy()->max($from)->toDateString(),
                    'to' => $end->copy()->min($to)->toDateString(),
                ]);
                $cursor->addWeek();
                $index++;
            }

            return $buckets;
        }

        $cursor = $from->copy()->startOfMonth();
        while ($cursor->lessThanOrEqualTo($to)) {
            $end = $cursor->copy()->endOfMonth();
            $buckets->push([
                'label' => $cursor->format('M Y'),
                'from' => $cursor->copy()->max($from)->toDateString(),
                'to' => $end->copy()->min($to)->toDateString(),
            ]);
            $cursor->addMonth();
        }

        return $buckets;
    }

    private function paginateCollection(Collection $rows, Request $request): array
    {
        if ($request->boolean('all')) {
            return [
                'data' => $rows->values(),
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => $rows->count(),
                    'total' => $rows->count(),
                ],
            ];
        }

        $allowed = [10, 20, 50, 100];
        $perPage = (int) $request->integer('per_page', 10);
        if (! in_array($perPage, $allowed, true)) {
            $perPage = 10;
        }

        $page = max((int) $request->integer('page', 1), 1);
        $paginator = new LengthAwarePaginator(
            $rows->forPage($page, $perPage)->values(),
            $rows->count(),
            $perPage,
            $page
        );

        return [
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }
}
