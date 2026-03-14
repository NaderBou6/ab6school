<!DOCTYPE html>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>AB6 Academy | AB6 ACADIMY</title>
        <meta name="description" content="AB6 Academy منصة تعليمية للطلاب والأساتذة. ابحث عن AB6 ACADIMY للوصول إلى موقعنا الرسمي.">
        <meta name="keywords" content="AB6 Academy, AB6 ACADIMY, منصة تعليمية, أكاديمية">
        <link rel="canonical" href="https://ab6school.fly.dev/">
        <meta property="og:title" content="AB6 Academy | AB6 ACADIMY">
        <meta property="og:description" content="منصة AB6 Academy التعليمية للطلاب والأساتذة. ابحث عن AB6 ACADIMY للوصول إلى موقعنا الرسمي.">
        <meta property="og:url" content="https://ab6school.fly.dev/">
        <meta property="og:type" content="website">
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">
        <link rel="shortcut icon" href="/favicon.svg">
        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=sora:400,500,600,700|ibm-plex-sans-arabic:400,500,600,700" rel="stylesheet" />
        @if (file_exists(public_path('build/manifest.json')) || file_exists(public_path('hot')))
            @viteReactRefresh
            @vite(['resources/css/app.css', 'resources/js/app.jsx'])
        @endif
    </head>
    <body>
        <div id="app"></div>
    </body>
    </html>
