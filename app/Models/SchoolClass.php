<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SchoolClass extends Model
{
    protected $table = 'classes';

    protected $fillable = [
        'teacher_id',
        'classroom_id',
        'subject',
        'education_level',
        'academic_year',
        'day',
        'time',
        'sessions_per_week',
        'sessions_per_month',
        'payment_method',
        'teacher_session_rate',
        'teacher_monthly_rate',
        'teacher_student_rate',
        'status',
    ];

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Teacher::class);
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class);
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class, 'class_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(Session::class, 'class_id');
    }

    public function units(): HasMany
    {
        return $this->hasMany(Unit::class, 'class_id')->orderBy('position');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'class_id');
    }
}
