<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Comment;
use App\Models\Lesson;
use Illuminate\Http\Request;

class CommentController extends Controller
{
    public function store(Request $request, Lesson $lesson)
    {
        $student = $request->user()->student;

        $comment = Comment::create([
            'lesson_id' => $lesson->id,
            'student_id' => $student->id,
            'content' => $request->validate(['content' => ['required', 'string']])['content'],
        ]);

        return response()->json($comment->load('student'), 201);
    }

    public function reply(Request $request, Comment $comment)
    {
        $student = $request->user()->student;

        $reply = Comment::create([
            'lesson_id' => $comment->lesson_id,
            'student_id' => $student->id,
            'parent_id' => $comment->id,
            'content' => $request->validate(['content' => ['required', 'string']])['content'],
        ]);

        return response()->json($reply->load('student'), 201);
    }
}
