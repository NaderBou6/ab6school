<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Subunit extends Model
{
    protected $fillable = ['unit_id', 'title', 'position'];

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function sections(): HasMany
    {
        return $this->hasMany(UnitSection::class)->orderBy('position');
    }
}

