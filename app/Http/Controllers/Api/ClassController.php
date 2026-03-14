<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Enrollment;
use App\Models\Exercise;
use App\Models\Lesson;
use App\Models\Payment;
use App\Models\SchoolClass;
use App\Models\Session;
use Illuminate\Http\Request;

class ClassController extends Controller
{
    public function index(Request $request)
    {
        $query = SchoolClass::query()->with(['teacher.user', 'classroom', 'enrollments.student']);
        $user = $request->user();

        if ($user->role === 'teacher' && $user->teacher) {
            $query->where('teacher_id', $user->teacher->id);
        }

        if ($user->role === 'student' && $user->student) {
            $query->whereHas('enrollments', fn ($inner) => $inner->where('student_id', $user->student->id));
        }

        foreach (['education_level', 'academic_year', 'status'] as $filter) {
            if ($value = $request->string($filter)->toString()) {
                $query->where($filter, $value);
            }
        }

        if ($search = $request->string('search')->toString()) {
            $query->where('subject', 'like', "%{$search}%");
        }

        return response()->json($query->latest()->get());
    }

    public function store(Request $request)
    {
        $data = $this->validateClass($request);
        $data['sessions_per_month'] = $data['sessions_per_week'] * 4;

        return response()->json(SchoolClass::create($data)->load(['teacher.user', 'classroom']), 201);
    }

    public function show(SchoolClass $schoolClass)
    {
        $schoolClass->load([
            'teacher.user',
            'classroom',
            'enrollments.student.user',
            'sessions.attendance',
            'units.subunits.sections.lessons.comments.student',
            'units.subunits.sections.lessons.comments.replies.student',
            'units.subunits.sections.exercises',
            'payments',
        ]);

        $student = request()->user()?->student;
        $favoriteLessonIds = [];
        $favoriteExerciseIds = [];
        if ($student) {
            $favoriteLessonIds = $student->favorites()->whereNotNull('lesson_id')->pluck('lesson_id')->all();
            $favoriteExerciseIds = $student->favorites()->whereNotNull('exercise_id')->pluck('exercise_id')->all();
        }

        $schoolClass->units->each(function ($unit) use ($favoriteLessonIds, $favoriteExerciseIds) {
            $unit->subunits->each(function ($subunit) use ($favoriteLessonIds, $favoriteExerciseIds) {
                $subunit->sections->each(function ($section) use ($favoriteLessonIds, $favoriteExerciseIds) {
                    $section->lessons->each(fn ($lesson) => $lesson->setAttribute('is_favorite', in_array($lesson->id, $favoriteLessonIds, true)));
                    $section->exercises->each(fn ($exercise) => $exercise->setAttribute('is_favorite', in_array($exercise->id, $favoriteExerciseIds, true)));
                    $section->setAttribute('contents', $this->buildSectionContents($section));
                });
            });
        });

        return response()->json($schoolClass);
    }

    public function update(Request $request, SchoolClass $schoolClass)
    {
        $data = $this->validateClass($request);
        $data['sessions_per_month'] = $data['sessions_per_week'] * 4;
        $schoolClass->update($data);

        return response()->json($schoolClass->load(['teacher.user', 'classroom']));
    }

    public function destroy(SchoolClass $schoolClass)
    {
        $schoolClass->delete();

        return response()->json(status: 204);
    }

