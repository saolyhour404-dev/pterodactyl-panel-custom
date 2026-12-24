<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Domains;

use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Services\Domains\AcmeChallengeStore;

class AcmeChallengeController extends Controller
{
    public function __invoke(string $token, AcmeChallengeStore $challenges): Response
    {
        $content = $challenges->get($token);
        if ($content === null) {
            abort(404);
        }

        return response($content, 200, [
            'Content-Type' => 'text/plain; charset=utf-8',
            'Cache-Control' => 'no-store',
        ]);
    }
}
