<?php

declare(strict_types=1);

namespace Pterodactyl\Actions\Sso;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Pterodactyl\Models\User;

final readonly class CreateSsoLoginLink
{
    private const string CACHE_PREFIX = 'sso-login:';

    /**
     * Create a single-use, short-lived browser login link for a Panel user.
     *
     * @return array{url: string, token: string, expires_at: string}
     */
    public function handle(User $user, ?string $redirect = '/', int $ttlMinutes = 10): array
    {
        $redirect = $this->safeRedirect($redirect);
        $token = Str::random(72);
        $expiresAt = now()->addMinutes($ttlMinutes);

        Cache::put(self::CACHE_PREFIX.hash('sha256', $token), [
            'user_id' => $user->id,
            'redirect' => $redirect,
        ], $expiresAt);

        $base = mb_rtrim(config()->string('app.url'), '/');

        return [
            'url' => $base.'/auth/sso/'.$token,
            'token' => $token,
            'expires_at' => $expiresAt->toAtomString(),
        ];
    }

    public function safeRedirect(?string $redirect): string
    {
        if (! is_string($redirect) || $redirect === '') {
            return '/';
        }

        if (! str_starts_with($redirect, '/') || str_starts_with($redirect, '//')) {
            return '/';
        }

        if (str_contains($redirect, "\r") || str_contains($redirect, "\n")) {
            return '/';
        }

        return $redirect;
    }
}