    public function addStudent(Request $request, SchoolClass $schoolClass)
    {
        $data = $request->validate([
            'student_id' => ['required', 'exists:students,id'],
            'payment_mode' => ['nullable', 'in:paid,free'],
            'monthly_fee' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        $paymentMode = $data['payment_mode'] ?? 'paid';
        $monthlyFee = $paymentMode === 'free' ? 0 : (float) ($data['monthly_fee'] ?? 0);

        $enrollment = Enrollment::updateOrCreate(
            ['student_id' => $data['student_id'], 'class_id' => $schoolClass->id],
            [
                'monthly_fee' => $monthlyFee,
                'status' => $data['status'] ?? 'active',
                'enrolled_at' => now()->toDateString(),
            ]
        );

        return response()->json($enrollment->load('student.user'), 201);
    }

    public function updateStudentPricing(Request $request, SchoolClass $schoolClass, Enrollment $enrollment)
    {
        if ((int) $enrollment->class_id !== (int) $schoolClass->id) {
            return response()->json(['message' => 'Enrollment does not belong to this class.'], 422);
        }

        $data = $request->validate([
            'payment_mode' => ['required', 'in:paid,free'],
            'monthly_fee' => ['nullable', 'numeric', 'min:0'],
        ]);

        $enrollment->update([
            'monthly_fee' => $data['payment_mode'] === 'free' ? 0 : (float) ($data['monthly_fee'] ?? 0),
        ]);

        return response()->json($enrollment->load('student.user'));
    }

    public function removeStudent(SchoolClass $schoolClass, Enrollment $enrollment)
    {
        if ((int) $enrollment->class_id !== (int) $schoolClass->id) {
            return response()->json(['message' => 'Enrollment does not belong to this class.'], 422);
        }

        $enrollment->delete();

        return response()->json(status: 204);
    }

    public function updateStudentStatus(Request $request, SchoolClass $schoolClass, Enrollment $enrollment)
    {
        if ((int) $enrollment->class_id !== (int) $schoolClass->id) {
            return response()->json(['message' => 'Enrollment does not belong to this class.'], 422);
        }

        $data = $request->validate([
            'status' => ['required', 'in:active,inactive'],
        ]);

        $enrollment->update([
            'status' => $data['status'],
        ]);

        return response()->json($enrollment->load('student.user'));
    }

    public function addSession(Request $request, SchoolClass $schoolClass)
    {
        $data = $request->validate([
            'session_date' => ['required', 'date'],
            'started_at' => ['nullable', 'date_format:H:i'],
            'ended_at' => ['nullable', 'date_format:H:i'],
            'topic' => ['nullable', 'string'],
        ]);

        $session = Session::create($data + ['class_id' => $schoolClass->id]);

        return response()->json($session, 201);
    }

    public function addSessionWithAttendance(Request $request, SchoolClass $schoolClass)
    {
        $data = $request->validate([
            'session_date' => ['required', 'date'],
            'started_at' => ['required', 'date_format:H:i'],
            'ended_at' => ['nullable', 'date_format:H:i'],
            'topic' => ['nullable', 'string'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.student_id' => ['required', 'exists:students,id'],
            'entries.*.status' => ['required', 'in:attended,absent'],
        ]);

        $schoolClass->load('enrollments');
        $sessionsPerMonth = max((int) ($schoolClass->sessions_per_month ?? 0), 1);
        $enrollmentsByStudent = $schoolClass->enrollments
            ->where('status', 'active')
            ->keyBy('student_id');

        foreach ($data['entries'] as $entry) {
            if (! $enrollmentsByStudent->has($entry['student_id'])) {
                return response()->json([
                    'message' => 'Student is not actively enrolled in this class.',
                    'errors' => ['student_id' => ['Student is not actively enrolled in this class.']],
                ], 422);
            }
        }

        $session = Session::create([
            'class_id' => $schoolClass->id,
            'session_date' => $data['session_date'],
            'started_at' => $data['started_at'],
            'ended_at' => $data['ended_at'] ?? null,
            'topic' => $data['topic'] ?? null,
        ]);

        $presentCount = 0;
        $absentCount = 0;
        $generatedByStudents = 0.0;

        foreach ($data['entries'] as $entry) {
            $enrollment = $enrollmentsByStudent->get($entry['student_id']);

            $feeAmount = 0.0;
            $paymentStatus = 'unpaid';
            if ($entry['status'] === 'attended') {
                $presentCount++;
                $monthlyFee = (float) $enrollment->monthly_fee;
                $feeAmount = $monthlyFee > 0 ? round($monthlyFee / $sessionsPerMonth, 2) : 0.0;
                $generatedByStudents += $feeAmount;
                $paymentStatus = $feeAmount > 0 ? 'unpaid' : 'paid';
            } else {
                $absentCount++;
            }

            Attendance::updateOrCreate(
                ['session_id' => $session->id, 'student_id' => $entry['student_id']],
                [
                    'status' => $entry['status'],
                    'payment_status' => $paymentStatus,
                    'fee_amount' => $feeAmount,
                    'amount_paid' => 0,
                ]
            );
        }

        $teacherPart = 0.0;
        if ($schoolClass->payment_method === 'payment_per_session') {
            $teacherPart = (float) ($schoolClass->teacher_session_rate ?? 0);
        } elseif ($schoolClass->payment_method === 'payment_per_month') {
            $teacherPart = round(((float) ($schoolClass->teacher_monthly_rate ?? 0)) / $sessionsPerMonth, 2);
        } elseif ($schoolClass->payment_method === 'payment_per_student_present') {
            $teacherPart = round($presentCount * ((float) ($schoolClass->teacher_student_rate ?? 0)), 2);
        }

        if ($schoolClass->teacher_id && $teacherPart > 0) {
            Payment::create([
                'teacher_id' => $schoolClass->teacher_id,
                'class_id' => $schoolClass->id,
                'payment_type' => 'teacher_due',
                'payment_method' => 'system',
                'amount' => $teacherPart,
                'paid_at' => $data['session_date'],
                'status' => 'pending',
                'notes' => 'Auto generated from attendance session #'.$session->id,
            ]);
        }

        return response()->json([
            'session' => $session->load('attendance.student'),
            'summary' => [
                'sessions_per_month' => $sessionsPerMonth,
                'present_count' => $presentCount,
                'absent_count' => $absentCount,
                'teacher_part' => $teacherPart,
                'generated_by_students' => round($generatedByStudents, 2),
            ],
        ], 201);
    }

    public function markAttendance(Request $request, Session $session)
    {
        $entries = $request->validate([
            'entries' => ['required', 'array'],
            'entries.*.student_id' => ['required', 'exists:students,id'],
            'entries.*.status' => ['required', 'in:attended,absent'],
            'entries.*.payment_status' => ['required', 'in:paid,unpaid'],
            'entries.*.fee_amount' => ['required', 'numeric', 'min:0'],
            'entries.*.amount_paid' => ['required', 'numeric', 'min:0'],
        ])['entries'];

        foreach ($entries as $entry) {
            Attendance::updateOrCreate(
                ['session_id' => $session->id, 'student_id' => $entry['student_id']],
                $entry
            );
        }

        return response()->json($session->load('attendance.student'));
    }

    public function registerPayment(Request $request, SchoolClass $schoolClass)
    {
        $this->authorizeTeacherForClass($request, $schoolClass);

        $data = $request->validate([
            'student_id' => ['nullable', 'exists:students,id'],
            'teacher_id' => ['nullable', 'exists:teachers,id'],
            'payment_type' => ['required', 'string'],
            'payment_method' => ['required', 'string'],
            'amount' => ['required', 'numeric', 'min:0'],
            'paid_at' => ['required', 'date'],
            'status' => ['required', 'in:paid,pending'],
            'notes' => ['nullable', 'string'],
        ]);

        if (($data['payment_type'] ?? null) === 'student_fee' && ! empty($data['student_id'])) {
            $isEnrolled = Enrollment::query()
                ->where('class_id', $schoolClass->id)
                ->where('student_id', $data['student_id'])
                ->exists();

            if (! $isEnrolled) {
                return response()->json([
                    'message' => 'Student is not enrolled in this class.',
                    'errors' => ['student_id' => ['Student is not enrolled in this class.']],
                ], 422);
            }
        }

        $payment = Payment::create($data + ['class_id' => $schoolClass->id]);

        return response()->json($payment, 201);
    }

    public function updatePayment(Request $request, SchoolClass $schoolClass, Payment $payment)
    {
        $this->authorizeTeacherForClass($request, $schoolClass);

        if ((int) $payment->class_id !== (int) $schoolClass->id) {
            return response()->json([
                'message' => 'Payment does not belong to this class.',
                'errors' => ['payment' => ['Payment does not belong to this class.']],
            ], 422);
        }

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0'],
            'paid_at' => ['required', 'date'],
            'status' => ['required', 'in:paid,pending'],
            'notes' => ['nullable', 'string'],
        ]);

        $payment->update($data);

        return response()->json($payment->fresh());
    }

    private function authorizeTeacherForClass(Request $request, SchoolClass $schoolClass): void
    {
        $user = $request->user();

        if ($user && $user->role === 'teacher' && (int) ($user->teacher?->id ?? 0) !== (int) $schoolClass->teacher_id) {
            abort(403, 'Unauthorized class access.');
        }
    }

    private function validateClass(Request $request): array
    {
        $data = $request->validate([
            'teacher_id' => ['required', 'exists:teachers,id'],
            'subject' => ['required', 'string', 'max:255'],
            'education_level' => ['required', 'string'],
            'academic_year' => ['required', 'string'],
            'classroom_id' => ['required', 'exists:classrooms,id'],
            'day' => ['required', 'string'],
            'time' => ['required', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'sessions_per_week' => ['required', 'integer', 'min:1'],
            'payment_method' => ['required', 'in:payment_per_session,payment_per_month,payment_per_student_present'],
            'teacher_session_rate' => ['nullable', 'numeric', 'min:0'],
            'teacher_monthly_rate' => ['nullable', 'numeric', 'min:0'],
            'teacher_student_rate' => ['nullable', 'numeric', 'min:0'],
            'status' => ['required', 'in:active,inactive'],
        ]);

        // Normalize to HH:MM:SS for MySQL TIME columns.
        if (isset($data['time']) && strlen($data['time']) === 5) {
            $data['time'] .= ':00';
        }

        // Keep only the selected payment amount to avoid stale values.
        $data['teacher_session_rate'] = $data['payment_method'] === 'payment_per_session' ? (float) ($data['teacher_session_rate'] ?? 0) : 0;
        $data['teacher_monthly_rate'] = $data['payment_method'] === 'payment_per_month' ? (float) ($data['teacher_monthly_rate'] ?? 0) : 0;
        $data['teacher_student_rate'] = $data['payment_method'] === 'payment_per_student_present' ? (float) ($data['teacher_student_rate'] ?? 0) : 0;

        return $data;
    }

    private function buildSectionContents($section): array
    {
        $rows = [];

        foreach ($section->lessons as $lesson) {
            $rows[] = [
                'id' => $lesson->id,
                'type' => 'lesson',
                'title' => $lesson->title,
                'description' => $lesson->text_content,
                'pdf_path' => $lesson->pdf_path,
                'youtube_url' => $lesson->youtube_url,
                'position' => (int) $lesson->position,
                'is_favorite' => (bool) ($lesson->is_favorite ?? false),
                'comments' => $lesson->comments ?? [],
            ];
        }

        foreach ($section->exercises as $exercise) {
            $rows[] = [
                'id' => $exercise->id,
                'type' => 'exercise',
                'title' => $exercise->title,
                'description' => $exercise->text_content,
                'pdf_path' => $exercise->pdf_path,
                'youtube_url' => $exercise->youtube_url,
                'solution_text' => $exercise->solution_text,
                'solution_pdf_path' => $exercise->solution_pdf_path,
                'solution_youtube_url' => $exercise->solution_youtube_url,
                'position' => (int) $exercise->position,
                'is_favorite' => (bool) ($exercise->is_favorite ?? false),
            ];
        }

        usort($rows, function ($a, $b) {
            if ($a['position'] === $b['position']) {
                return strcmp($a['type'], $b['type']);
            }

            return $a['position'] <=> $b['position'];
        });

        return $rows;
    }
}
