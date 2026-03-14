<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ClassController;
use App\Http\Controllers\Api\ClassroomController;
use App\Http\Controllers\Api\CommentController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\LearningContentController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\StudentController;
use App\Http\Controllers\Api\TeacherController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/change-password', [AuthController::class, 'changePassword']);
    Route::post('/profile/avatar', [AuthController::class, 'updateAvatar']);
    Route::get('/dashboard', [DashboardController::class, 'index']);

    Route::middleware('role:admin')->group(function () {
        Route::apiResource('students', StudentController::class);
        Route::apiResource('teachers', TeacherController::class);
        Route::post('/students/{student}/create-account', [StudentController::class, 'createAccount']);
        Route::post('/teachers/{teacher}/create-account', [TeacherController::class, 'createAccount']);
        Route::get('/teachers/{teacher}/financials', [TeacherController::class, 'financials']);
        Route::post('/teachers/{teacher}/classes/{schoolClass}/payouts', [TeacherController::class, 'addClassPayout']);
        Route::post('/teachers/{teacher}/payouts/{payment}', [TeacherController::class, 'updatePayout']);
        Route::apiResource('classrooms', ClassroomController::class);
        Route::apiResource('classes', ClassController::class)->except(['show']);
        Route::get('/reports/students', [ReportController::class, 'students']);
        Route::get('/reports/analytics', [ReportController::class, 'analytics']);
        Route::get('/reports/students/{student}', [ReportController::class, 'studentDetails']);
    });

    Route::get('/classes', [ClassController::class, 'index']);
    Route::get('/classes/{schoolClass}', [ClassController::class, 'show']);

    Route::middleware('role:teacher,admin')->group(function () {
        Route::post('/classes/{schoolClass}/students', [ClassController::class, 'addStudent']);
        Route::post('/classes/{schoolClass}/students/{enrollment}/pricing', [ClassController::class, 'updateStudentPricing']);
        Route::post('/classes/{schoolClass}/students/{enrollment}/remove', [ClassController::class, 'removeStudent']);
        Route::post('/classes/{schoolClass}/students/{enrollment}/status', [ClassController::class, 'updateStudentStatus']);
        Route::post('/classes/{schoolClass}/sessions', [ClassController::class, 'addSession']);
        Route::post('/classes/{schoolClass}/sessions/with-attendance', [ClassController::class, 'addSessionWithAttendance']);
        Route::post('/sessions/{session}/attendance', [ClassController::class, 'markAttendance']);
        Route::post('/classes/{schoolClass}/payments', [ClassController::class, 'registerPayment']);
        Route::post('/classes/{schoolClass}/payments/{payment}', [ClassController::class, 'updatePayment']);

        Route::get('/classes/{schoolClass}/content', [LearningContentController::class, 'show']);
        Route::post('/classes/{schoolClass}/units', [LearningContentController::class, 'storeUnit']);
        Route::post('/classes/{schoolClass}/units/reorder', [LearningContentController::class, 'reorderUnits']);
        Route::post('/units/{unit}/update', [LearningContentController::class, 'updateUnit']);
        Route::post('/units/{unit}/delete', [LearningContentController::class, 'deleteUnit']);
        Route::post('/units/{unit}/subunits', [LearningContentController::class, 'storeSubunit']);
        Route::post('/subunits/{subunit}/update', [LearningContentController::class, 'updateSubunit']);
        Route::post('/subunits/{subunit}/delete', [LearningContentController::class, 'deleteSubunit']);
        Route::post('/subunits/{subunit}/sections', [LearningContentController::class, 'storeSection']);
        Route::post('/lessons/{lesson}/update', [LearningContentController::class, 'updateLesson']);
        Route::post('/lessons/{lesson}/delete', [LearningContentController::class, 'deleteLesson']);
        Route::post('/sections/{section}/lessons', [LearningContentController::class, 'storeLesson']);
        Route::post('/sections/{section}/exercises', [LearningContentController::class, 'storeExercise']);
        Route::post('/exercises/{exercise}/update', [LearningContentController::class, 'updateExercise']);
        Route::post('/exercises/{exercise}/delete', [LearningContentController::class, 'deleteExercise']);
        Route::post('/sections/{section}/update', [LearningContentController::class, 'updateSection']);
        Route::post('/sections/{section}/delete', [LearningContentController::class, 'deleteSection']);
        Route::post('/sections/{section}/contents/reorder', [LearningContentController::class, 'reorderContents']);
    });

    Route::middleware('role:student')->group(function () {
        Route::post('/lessons/{lesson}/comments', [CommentController::class, 'store']);
        Route::post('/comments/{comment}/reply', [CommentController::class, 'reply']);
        Route::post('/favorites/toggle', [LearningContentController::class, 'toggleFavorite']);
        Route::get('/favorites', [LearningContentController::class, 'favorites']);
    });
});
