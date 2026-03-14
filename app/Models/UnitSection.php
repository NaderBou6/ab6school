<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class UnitSection extends Model
{
    protected $fillable = ['unit_id', 'subunit_id', 'title', 'description', 'position'];

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function subunit(): BelongsTo
    {
        return $this->belongsTo(Subunit::class);
    }

    public function lessons(): HasMany
    {
        return $this->hasMany(Lesson::class, 'section_id')->orderBy('position');
    }

    public function exercises(): HasMany
    {
        return $this->hasMany(Exercise::class, 'section_id')->orderBy('position');
    }
}
