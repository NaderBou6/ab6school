<?php

namespace Database\Seeders;

use App\Models\Attendance;
use App\Models\Classroom;
use App\Models\Comment;
use App\Models\Enrollment;
use App\Models\Exercise;
use App\Models\Lesson;
use App\Models\Payment;
use App\Models\SchoolClass;
use App\Models\Session;
use App\Models\Student;
use App\Models\Teacher;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        Comment::query()->delete();
        Exercise::query()->delete();
        Lesson::query()->delete();
        Unit::query()->delete();
        Attendance::query()->delete();
        Session::query()->delete();
        Enrollment::query()->delete();
        Payment::query()->delete();
        SchoolClass::query()->delete();
        Classroom::query()->delete();
        Teacher::query()->delete();
        Student::query()->delete();
        User::query()->delete();

        User::create([
            'first_name' => 'Nadia',
            'last_name' => 'Admin',
            'name' => 'Nadia Admin',
            'email' => 'admin@academy.test',
            'password' => Hash::make('password'),
            'role' => 'admin',
            'status' => 'active',
            'locale' => 'fr',
        ]);

        $teachers = collect([
            ['Amine', 'Belaid', '1990-04-12', 'Middle school', '0611000001', 'Paris 12', 'active', 'teacher0@academy.test', 'fr'],
            ['Salma', 'Karim', '1988-08-24', 'High school', '0611000002', 'Lyon 3', 'active', 'teacher1@academy.test', 'ar'],
            ['Rachid', 'Benali', '1992-02-17', 'University', '0611000003', 'Marseille 8', 'inactive', 'teacher2@academy.test', 'fr'],
        ])->map(function (array $row) {
            [$firstName, $lastName, $birthDate, $level, $phone, $address, $status, $email, $locale] = $row;

            $user = User::create([
                'first_name' => $firstName,
                'last_name' => $lastName,
                'name' => "{$firstName} {$lastName}",
                'email' => $email,
                'password' => Hash::make('password'),
                'role' => 'teacher',
                'status' => $status,
                'locale' => $locale,
            ]);

            return Teacher::create([
                'user_id' => $user->id,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'birth_date' => $birthDate,
                'education_level' => $level,
                'phone' => $phone,
                'address' => $address,
                'status' => $status,
            ]);
        });

        $students = collect([
            ['Sara', 'Idrissi', '2013-05-11', 'Middle school', '2', '0622000001', 'Paris 15', 'active', '2026-01-10', 'student0@academy.test', 'fr'],
            ['Youssef', 'Alaoui', '2012-09-14', 'Middle school', '3', '0622000002', 'Paris 11', 'active', '2026-01-15', 'student1@academy.test', 'ar'],
            ['Lina', 'Bensalem', '2009-03-22', 'High school', '1', '0622000003', 'Lyon 6', 'active', '2026-02-02', 'student2@academy.test', 'fr'],
            ['Adam', 'Mekki', '2007-07-08', 'High school', '3', '0622000004', 'Lille 2', 'inactive', '2026-02-08', 'student3@academy.test', 'ar'],
            ['Meriem', 'Tahiri', '2004-11-30', 'University', '2', '0622000005', 'Marseille 5', 'active', '2026-02-18', 'student4@academy.test', 'fr'],
            ['Omar', 'Sbai', '2018-02-19', 'Primary', '4', '0622000006', 'Paris 20', 'active', '2026-02-27', 'student5@academy.test', 'fr'],
        ])->map(function (array $row) {
            [$firstName, $lastName, $birthDate, $level, $year, $phone, $address, $status, $registeredAt, $email, $locale] = $row;

            $user = User::create([
                'first_name' => $firstName,
                'last_name' => $lastName,
                'name' => "{$firstName} {$lastName}",
                'email' => $email,
                'password' => Hash::make('password'),
                'role' => 'student',
                'status' => $status,
                'locale' => $locale,
            ]);

            return Student::create([
                'user_id' => $user->id,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'birth_date' => $birthDate,
                'education_level' => $level,
                'academic_year' => $year,
                'phone' => $phone,
                'address' => $address,
                'status' => $status,
                'registered_at' => $registeredAt,
            ]);
        });

        $classrooms = collect([
            ['North Lab', 24, 1, 'active'],
            ['Blue Hall', 18, 2, 'active'],
            ['Sky Room', 28, 3, 'inactive'],
        ])->map(fn (array $row) => Classroom::create([
            'name' => $row[0],
            'capacity' => $row[1],
            'floor' => $row[2],
            'status' => $row[3],
        ]));

        $classes = collect([
            [
                'teacher_id' => $teachers[0]->id,
                'subject' => 'Mathematics',
                'education_level' => 'Middle school',
                'academic_year' => '2',
                'classroom_id' => $classrooms[0]->id,
                'day' => 'Monday',
                'time' => '17:00',
                'sessions_per_week' => 2,
                'sessions_per_month' => 8,
                'payment_method' => 'payment_per_session',
                'teacher_session_rate' => 28,
                'teacher_monthly_rate' => 0,
                'teacher_student_rate' => 0,
                'status' => 'active',
            ],
            [
                'teacher_id' => $teachers[1]->id,
                'subject' => 'Physics',
                'education_level' => 'High school',
                'academic_year' => '1',
                'classroom_id' => $classrooms[1]->id,
                'day' => 'Wednesday',
                'time' => '18:00',
                'sessions_per_week' => 3,
                'sessions_per_month' => 12,
                'payment_method' => 'payment_per_month',
                'teacher_session_rate' => 0,
                'teacher_monthly_rate' => 340,
                'teacher_student_rate' => 0,
                'status' => 'active',
            ],
            [
                'teacher_id' => $teachers[2]->id,
                'subject' => 'Algorithms',
                'education_level' => 'University',
                'academic_year' => '2',
                'classroom_id' => $classrooms[2]->id,
                'day' => 'Friday',
                'time' => '19:00',
                'sessions_per_week' => 1,
                'sessions_per_month' => 4,
                'payment_method' => 'payment_per_student_present',
                'teacher_session_rate' => 0,
                'teacher_monthly_rate' => 0,
                'teacher_student_rate' => 12,
                'status' => 'inactive',
            ],
        ])->map(fn (array $row) => SchoolClass::create($row));

        $enrollmentRows = [
            [$students[0], $classes[0], 180],
            [$students[1], $classes[0], 180],
            [$students[2], $classes[1], 240],
            [$students[3], $classes[1], 240],
            [$students[4], $classes[2], 320],
            [$students[5], $classes[0], 150],
        ];

        foreach ($enrollmentRows as [$student, $class, $monthlyFee]) {
            Enrollment::create([
                'student_id' => $student->id,
                'class_id' => $class->id,
                'monthly_fee' => $monthlyFee,
                'enrolled_at' => now()->subDays(rand(20, 60))->toDateString(),
                'status' => $student->status === 'inactive' ? 'inactive' : 'active',
            ]);
        }

        foreach ($classes as $classIndex => $class) {
            $units = collect([
                Unit::create(['class_id' => $class->id, 'title' => 'Unit 1', 'position' => 1]),
                Unit::create(['class_id' => $class->id, 'title' => 'Unit 2', 'position' => 2]),
            ]);

            foreach ($units as $unitIndex => $unit) {
                $lesson = Lesson::create([
                    'unit_id' => $unit->id,
                    'title' => 'Lesson '.($unitIndex + 1).' - '.$class->subject,
                    'pdf_path' => 'https://example.com/lesson.pdf',
                    'youtube_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                    'position' => 1,
                    'published_at' => now()->subDays(7 - $unitIndex),
                ]);

                Exercise::create([
                    'unit_id' => $unit->id,
                    'title' => 'Exercise '.($unitIndex + 1).' - '.$class->subject,
                    'pdf_path' => 'https://example.com/exercise.pdf',
                    'youtube_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                    'position' => 1,
                    'published_at' => now()->subDays(5 - $unitIndex),
                ]);

                if ($classIndex === 0 && $unitIndex === 0) {
                    $comment = Comment::create([
                        'lesson_id' => $lesson->id,
                        'student_id' => $students[0]->id,
                        'content' => 'This explanation was very clear.',
                    ]);

                    Comment::create([
                        'lesson_id' => $lesson->id,
                        'student_id' => $students[1]->id,
                        'parent_id' => $comment->id,
                        'content' => 'Agreed, especially the examples.',
                    ]);
                }
            }
        }

        foreach ($classes as $class) {
            for ($week = 0; $week < 4; $week++) {
                $session = Session::create([
                    'class_id' => $class->id,
                    'session_date' => Carbon::now()->subWeeks(4 - $week)->startOfWeek()->addDays($week)->toDateString(),
                    'started_at' => $class->time,
                    'ended_at' => Carbon::parse($class->time)->addMinutes(90)->format('H:i:s'),
                    'topic' => $class->subject.' topic '.($week + 1),
                ]);

                foreach ($class->enrollments()->get() as $offset => $enrollment) {
                    $attended = ($session->id + $offset) % 4 !== 0;
                    $feeAmount = round($enrollment->monthly_fee / max($class->sessions_per_month, 1), 2);
                    $amountPaid = $attended && ($session->id + $offset) % 3 !== 0 ? $feeAmount : 0;

                    Attendance::create([
                        'session_id' => $session->id,
                        'student_id' => $enrollment->student_id,
                        'status' => $attended ? 'attended' : 'absent',
                        'payment_status' => $amountPaid > 0 ? 'paid' : 'unpaid',
                        'fee_amount' => $feeAmount,
                        'amount_paid' => $amountPaid,
                    ]);
                }
            }
        }

        foreach (Enrollment::all() as $enrollment) {
            $paidAmount = Attendance::query()
                ->where('student_id', $enrollment->student_id)
                ->whereHas('session', fn ($query) => $query->where('class_id', $enrollment->class_id))
                ->sum('amount_paid');

            if ($paidAmount > 0) {
                Payment::create([
                    'student_id' => $enrollment->student_id,
                    'class_id' => $enrollment->class_id,
                    'payment_type' => 'student_fee',
                    'payment_method' => 'cash',
                    'amount' => $paidAmount,
                    'status' => 'paid',
                    'paid_at' => now()->subDays(rand(1, 20))->toDateString(),
                    'notes' => 'Imported from attendance ledger',
                ]);
            }
        }

        foreach ($teachers as $index => $teacher) {
            Payment::create([
                'teacher_id' => $teacher->id,
                'class_id' => $classes[min($index, $classes->count() - 1)]->id,
                'payment_type' => 'teacher_payout',
                'payment_method' => 'bank_transfer',
                'amount' => 220 + ($index * 80),
                'status' => 'paid',
                'paid_at' => now()->subDays(10 - $index)->toDateString(),
                'notes' => 'School payout batch #'.($index + 1),
            ]);
        }
    }
}
