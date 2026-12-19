<?php

declare(strict_types=1);

namespace Pterodactyl\Services\GitHub;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Exceptions\DisplayException;
use Throwable;

/**
 * Minimal GitHub REST API client used by the push-to-deploy integration.
 */
final readonly class GitHubClient
{
    public const string API_BASE = 'https://api.github.com';

    /**
     * @return array{full_name: string, default_branch: string, private: bool, html_url: string, permissions: array<string, mixed>}
     */
    public function repository(string $repository, ?string $token = null): array
    {
        $response = $this->send($token, 'get', '/repos/'.$repository);
        $data = $this->decodeRepository($response, $repository);
        $permissions = $data['permissions'] ?? [];

        return [
            'full_name' => $data['full_name'],
            'default_branch' => $data['default_branch'],
            'private' => $data['private'],
            'html_url' => $data['html_url'],
            'permissions' => is_array($permissions) ? $permissions : [],
        ];
    }

    /**
     * Ensure the repository has a push webhook pointing at the given URL and return its id.
     */
    public function ensureWebhook(string $repository, ?string $token, string $url, string $secret, ?int $existingHookId = null): int
    {
        if ($token === null || $token === '') {
            throw new DisplayException('A GitHub access token is required to create the webhook automatically.');
        }

        if ($existingHookId !== null) {
            $response = $this->send($token, 'patch', "/repos/{$repository}/hooks/{$existingHookId}", [
                'active' => true,
                'events' => ['push'],
                'config' => $this->webhookConfig($url, $secret),
            ]);

            if ($response->successful()) {
                return $existingHookId;
            }

            if ($response->status() !== 404) {
                throw new DisplayException($this->webhookFailureMessage($response));
            }
        }

        $list = $this->send($token, 'get', "/repos/{$repository}/hooks", null, ['per_page' => 100]);
        if ($list->successful()) {
            $hooks = $list->json();
            if (is_array($hooks)) {
                foreach ($hooks as $hook) {
                    if (! is_array($hook) || ! is_numeric($hook['id'] ?? null)) {
                        continue;
                    }

                    $config = is_array($hook['config'] ?? null) ? $hook['config'] : [];
                    if (is_string($config['url'] ?? null) && $config['url'] === $url) {
                        $hookId = (int) $hook['id'];
                        $update = $this->send($token, 'patch', "/repos/{$repository}/hooks/{$hookId}", [
                            'active' => true,
                            'events' => ['push'],
                            'config' => $this->webhookConfig($url, $secret),
                        ]);

                        if ($update->successful()) {
                            return $hookId;
                        }

                        throw new DisplayException($this->webhookFailureMessage($update));
                    }
                }
            }
        }

        $response = $this->send($token, 'post', "/repos/{$repository}/hooks", [
            'name' => 'web',
            'active' => true,
            'events' => ['push'],
            'config' => $this->webhookConfig($url, $secret),
        ]);

        if (! $response->successful() || ! is_numeric($response->json('id'))) {
            throw new DisplayException($this->webhookFailureMessage($response));
        }

        return (int) $response->json('id');
    }

    /**
     * Best-effort webhook removal when a deployment is deleted or changed.
     */
    public function deleteWebhook(string $repository, ?string $token, int $hookId): void
    {
        if ($token === null || $token === '') {
            return;
        }

        try {
            $this->send($token, 'delete', "/repos/{$repository}/hooks/{$hookId}");
        } catch (Throwable) {
            // The deployment is already being removed; a stale webhook is harmless and
            // will be ignored once its key no longer resolves in the Panel.
        }
    }

    /**
     * Resolve the latest commit for a branch/ref.
     *
     * @return array{sha: string, message: string, author: string}
     */
    public function commit(string $repository, string $ref, ?string $token = null): array
    {
        $response = $this->send($token, 'get', "/repos/{$repository}/commits/".rawurlencode($ref));
        if (! $response->successful()) {
            throw new DisplayException($this->failureMessage($response, 'read the latest commit'));
        }

        $data = $response->json();
        if (! is_array($data) || ! is_string($data['sha'] ?? null)) {
            throw new DisplayException('GitHub returned an unexpected commit response.');
        }

        $commit = is_array($data['commit'] ?? null) ? $data['commit'] : [];
        $message = is_string($commit['message'] ?? null) ? $commit['message'] : '';
        $author = is_array($commit['author'] ?? null) ? $commit['author'] : [];
        $authorName = is_string($author['name'] ?? null) ? $author['name'] : null;
        $login = is_array($data['author'] ?? null) && is_string($data['author']['login'] ?? null) ? $data['author']['login'] : null;

        return [
            'sha' => $data['sha'],
            'message' => $message,
            'author' => $login ?? $authorName ?? 'GitHub',
        ];
    }

    /**
     * Download the zip archive for a commit/branch into the given file.
     */
    public function downloadArchive(string $repository, string $ref, ?string $token, string $destination): void
    {
        $url = self::API_BASE.'/repos/'.$repository.'/zipball/'.rawurlencode($ref);

        try {
            $response = $this->newRequest($token)->timeout(300)->get($url);
        } catch (ConnectionException $exception) {
            @unlink($destination);

            throw new DisplayException('Could not download the repository archive from GitHub. Check the Panel server connection and try again.', previous: $exception);
        }

        if (! $response->successful()) {
            @unlink($destination);

            throw new DisplayException($this->failureMessage($response, 'download the repository archive'));
        }

        $body = $response->body();
        if ($body === '' || file_put_contents($destination, $body) === false) {
            @unlink($destination);

            throw new DisplayException('GitHub returned an empty repository archive.');
        }
    }

    public function normalizeRepository(string $value): ?string
    {
        $value = mb_trim($value);
        $value = mb_rtrim($value, '/');

        if ($value === '') {
            return null;
        }

        $patterns = [
            '~^https?://(?:www\.)?github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$~i',
            '~^git@github\.com:([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?$~i',
            '~^([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?$~',
        ];

        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $value, $matches) === 1) {
                $owner = $matches[1];
                $repo = $matches[2];

                if (str_starts_with($owner, '.') || str_starts_with($repo, '.') || $repo === '' || $owner === '') {
                    return null;
                }

                return $owner.'/'.$repo;
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>|null  $body
     * @param  array<string, mixed>  $query
     */
    private function send(?string $token, string $method, string $path, ?array $body = null, array $query = []): Response
    {
        try {
            $request = $this->newRequest($token);
            $options = $query === [] ? [] : ['query' => $query];
            if ($body !== null) {
                $options['json'] = $body;
            }

            return $request->send($method, self::API_BASE.$path, $options);
        } catch (ConnectionException $exception) {
            throw new DisplayException('Could not reach the GitHub API. Check the Panel server connection and try again.', previous: $exception);
        }
    }

    private function newRequest(?string $token): PendingRequest
    {
        $request = Http::acceptJson()
            ->withHeaders([
                'Accept' => 'application/vnd.github+json',
                'X-GitHub-Api-Version' => '2022-11-28',
                'User-Agent' => 'Pterodactyl-Panel',
            ])
            ->timeout(30)
            ->connectTimeout(10);

        if ($token !== null && $token !== '') {
            $request = $request->withToken($token);
        }

        return $request;
    }

    /**
     * @return array{full_name: string, default_branch: string, private: bool, html_url: string}
     */
    private function decodeRepository(Response $response, string $repository): array
    {
        if (! $response->successful()) {
            throw new DisplayException($this->failureMessage($response, 'access the repository '.$repository));
        }

        $data = $response->json();
        if (! is_array($data)
            || ! is_string($data['full_name'] ?? null)
            || ! is_string($data['default_branch'] ?? null)
            || ! is_string($data['html_url'] ?? null)
            || ! is_bool($data['private'] ?? null)) {
            throw new DisplayException('GitHub returned an unexpected repository response.');
        }

        return [
            'full_name' => $data['full_name'],
            'default_branch' => $data['default_branch'],
            'private' => $data['private'],
            'html_url' => $data['html_url'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function webhookConfig(string $url, string $secret): array
    {
        return [
            'url' => $url,
            'content_type' => 'json',
            'secret' => $secret,
            'insecure_ssl' => '0',
        ];
    }

    private function webhookFailureMessage(Response $response): string
    {
        $detail = $this->githubMessage($response);
        $status = $response->status();

        if (in_array($status, [401, 403, 404], true)) {
            return sprintf(
                'GitHub could not create the webhook automatically (HTTP %d%s). The token needs "Webhooks: read and write" (fine-grained) or "admin:repo_hook" (classic) permission, or you can add the webhook manually using the URL and secret provided.',
                $status,
                $detail !== null ? ': '.$detail : ''
            );
        }

        return sprintf(
            'GitHub could not create the webhook automatically (HTTP %d%s). You can add it manually using the URL and secret provided.',
            $status,
            $detail !== null ? ': '.$detail : ''
        );
    }

    private function failureMessage(Response $response, string $action): string
    {
        $status = $response->status();
        $detail = $this->githubMessage($response);

        return match (true) {
            $status === 401 => 'GitHub rejected the access token (HTTP 401). Check that the token has not expired and has repository access.',
            $status === 403 && $detail !== null && str_contains(mb_strtolower($detail), 'rate limit') => 'GitHub API rate limit reached. Add a GitHub access token to the deployment or try again later.',
            $status === 404 && ($action === 'access the repository' || str_starts_with($action, 'access the repository')) => 'GitHub repository not found (HTTP 404). Check the repository name; private repositories require an access token with repository access.',
            $detail !== null && $detail !== '' => sprintf('GitHub could not %s (HTTP %d): %s', $action, $status, $detail),
            default => sprintf('GitHub could not %s (HTTP %d).', $action, $status),
        };
    }

    private function githubMessage(Response $response): ?string
    {
        try {
            $message = $response->json('message');
        } catch (Throwable) {
            return null;
        }

        return is_string($message) && $message !== '' ? $message : null;
    }
}
