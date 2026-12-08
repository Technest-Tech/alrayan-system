<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\HandleCors;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        then: function () {
            \Illuminate\Support\Facades\Route::middleware('api')
                ->prefix('api')
                ->group(base_path('routes/system.php'));
        },
    )
    ->withMiddleware(function (Middleware $middleware) {
        // Trust the nginx on this machine, and only it. Where the API runs behind
        // nginx as `artisan serve` (Azhary), every request reaches Laravel as
        // plain http from 127.0.0.1; trusting the local proxy makes the scheme
        // and client IP come from its X-Forwarded-* headers, so uploads get
        // https URLs and rate limits count each visitor rather than one shared
        // address. Under PHP-FPM (Zad) requests don't come from 127.0.0.1, so
        // nothing changes there.
        $middleware->trustProxies(at: ['127.0.0.1', '::1']);

        // Handle CORS for all requests
        $middleware->append(HandleCors::class);

        // Named rate limiters (configured in AppServiceProvider)
        $middleware->throttleApi();

        // Middleware aliases
        $middleware->alias([
            'turnstile'    => \App\Http\Middleware\VerifyTurnstileToken::class,
            'system.active'=> \App\Http\Middleware\System\EnsureSystemActive::class,
            'system.can'   => \App\Http\Middleware\System\EnsurePermission::class,
            'system.once'  => \App\Http\Middleware\System\PreventDuplicateSubmission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
