<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class StudentController extends Controller
{
    public function index(Request $request)
    {
        $query = Student::query()->with('user');

        if ($search = $request->string('search')->toString()) {
            $query->where(function ($inner) use ($search) {
                $inner
                    ->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        foreach (['education_level', 'academic_year', 'status'] as $filter) {
            if ($value = $request->string($filter)->toString()) {
                $query->where($filter, $value);
            }
        }

        return response()->json($this->paginateQuery($query->latest(), $request));
    }

    public function store(Request $request)
    {
        $data = $this->validateStudent($request);
        $plainPassword = Str::random(10);
        $user = User::create([
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'name' => $data['first_name'].' '.$data['last_name'],
            'email' => $this->buildEmail($data['first_name'], $data['last_name']),
            'password' => Hash::make($plainPassword),
            'role' => 'student',
            'status' => $data['status'],
            'locale' => 'fr',
        ]);

        $student = Student::create($data + ['user_id' => $user->id, 'registered_at' => now()->toDateString()]);

        return response()->json([
            'student' => $student->load('user'),
            'credentials' => [
                'email' => $user->email,
                'password' => $plainPassword,
            ],
        ], 201);
    }

    public function show(Student $student)
    {
        return response()->json($student->load('user'));
    }

    public function createAccount(Student $student)
    {
        if ($student->user_id) {
            return response()->json([
                'message' => 'Student already has an account.',
                'errors' => ['user' => ['Student already has an account.']],
            ], 422);
        }

        $plainPassword = Str::random(10);
        $user = User::create([
            'first_name' => $student->first_name,
            'last_name' => $student->last_name,
            'name' => $student->first_name.' '.$student->last_name,
            'email' => $this->buildEmail($student->first_name, $student->last_name),
            'password' => Hash::make($plainPassword),
            'role' => 'student',
            'status' => $student->status,
            'locale' => 'fr',
        ]);

        $student->update(['user_id' => $user->id]);

        return response()->json([
            'student' => $student->load('user'),
            'credentials' => [
                'email' => $user->email,
                'password' => $plainPassword,
            ],
        ]);
    }

    public function update(Request $request, Student $student)
    {
        $data = $this->validateStudent($request);
        $student->update($data);
        $student->user?->update([
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'name' => $data['first_name'].' '.$data['last_name'],
            'status' => $data['status'],
        ]);

        return response()->json($student->load('user'));
    }

    public function destroy(Student $student)
    {
        $student->user?->delete();
        $student->delete();

        return response()->json(status: 204);
    }

    private function validateStudent(Request $request): array
    {
        return $request->validate([
            'first_name' => ['required', 'string', 'max:255'],
            'last_name' => ['required', 'string', 'max:255'],
            'birth_date' => ['required', 'date'],
            'education_level' => ['required', 'string'],
            'academic_year' => ['required', 'string'],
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
