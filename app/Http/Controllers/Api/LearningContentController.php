<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Exercise;
use App\Models\Favorite;
use App\Models\Lesson;
use App\Models\SchoolClass;
use App\Models\Subunit;
use App\Models\Unit;
use App\Models\UnitSection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class LearningContentController extends Controller
{
    public function show(SchoolClass $schoolClass)
    {
        $schoolClass->load([
            'units.subunits.sections.lessons.comments.student',
            'units.subunits.sections.lessons.comments.replies.student',
            'units.subunits.sections.exercises',
        ]);

        $student = request()->user()?->student;
        $favoriteLessonIds = $student ? $student->favorites()->whereNotNull('lesson_id')->pluck('lesson_id')->all() : [];
        $favoriteExerciseIds = $student ? $student->favorites()->whereNotNull('exercise_id')->pluck('exercise_id')->all() : [];

        $schoolClass->units->each(function ($unit) use ($favoriteLessonIds, $favoriteExerciseIds) {
            $unit->subunits->each(function ($subunit) use ($favoriteLessonIds, $favoriteExerciseIds) {
                $subunit->sections->each(function ($section) use ($favoriteLessonIds, $favoriteExerciseIds) {
                    $section->lessons->each(fn ($l) => $l->setAttribute('is_favorite', in_array($l->id, $favoriteLessonIds, true)));
                    $section->exercises->each(fn ($e) => $e->setAttribute('is_favorite', in_array($e->id, $favoriteExerciseIds, true)));
                    $section->setAttribute('contents', $this->buildSectionContents($section));
                });
            });
        });

        return response()->json($schoolClass);
    }

    public function storeUnit(Request $request, SchoolClass $schoolClass)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255']]);
        $position = ($schoolClass->units()->max('position') ?? 0) + 1;
        return response()->json(Unit::create($payload + ['class_id' => $schoolClass->id, 'position' => $position]), 201);
    }

    public function updateUnit(Request $request, Unit $unit)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255']]);
        $unit->update($payload);
        return response()->json($unit->fresh());
    }

    public function deleteUnit(Unit $unit) { $unit->delete(); return response()->json(['deleted' => true]); }

    public function storeSubunit(Request $request, Unit $unit)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255']]);
        $position = ($unit->subunits()->max('position') ?? 0) + 1;
        return response()->json(Subunit::create($payload + ['unit_id' => $unit->id, 'position' => $position]), 201);
    }

    public function updateSubunit(Request $request, Subunit $subunit)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255']]);
        $subunit->update($payload);
        return response()->json($subunit->fresh());
    }

    public function deleteSubunit(Subunit $subunit) { $subunit->delete(); return response()->json(['deleted' => true]); }

    public function storeSection(Request $request, Subunit $subunit)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255'], 'description' => ['nullable', 'string']]);
        return response()->json(UnitSection::create($payload + [
            'unit_id' => $subunit->unit_id,
            'subunit_id' => $subunit->id,
            'position' => ($subunit->sections()->max('position') ?? 0) + 1,
        ]), 201);
    }

    public function updateSection(Request $request, UnitSection $section)
    {
        $payload = $request->validate(['title' => ['required', 'string', 'max:255'], 'description' => ['nullable', 'string']]);
        $section->update($payload);
        return response()->json($section->fresh());
    }

    public function deleteSection(UnitSection $section) { $section->delete(); return response()->json(['deleted' => true]); }

    public function reorderUnits(Request $request, SchoolClass $schoolClass)
    {
        foreach ($request->validate(['units' => ['required', 'array'], 'units.*' => ['integer']])['units'] as $index => $unitId) {
            $schoolClass->units()->whereKey($unitId)->update(['position' => $index + 1]);
        }
        return response()->json($schoolClass->load('units'));
    }

    public function storeLesson(Request $request, UnitSection $section)
    {
        $request->validate(['pdf_file' => ['nullable', 'file', 'max:8192']]);
        $payload = [
            'title' => trim((string) $request->input('title', '')),
            'text_content' => $request->filled('text_content') ? (string) $request->input('text_content') : null,
            'youtube_url' => $request->filled('youtube_url') ? (string) $request->input('youtube_url') : null,
        ];
        if ($payload['title'] === '') $payload['title'] = $this->buildAutoTitle((string) ($payload['text_content'] ?? ''), 'Lesson');
        $payload['title'] = mb_substr($payload['title'], 0, 255);
        if (!empty($payload['youtube_url'])) {
            $url = trim((string) $payload['youtube_url']);
            if (!str_starts_with($url, 'http://') && !str_starts_with($url, 'https://')) $url = 'https://' . $url;
            $payload['youtube_url'] = filter_var($url, FILTER_VALIDATE_URL) ? $url : null;
        }
        if ($request->hasFile('pdf_file')) {
            $path = $request->file('pdf_file')->store('content-pdfs', 'public');
            $payload['pdf_path'] = Storage::disk('public')->url($path);
        }
        return response()->json(Lesson::create($payload + [
            'unit_id' => $section->unit_id, 'section_id' => $section->id, 'position' => $this->nextContentPosition($section), 'published_at' => now(),
        ]), 201);
    }

    public function updateLesson(Request $request, Lesson $lesson)
    {
        $payload = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'text_content' => ['nullable', 'string'],
            'pdf_file' => ['nullable', 'file', 'max:8192'],
            'youtube_url' => ['nullable', 'string', 'max:2048'],
            'clear_pdf' => ['nullable', 'boolean'],
            'clear_youtube' => ['nullable', 'boolean'],
        ]);
        if (!empty($payload['youtube_url'])) {
            $url = trim((string) $payload['youtube_url']);
            if (!str_starts_with($url, 'http://') && !str_starts_with($url, 'https://')) $url = 'https://' . $url;
            $payload['youtube_url'] = filter_var($url, FILTER_VALIDATE_URL) ? $url : null;
        }
        if (!empty($payload['clear_youtube'])) $payload['youtube_url'] = null;
        if ($request->hasFile('pdf_file')) {
            $path = $request->file('pdf_file')->store('content-pdfs', 'public');
            $payload['pdf_path'] = Storage::disk('public')->url($path);
        } elseif (!empty($payload['clear_pdf'])) {
            $payload['pdf_path'] = null;
        }
        unset($payload['pdf_file'], $payload['clear_pdf'], $payload['clear_youtube']);
        if (empty(trim((string) ($payload['title'] ?? '')))) $payload['title'] = $this->buildAutoTitle((string) ($payload['text_content'] ?? $lesson->text_content ?? ''), 'Lesson');
        $lesson->update($payload);
        return response()->json($lesson->fresh());
    }

    public function deleteLesson(Lesson $lesson) { $lesson->delete(); return response()->json(['deleted' => true]); }

    public function storeExercise(Request $request, UnitSection $section)
    {
        $request->validate(['pdf_file' => ['nullable', 'file', 'max:8192'], 'solution_pdf_file' => ['nullable', 'file', 'max:8192']]);
        $payload = [
            'title' => trim((string) $request->input('title', '')),
            'text_content' => $request->filled('text_content') ? (string) $request->input('text_content') : null,
            'solution_text' => $request->filled('solution_text') ? (string) $request->input('solution_text') : null,
            'solution_youtube_url' => $request->filled('solution_youtube_url') ? (string) $request->input('solution_youtube_url') : null,
        ];
        if ($payload['title'] === '') $payload['title'] = $this->buildAutoTitle((string) ($payload['text_content'] ?? ''), 'Exercise');
        $payload['title'] = mb_substr($payload['title'], 0, 255);
        if ($request->hasFile('pdf_file')) {
            $path = $request->file('pdf_file')->store('content-pdfs', 'public');
            $payload['pdf_path'] = Storage::disk('public')->url($path);
        }
        if (!empty($payload['solution_youtube_url'])) {
            $url = trim((string) $payload['solution_youtube_url']);
            if (!str_starts_with($url, 'http://') && !str_starts_with($url, 'https://')) $url = 'https://' . $url;
            $payload['solution_youtube_url'] = filter_var($url, FILTER_VALIDATE_URL) ? $url : null;
        }
        if ($request->hasFile('solution_pdf_file')) {
            $path = $request->file('solution_pdf_file')->store('content-pdfs', 'public');
            $payload['solution_pdf_path'] = Storage::disk('public')->url($path);
        }
        return response()->json(Exercise::create($payload + [
            'unit_id' => $section->unit_id, 'section_id' => $section->id, 'position' => $this->nextContentPosition($section), 'published_at' => now(),
        ]), 201);
    }

    public function updateExercise(Request $request, Exercise $exercise)
    {
        $payload = $request->validate([
            'title' => ['nullable', 'string', 'max:255'],
            'text_content' => ['nullable', 'string'],
            'solution_text' => ['nullable', 'string'],
            'pdf_file' => ['nullable', 'file', 'max:8192'],
            'solution_pdf_file' => ['nullable', 'file', 'max:8192'],
            'solution_youtube_url' => ['nullable', 'string', 'max:2048'],
            'clear_pdf' => ['nullable', 'boolean'],
            'clear_solution_pdf' => ['nullable', 'boolean'],
            'clear_solution_youtube' => ['nullable', 'boolean'],
        ]);
        if (!empty($payload['solution_youtube_url'])) {
            $url = trim((string) $payload['solution_youtube_url']);
            if (!str_starts_with($url, 'http://') && !str_starts_with($url, 'https://')) $url = 'https://' . $url;
            $payload['solution_youtube_url'] = filter_var($url, FILTER_VALIDATE_URL) ? $url : null;
        }
        $payload['youtube_url'] = null;
        if (!empty($payload['clear_solution_youtube'])) $payload['solution_youtube_url'] = null;
        if ($request->hasFile('pdf_file')) {
            $path = $request->file('pdf_file')->store('content-pdfs', 'public');
            $payload['pdf_path'] = Storage::disk('public')->url($path);
        } elseif (!empty($payload['clear_pdf'])) {
            $payload['pdf_path'] = null;
        }
        if ($request->hasFile('solution_pdf_file')) {
            $path = $request->file('solution_pdf_file')->store('content-pdfs', 'public');
            $payload['solution_pdf_path'] = Storage::disk('public')->url($path);
        } elseif (!empty($payload['clear_solution_pdf'])) {
            $payload['solution_pdf_path'] = null;
        }
        unset($payload['pdf_file'], $payload['solution_pdf_file'], $payload['clear_pdf'], $payload['clear_solution_pdf'], $payload['clear_solution_youtube']);
        if (empty(trim((string) ($payload['title'] ?? '')))) $payload['title'] = $this->buildAutoTitle((string) ($payload['text_content'] ?? $exercise->text_content ?? ''), 'Exercise');
        $exercise->update($payload);
        return response()->json($exercise->fresh());
    }

    public function deleteExercise(Exercise $exercise) { $exercise->delete(); return response()->json(['deleted' => true]); }

    public function reorderContents(Request $request, UnitSection $section)
    {
        $items = $request->validate(['items' => ['required', 'array', 'min:1'], 'items.*.type' => ['required', 'in:section,lesson,exercise'], 'items.*.id' => ['required', 'integer']])['items'];
        foreach ($items as $index => $item) {
            $position = $index + 1;
            if ($item['type'] === 'lesson') $section->lessons()->whereKey($item['id'])->update(['position' => $position]);
            if ($item['type'] === 'exercise') $section->exercises()->whereKey($item['id'])->update(['position' => $position]);
        }
        return response()->json($section->load(['lessons.comments.student', 'lessons.comments.replies.student', 'exercises']));
    }

    public function toggleFavorite(Request $request)
    {
        $data = $request->validate(['content_type' => ['required', 'in:lesson,exercise'], 'content_id' => ['required', 'integer']]);
        $student = $request->user()->student;
        if (!$student) return response()->json(['message' => 'Student profile not found.'], 422);

        $match = ['student_id' => $student->id];
        if ($data['content_type'] === 'lesson') { $match['lesson_id'] = $data['content_id']; $match['exercise_id'] = null; }
        else { $match['exercise_id'] = $data['content_id']; $match['lesson_id'] = null; }

        $existing = Favorite::query()->where($match)->first();
        if ($existing) { $existing->delete(); return response()->json(['favorited' => false]); }
        Favorite::create($match);
        return response()->json(['favorited' => true]);
    }

    public function favorites(Request $request)
    {
        $student = $request->user()->student;
        if (!$student) return response()->json([]);
        return response()->json(Favorite::query()->with(['lesson.unit.schoolClass', 'exercise.unit.schoolClass'])->where('student_id', $student->id)->latest()->get());
    }

    private function nextContentPosition(UnitSection $section): int
    {
        return max((int) ($section->lessons()->max('position') ?? 0), (int) ($section->exercises()->max('position') ?? 0)) + 1;
    }

    private function buildSectionContents(UnitSection $section): array
    {
        $rows = [];
        foreach ($section->lessons as $lesson) {
            $rows[] = ['id' => $lesson->id, 'type' => 'lesson', 'title' => $lesson->title, 'description' => $lesson->text_content, 'pdf_path' => $lesson->pdf_path, 'youtube_url' => $lesson->youtube_url, 'position' => (int) $lesson->position, 'is_favorite' => (bool) ($lesson->is_favorite ?? false), 'comments' => $lesson->comments ?? []];
        }
        foreach ($section->exercises as $exercise) {
            $rows[] = ['id' => $exercise->id, 'type' => 'exercise', 'title' => $exercise->title, 'description' => $exercise->text_content, 'pdf_path' => $exercise->pdf_path, 'youtube_url' => $exercise->youtube_url, 'solution_text' => $exercise->solution_text, 'solution_pdf_path' => $exercise->solution_pdf_path, 'solution_youtube_url' => $exercise->solution_youtube_url, 'position' => (int) $exercise->position, 'is_favorite' => (bool) ($exercise->is_favorite ?? false)];
        }
        usort($rows, fn ($a, $b) => $a['position'] === $b['position'] ? strcmp($a['type'], $b['type']) : $a['position'] <=> $b['position']);
        return $rows;
    }

    private function buildAutoTitle(string $text, string $fallback): string
    {
        $trimmed = trim($text);
        if ($trimmed === '') return $fallback;
        $short = mb_substr($trimmed, 0, 70);
        return trim($short) !== '' ? $short : $fallback;
    }
}
