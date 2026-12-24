<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Pterodactyl\Http\Controllers\Api\Domains\CustomDomainController;
use Pterodactyl\Http\Middleware\Activity\ServerSubject;
use Pterodactyl\Http\Middleware\Api\Client\Server\AuthenticateServerAccess;
use Pterodactyl\Http\Middleware\Api\Client\Server\ResourceBelongsToServer;

Route::group([
    'prefix' => '/servers/{server}',
    'middleware' => [
        ServerSubject::class,
        AuthenticateServerAccess::class,
        ResourceBelongsToServer::class,
    ],
], function (): void {
    Route::get('/domains', [CustomDomainController::class, 'index']);
    Route::post('/domains', [CustomDomainController::class, 'store']);
    Route::delete('/domains/{customDomain}', [CustomDomainController::class, 'delete']);
    Route::post('/domains/{customDomain}/certificate/import', [CustomDomainController::class, 'importCertificate']);
    Route::post('/domains/{customDomain}/certificate/issue', [CustomDomainController::class, 'issueCertificate']);
    Route::get('/domains/{customDomain}/certificate', [CustomDomainController::class, 'certificate']);
    Route::delete('/domains/{customDomain}/certificate', [CustomDomainController::class, 'removeCertificate']);
});
