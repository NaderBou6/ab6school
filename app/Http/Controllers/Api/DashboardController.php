<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Classroom;
use App\Models\Payment;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Teacher;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class DashboardController extends Controller
{
    public function index(Request $request)
    {
        return response()->json(match ($request->user()->role) {
            'admin' => $this->adminData(),
            'teacher' => $this->teacherData($request->user()->teacher?->id),
            default => $this->studentData($request->user()->student?->id),
        });
    }

    private function adminData(): array
    {
        $paidFees = Payment::query()->where('payment_type', 'student_fee')->sum('amount');
        $attendancePresent = Attendance::query()->where('status', 'attended')->count();
        $attendanceAbsent = Attendance::query()->where('status', 'absent')->count();
        $activeStudents = Student::query()->where('status', 'active')->count();
        $inactiveStudents = Student::query()->where('status', 'inactive')->count();

        return [
            'stats' => [
                'students' => Student::count(),
                'teachers' => Teacher::count(),
                'classes' => SchoolClass::count(),
                'classrooms' => Classroom::count(),
            ],
            'charts' => [
                'feesStatus' => [
                    ['name' => 'Paid', 'value' => $paidFees],
                    ['name' => 'Unpaid', 'value' => max(Student::count() * 200 - $paidFees, 0)],
                ],
                'attendance' => [
                    ['name' => 'Attendance', 'value' => $attendancePresent],
                    ['name' => 'Absence', 'value' => $attendanceAbsent],
                ],
                'studentsStatus' => [
                    ['name' => 'Active', 'value' => $activeStudents],
                    ['name' => 'Inactive', 'value' => $inactiveStudents],
                ],
                'registrations' => collect(range(0, 5))->map(function (int $offset) {
                    $date = Carbon::now()->subMonths(5 - $offset);

                    return [
                        'label' => $date->format('M'),
                        'value' => Student::query()
                            ->whereYear('registered_at', $date->year)
                            ->whereMonth('registered_at', $date->month)
                            ->count(),
                    ];
                })->values(),
                'attendanceComparison' => collect(range(0, 3))->map(function (int $offset) {
                    $start = Carbon::now()->subWeeks(3 - $offset)->startOfWeek();
                    $end = $start->copy()->endOfWeek();

                    return [
                        'label' => 'W'.($offset + 1),
                        'attendance' => Attendance::query()->whereBetween('created_at', [$start, $end])->where('status', 'attended')->count(),
                        'absence' => Attendance::query()->whereBetween('created_at', [$start, $end])->where('status', 'absent')->count(),
                    ];
                })->values(),
                'feesComparison' => collect(range(0, 3))->map(function (int $offset) {
                    $start = Carbon::now()->subWeeks(3 - $offset)->startOfWeek();
                    $end = $start->copy()->endOfWeek();
                    $paid = Payment::query()->whereBetween('paid_at', [$start, $end])->where('payment_type', 'student_fee')->sum('amount');

                    return [
                        'label' => 'W'.($offset + 1),
                        'paid' => $paid,
                        'unpaid' => max(400 - $paid, 0),
                    ];
                })->values(),
            ],
        ];
    }

    private function teacherData(?int $teacherId): array
    {
        $classes = SchoolClass::query()->where('teacher_id', $teacherId);
        $classIds = (clone $classes)->pluck('id');
        $studentIds = (clone $classes)->with('enrollments')->get()->pluck('enrollments.*.student_id')->flatten()->unique();
        $paidStudentFees = Payment::query()->whereIn('class_id', $classIds)->where('payment_type', 'student_fee')->sum('amount');
        $generatedStudentFees = Attendance::query()
            ->whereHas('session', fn ($query) => $query->whereIn('class_id', $classIds))
            ->sum('fee_amount');
        $teacherPaid = Payment::query()->where('teacher_id', $teacherId)->where('payment_type', 'teacher_payout')->sum('amount');
        $teacherDueDynamic = Payment::query()->where('teacher_id', $teacherId)->where('payment_type', 'teacher_due')->sum('amount');
        $teacherDueLegacy = (clone $classes)->sum('teacher_monthly_rate') + ((clone $classes)->sum('teacher_session_rate') * 4);
        $teacherDue = $teacherDueDynamic > 0 ? $teacherDueDynamic : $teacherDueLegacy;

        return [
            'stats' => [
                'classes' => $classes->count(),
                'students' => $studentIds->count(),
                'paidStudentFees' => $paidStudentFees,
                'pendingStudentFees' => max($generatedStudentFees - $paidStudentFees, 0),
                'paymentsSent' => $teacherPaid,
                'remainingBalance' => max($teacherDue - $teacherPaid, 0),
            ],
        ];
    }

    private function studentData(?int $studentId): array
    {
        $classes = SchoolClass::query()->whereHas('enrollments', fn ($query) => $query->where('student_id', $studentId))->with('units.subunits.sections.lessons', 'units.subunits.sections.exercises')->get();
        $paid = Payment::query()->where('student_id', $studentId)->where('payment_type', 'student_fee')->sum('amount');
        $due = Attendance::query()->where('student_id', $studentId)->sum('fee_amount');

        return [
            'stats' => [
                'enrolledClasses' => $classes->count(),
                'paidFees' => $paid,
                'remainingFees' => max($due - $paid, 0),
            ],
            'notifications' => $classes->flatMap(function ($class) {
                return $class->units->flatMap(function ($unit) use ($class) {
                    return $unit->subunits->flatMap(function ($subunit) use ($class, $unit) {
                        return $subunit->sections->flatMap(function ($section) use ($class, $unit) {
                            return $section->lessons->map(fn ($lesson) => [
                                'type' => 'lesson',
                                'title' => $lesson->title,
                                'class' => $class->subject,
                                'class_id' => $class->id,
                                'unit_id' => $unit->id,
                                'section_id' => $section->id,
                                'content_id' => $lesson->id,
                            ])->concat($section->exercises->map(fn ($exercise) => [
                                'type' => 'exercise',
                                'title' => $exercise->title,
                                'class' => $class->subject,
                                'class_id' => $class->id,
                                'unit_id' => $unit->id,
                                'section_id' => $section->id,
                                'content_id' => $exercise->id,
                            ]));
                        });
                    });
                });
            })->take(6)->values(),
        ];
    }
}
