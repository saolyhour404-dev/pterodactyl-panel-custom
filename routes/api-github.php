<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Pterodactyl\Http\Controllers\Api\GitHub\GitHubDeploymentController;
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
    Route::get('/deployments', [GitHubDeploymentController::class, 'index']);
    Route::post('/deployments', [GitHubDeploymentController::class, 'store']);
    Route::post('/deployments/{githubDeployment}', [GitHubDeploymentController::class, 'update']);
    Route::delete('/deployments/{githubDeployment}', [GitHubDeploymentController::class, 'delete']);
    Route::post('/deployments/{githubDeployment}/deploy', [GitHubDeploymentController::class, 'deploy']);
});
