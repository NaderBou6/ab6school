<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('subunits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('unit_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->unsignedInteger('position')->default(1);
            $table->timestamps();
        });

        Schema::table('unit_sections', function (Blueprint $table) {
            $table->foreignId('subunit_id')->nullable()->after('unit_id')->constrained()->nullOnDelete();
        });

        Schema::table('lessons', function (Blueprint $table) {
            $table->foreignId('section_id')->nullable()->after('unit_id')->constrained('unit_sections')->nullOnDelete();
            $table->text('text_content')->nullable()->after('title');
        });

        Schema::table('exercises', function (Blueprint $table) {
            $table->foreignId('section_id')->nullable()->after('unit_id')->constrained('unit_sections')->nullOnDelete();
            $table->text('text_content')->nullable()->after('title');
            $table->text('solution_text')->nullable()->after('text_content');
            $table->string('solution_pdf_path')->nullable()->after('pdf_path');
            $table->string('solution_youtube_url')->nullable()->after('youtube_url');
        });
    }

    public function down(): void
    {
        Schema::table('exercises', function (Blueprint $table) {
            $table->dropConstrainedForeignId('section_id');
            $table->dropColumn(['text_content', 'solution_text', 'solution_pdf_path', 'solution_youtube_url']);
        });

        Schema::table('lessons', function (Blueprint $table) {
            $table->dropConstrainedForeignId('section_id');
            $table->dropColumn('text_content');
        });

        Schema::table('unit_sections', function (Blueprint $table) {
            $table->dropConstrainedForeignId('subunit_id');
        });

        Schema::dropIfExists('subunits');
    }
};

