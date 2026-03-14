<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Classroom extends Model
{
    protected $fillable = ['name', 'capacity', 'floor', 'status'];

    public function classes(): HasMany
    {
        return $this->hasMany(SchoolClass::class);
    }
}
