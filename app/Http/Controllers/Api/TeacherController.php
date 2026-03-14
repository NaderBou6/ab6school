<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Payment;
use App\Models\SchoolClass;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class TeacherController extends Controller
{
    public function index(Request $request)
    {
        $query = Teacher::query()->with('user');

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($inner) use ($search) {
                $inner
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        foreach (['education_level', 'status'] as $filter) {
            if ($value = $request->string($filter)->toString()) {
                $query->where($filter, $value);
            }
        }

        return response()->json($this->paginateQuery($query->latest(), $request));
    }

    public function store(Request $request)
    {
        $data = $this->validateTeacher($request);
        $plainPassword = Str::random(10);
        $user = User::create([
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'name' => $data['first_name'].' '.$data['last_name'],
            'email' => $this->buildEmail($data['first_name'], $data['last_name']),
            'password' => Hash::make($plainPassword),
            'role' => 'teacher',
            'status' => $data['status'],
            'locale' => 'fr',
        ]);

        $teacher = Teacher::create($data + ['user_id' => $user->id]);

        return response()->json([
            'teacher' => $teacher->load('user'),
            'credentials' => [
                'email' => $user->email,
                'password' => $plainPassword,
            ],
        ], 201);
    }

    public function show(Teacher $teacher)
    {
        return response()->json($teacher->load('user'));
    }

    public function financials(Teacher $teacher)
    {
        $teacher->load(['classes.classroom']);
        $classIds = $teacher->classes->pluck('id');
        $dueRows = Payment::query()
            ->where('teacher_id', $teacher->id)
            ->where('payment_type', 'teacher_due')
            ->whereIn('class_id', $classIds)
            ->get()
            ->groupBy('class_id');
        $payoutRows = Payment::query()
            ->where('teacher_id', $teacher->id)
            ->where('payment_type', 'teacher_payout')
            ->whereIn('class_id', $classIds)
            ->orderByDesc('paid_at')
            ->get()
            ->groupBy('class_id');

        $classes = $teacher->classes->map(function (SchoolClass $class) use ($dueRows, $payoutRows) {
            $due = ($dueRows->get($class->id) ?? collect())->sum('amount');
            $paid = ($payoutRows->get($class->id) ?? collect())->sum('amount');
            $remaining = max($due - $paid, 0);

            return [
                'id' => $class->id,
                'subject' => $class->subject,
                'education_level' => $class->education_level,
                'academic_year' => $class->academic_year,
                'classroom' => $class->classroom?->name,
                'day' => $class->day,
                'time' => $class->time,
                'due' => $due,
                'paid' => $paid,
                'remaining' => $remaining,
                'payouts' => ($payoutRows->get($class->id) ?? collect())->map(function (Payment $payment) {
                    return [
                        'id' => $payment->id,
                        'amount' => $payment->amount,
                        'status' => $payment->status,
                        'paid_at' => optional($payment->paid_at)->toDateString(),
                        'notes' => $payment->notes,
                    ];
                })->values(),
            ];
        })->values();

        return response()->json([
            'teacher' => [
                'id' => $teacher->id,
                'name' => $teacher->first_name.' '.$teacher->last_name,
                'education_level' => $teacher->education_level,
            ],
            'summary' => [
                'classes' => $classes->count(),
                'due' => $classes->sum('due'),
                'paid' => $classes->sum('paid'),
                'remaining' => $classes->sum('remaining'),
            ],
            'classes' => $classes,
        ]);
    }

    public function createAccount(Teacher $teacher)
    {
        if ($teacher->user_id) {
            return response()->json([
                'message' => 'Teacher already has an account.',
                'errors' => ['user' => ['Teacher already has an account.']],
            ], 422);
        }

        $plainPassword = Str::random(10);
        $user = User::create([
            'first_name' => $teacher->first_name,
            'last_name' => $teacher->last_name,
            'name' => $teacher->first_name.' '.$teacher->last_name,
            'email' => $this->buildEmail($teacher->first_name, $teacher->last_name),
            'password' => Hash::make($plainPassword),
            'role' => 'teacher',
            'status' => $teacher->status,
            'locale' => 'fr',
        ]);

        $teacher->update(['user_id' => $user->id]);

        return response()->json([
            'teacher' => $teacher->load('user'),
            'credentials' => [
                'email' => $user->email,
                'password' => $plainPassword,
            ],
        ]);
    }

    public function update(Request $request, Teacher $teacher)
    {
        $data = $this->validateTeacher($request);
        $teacher->update($data);
        $teacher->user?->update([
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'name' => $data['first_name'].' '.$data['last_name'],
            'status' => $data['status'],
        ]);

        return response()->json($teacher->load('user'));
    }

    public function destroy(Teacher $teacher)
    {
        $teacher->user?->delete();
        $teacher->delete();

        return response()->json(status: 204);
    }

    public function addClassPayout(Request $request, Teacher $teacher, SchoolClass $schoolClass)
    {
        if ((int) $schoolClass->teacher_id !== (int) $teacher->id) {
            return response()->json([
                'message' => 'Class does not belong to this teacher.',
                'errors' => ['class_id' => ['Class does not belong to this teacher.']],
            ], 422);
        }

        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0'],
            'paid_at' => ['required', 'date'],
            'status' => ['required', 'in:paid,pending'],
            'notes' => ['nullable', 'string'],
        ]);

        $payment = Payment::create([
            'teacher_id' => $teacher->id,
            'class_id' => $schoolClass->id,
            'payment_type' => 'teacher_payout',
            'payment_method' => 'cash',
            'amount' => $data['amount'],
            'paid_at' => $data['paid_at'],
            'status' => $data['status'],
            'notes' => $data['notes'] ?? null,
        ]);

        return response()->json($payment, 201);
    }

    public function updatePayout(Request $request, Teacher $teacher, Payment $payment)
    {
        if ((int) $payment->teacher_id !== (int) $teacher->id || $payment->payment_type !== 'teacher_payout') {
            return response()->json([
                'message' => 'Payout does not belong to this teacher.',
                'errors' => ['payment' => ['Payout does not belong to this teacher.']],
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

    private function validateTeacher(Request $request): array
    {
        return $request->validate([
            'first_name' => ['required', 'string', 'max:255'],
            'last_name' => ['required', 'string', 'max:255'],
            'birth_date' => ['required', 'date'],
            'education_level' => ['required', 'string'],
            'subject' => ['nullable', 'string', 'max:255'],
            'phone' => ['required', 'string'],
            'address' => ['required', 'string'],
            'status' => ['required', 'in:active,inactive'],
        ]);
    }

    private function buildEmail(string $firstName, string $lastName): string
    {
        return Str::slug($firstName.'.'.$lastName).'+'.Str::lower(Str::random(4)).'@academy.test';
    }

    private function paginateQuery(Builder $query, Request $request): array
    {
        if ($request->boolean('all')) {
            $rows = $query->get()->values();

            return [
                'data' => $rows,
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

        $paginator = $query->paginate($perPage)->appends($request->query());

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
