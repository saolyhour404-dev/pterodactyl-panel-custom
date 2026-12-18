<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Auth;

use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Contracts\Users\CompletesLogins;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\User;
use Symfony\Component\HttpKernel\Exception\HttpException;

class SsoLoginController extends Controller
{
    public function __invoke(Request $request, string $token, CompletesLogins $logins): RedirectResponse
    {
        $key = 'sso-login:'.hash('sha256', $token);
        $payload = Cache::pull($key);

        if (! is_array($payload) || ! isset($payload['user_id']) || ! is_numeric($payload['user_id'])) {
            throw new HttpException(403, 'This SSO login link is invalid or has expired.');
        }

        $user = User::query()->find((int) $payload['user_id']);
        if (! $user) {
            throw new HttpException(403, 'This SSO login link is invalid or has expired.');
        }

        $redirect = is_string($payload['redirect'] ?? null) ? $payload['redirect'] : '/';
        if (! str_starts_with($redirect, '/') || str_starts_with($redirect, '//')) {
            $redirect = '/';
        }

        $logins->establish($user);

        return redirect()->to($redirect);
    }
}
