<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Illuminate\Support\Facades\File;

/**
 * Files written here are served at /.well-known/acme-challenge/{token} for HTTP-01 validation.
 */
final class AcmeChallengeStore
{
    public function put(string $token, string $content): void
    {
        $path = $this->path($token);
        File::ensureDirectoryExists(dirname($path), 0755);
        file_put_contents($path, $content);
        @chmod($path, 0644);
    }

    public function get(string $token): ?string
    {
        if (preg_match('/^[A-Za-z0-9_-]{16,128}$/', $token) !== 1) {
            return null;
        }

        $path = $this->path($token);
        if (! is_file($path)) {
            return null;
        }

        $contents = file_get_contents($path);

        return $contents === false ? null : $contents;
    }

    public function delete(string $token): void
    {
        if (preg_match('/^[A-Za-z0-9_-]{16,128}$/', $token) !== 1) {
            return;
        }

        $path = $this->path($token);
        if (is_file($path)) {
            @unlink($path);
        }
    }

    private function path(string $token): string
    {
        return storage_path('app/private/acme/challenges/'.$token);
    }
}
