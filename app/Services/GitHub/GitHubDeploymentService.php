<?php

declare(strict_types=1);

namespace Pterodactyl\Services\GitHub;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Contracts\Servers\SendsServerPower;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Facades\Daemon;
use Pterodactyl\Jobs\DeployGitHubRepositoryJob;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Models\GitHubDeploymentRun;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use RuntimeException;
use Throwable;
use ZipArchive;

final readonly class GitHubDeploymentService
{
    public const int MAX_ARCHIVE_BYTES = 200 * 1024 * 1024;

    public function __construct(
        private GitHubClient $github,
        private SendsServerPower $power,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     * @return array{deployment: GitHubDeployment, run: GitHubDeploymentRun|null}
     */
    public function create(Server $server, User $creator, array $input): array
    {
        $repository = $this->normalizeRepositoryOrFail((string) ($input['repository'] ?? ''));
        $token = $this->normalizeToken($input['token'] ?? null);
        $info = $this->github->repository($repository, $token);
        $branch = $this->normalizeBranch($input['branch'] ?? null, $info['default_branch']);
        $targetPath = $this->normalizeTargetPath($input['target_path'] ?? null);

        $deployment = GitHubDeployment::query()->create([
            'server_id' => $server->id,
            'created_by' => $creator->id,
            'repository' => $info['full_name'],
            'branch' => $branch,
            'target_path' => $targetPath,
            'token' => $token,
            'webhook_key' => $this->uniqueWebhookKey(),
            'webhook_secret' => Str::random(64),
            'webhook_id' => null,
            'webhook_error' => null,
            'auto_deploy' => $this->toBool($input['auto_deploy'] ?? true, true),
            'auto_restart' => $this->toBool($input['auto_restart'] ?? true, true),
        ]);

        $this->configureWebhook($deployment);

        $run = null;
        if ($this->toBool($input['deploy_now'] ?? true, true)) {
            $run = $this->queueDeploy($deployment, GitHubDeployment::TRIGGER_INITIAL);
        }

        return [
            'deployment' => $deployment->refresh()->load('runs'),
            'run' => $run,
        ];
    }

    /**
     * @param  array<string, mixed>  $input
     */
    public function update(GitHubDeployment $deployment, array $input): GitHubDeployment
    {
        $oldRepository = $deployment->repository;
        $oldToken = $deployment->token;
        $oldWebhookId = $deployment->webhook_id;

        $removeToken = $this->toBool($input['remove_token'] ?? false, false);
        $tokenProvided = array_key_exists('token', $input) && is_string($input['token']) && mb_trim($input['token']) !== '';
        $newToken = $removeToken ? null : ($tokenProvided ? mb_trim((string) $input['token']) : $oldToken);

        $newRepository = array_key_exists('repository', $input)
            ? $this->normalizeRepositoryOrFail((string) $input['repository'])
            : $oldRepository;

        $repositoryChanged = mb_strtolower($newRepository) !== mb_strtolower($oldRepository);
        $tokenChanged = $newToken !== $oldToken;

        $info = null;
        if ($repositoryChanged || $tokenChanged) {
            $info = $this->github->repository($newRepository, $newToken);
            $newRepository = $info['full_name'];

            if ($oldWebhookId !== null) {
                $this->github->deleteWebhook($oldRepository, $oldToken, $oldWebhookId);
            }

            $deployment->webhook_id = null;
            $deployment->webhook_error = null;
        }

        if (array_key_exists('branch', $input) && is_string($input['branch']) && mb_trim($input['branch']) !== '') {
            $branch = $this->normalizeBranch($input['branch'], $deployment->branch);
        } elseif ($repositoryChanged) {
            $branch = $this->normalizeBranch(null, $info['default_branch'] ?? 'main');
        } else {
            $branch = $deployment->branch;
        }

        if (array_key_exists('target_path', $input)) {
            $targetPath = $this->normalizeTargetPath($input['target_path']);
        } else {
            $targetPath = $deployment->target_path;
        }

        $deployment->fill([
            'repository' => $newRepository,
            'branch' => $branch,
            'target_path' => $targetPath,
            'token' => $newToken,
            'auto_deploy' => array_key_exists('auto_deploy', $input) ? $this->toBool($input['auto_deploy'], $deployment->auto_deploy) : $deployment->auto_deploy,
            'auto_restart' => array_key_exists('auto_restart', $input) ? $this->toBool($input['auto_restart'], $deployment->auto_restart) : $deployment->auto_restart,
        ]);
        $deployment->save();

        if ($newToken !== null && ($repositoryChanged || $tokenChanged || $deployment->webhook_id === null)) {
            $this->configureWebhook($deployment);
        } elseif ($newToken === null) {
            $deployment->forceFill(['webhook_id' => null, 'webhook_error' => null])->save();
        }

        return $deployment->refresh()->load('runs');
    }

    public function delete(GitHubDeployment $deployment): void
    {
        if ($deployment->webhook_id !== null) {
            $this->github->deleteWebhook($deployment->repository, $deployment->token, $deployment->webhook_id);
        }

        $deployment->delete();
    }

    /**
     * Queue a deployment run and dispatch the background sync job.
     */
    public function queueDeploy(
        GitHubDeployment $deployment,
        string $trigger,
        ?string $commitSha = null,
        ?string $commitMessage = null,
        ?string $pusher = null,
    ): GitHubDeploymentRun {
        $run = $deployment->runs()->create([
            'status' => GitHubDeployment::STATUS_PENDING,
            'trigger' => $trigger,
            'commit_sha' => $commitSha !== null ? mb_substr($commitSha, 0, 64) : null,
            'commit_message' => $commitMessage,
            'pusher' => $pusher !== null ? mb_substr($pusher, 0, 191) : null,
        ]);

        $deployment->forceFill([
            'last_status' => GitHubDeployment::STATUS_PENDING,
            'last_error' => null,
        ])->save();

        try {
            DeployGitHubRepositoryJob::dispatch($run->id);
        } catch (Throwable $exception) {
            $this->failRun($run->id, $exception);

            throw $exception;
        }

        return $run->refresh();
    }

    /**
     * Execute a queued deployment run: download the repository archive, rewrite paths
     * for the target folder, upload it through Wings, extract, and optionally restart.
     */
    public function run(int $runId): void
    {
        $run = GitHubDeploymentRun::query()->with(['deployment.server.node'])->find($runId);
        if (! $run instanceof GitHubDeploymentRun) {
            return;
        }

        if (! in_array($run->status, [GitHubDeployment::STATUS_PENDING, GitHubDeployment::STATUS_RUNNING], true)) {
            return;
        }

        $deployment = $run->deployment;
        if (! $deployment instanceof GitHubDeployment) {
            return;
        }

        $server = $deployment->server;
        if (! $server instanceof Server) {
            $this->failRun($run->id, new RuntimeException('The server for this GitHub deployment no longer exists.'));

            return;
        }

        $run->forceFill([
            'status' => GitHubDeployment::STATUS_RUNNING,
            'started_at' => CarbonImmutable::now(),
            'finished_at' => null,
            'error' => null,
            'restart_error' => null,
        ])->save();
        $deployment->forceFill([
            'last_status' => GitHubDeployment::STATUS_RUNNING,
            'last_error' => null,
        ])->save();

        $sourceZip = null;
        $packedZip = null;

        try {
            $token = $deployment->token;
            $sha = $run->commit_sha;
            $message = $run->commit_message;
            $pusher = $run->pusher;

            if ($sha === null || $sha === '') {
                $commit = $this->github->commit($deployment->repository, $deployment->branch, $token);
                $sha = $commit['sha'];
                $message ??= $commit['message'];
                $pusher ??= $commit['author'];
                $run->forceFill([
                    'commit_sha' => $sha,
                    'commit_message' => $message,
                    'pusher' => $pusher,
                ])->save();
            }

            $workDir = storage_path('app/github-deployments');
            File::ensureDirectoryExists($workDir);
            $suffix = Str::lower(Str::random(10));
            $sourceZip = $workDir.'/source-'.$run->id.'-'.$suffix.'.zip';
            $packedZip = $workDir.'/deploy-'.$run->id.'-'.$suffix.'.zip';

            $this->github->downloadArchive($deployment->repository, $sha !== '' ? $sha : $deployment->branch, $token, $sourceZip);
            $fileCount = $this->packArchive($sourceZip, $packedZip, $deployment->target_path);
            if ($fileCount === 0) {
                throw new DisplayException('The repository archive did not contain any deployable files.');
            }

            $size = filesize($packedZip);
            if ($size === false || $size > self::MAX_ARCHIVE_BYTES) {
                throw new DisplayException('The repository archive is too large to deploy (limit 200 MB).');
            }

            $contents = file_get_contents($packedZip);
            if ($contents === false) {
                throw new RuntimeException('Could not read the prepared deployment archive.');
            }

            $archiveName = '.pterostack-deploy-'.$run->id.'-'.Str::lower(Str::random(8)).'.zip';
            $files = Daemon::server($server)->files();
            $files->putContent('/'.$archiveName, $contents, 600);

            try {
                $files->decompressFile('/', $archiveName);
            } finally {
                try {
                    $files->deleteFiles('/', [$archiveName]);
                } catch (Throwable) {
                    // Best-effort cleanup; a leftover archive is harmless and can be removed manually.
                }
            }

            $restartError = null;
            if ($deployment->auto_restart) {
                try {
                    $this->power->send($server, 'restart');
                } catch (Throwable $exception) {
                    $restartError = $this->errorMessage($exception);
                    report($exception);
                }
            }

            $finishedAt = CarbonImmutable::now();
            $run->forceFill([
                'status' => GitHubDeployment::STATUS_SUCCESS,
                'commit_sha' => $sha,
                'commit_message' => $message,
                'pusher' => $pusher,
                'error' => null,
                'restart_error' => $restartError,
                'finished_at' => $finishedAt,
            ])->save();
            $deployment->forceFill([
                'last_status' => GitHubDeployment::STATUS_SUCCESS,
                'last_error' => null,
                'last_deployed_sha' => $sha,
                'last_deployed_at' => $finishedAt,
            ])->save();
        } catch (Throwable $exception) {
            $error = $this->errorMessage($exception);
            $run->forceFill([
                'status' => GitHubDeployment::STATUS_FAILED,
                'error' => $error,
                'finished_at' => CarbonImmutable::now(),
            ])->save();
            $deployment->forceFill([
                'last_status' => GitHubDeployment::STATUS_FAILED,
                'last_error' => $error,
            ])->save();

            report($exception);
        } finally {
            if ($sourceZip !== null && is_file($sourceZip)) {
                @unlink($sourceZip);
            }

            if ($packedZip !== null && is_file($packedZip)) {
                @unlink($packedZip);
            }
        }
    }

    public function failRun(int $runId, Throwable $exception): void
    {
        $run = GitHubDeploymentRun::query()->with('deployment')->find($runId);
        if (! $run instanceof GitHubDeploymentRun) {
            return;
        }

        $error = $this->errorMessage($exception);
        $run->forceFill([
            'status' => GitHubDeployment::STATUS_FAILED,
            'error' => $run->error ?? $error,
            'finished_at' => $run->finished_at ?? CarbonImmutable::now(),
        ])->save();

        $run->deployment?->forceFill([
            'last_status' => GitHubDeployment::STATUS_FAILED,
            'last_error' => $error,
        ])->save();
    }

    public function normalizeRepository(string $value): string
    {
        return $this->normalizeRepositoryOrFail($value);
    }

    public function normalizeTargetPath(mixed $value): string
    {
        if (! is_string($value)) {
            return '';
        }

        $value = mb_trim($value);
        if ($value === '' || $value === '.' || $value === '/') {
            return '';
        }

        if (str_contains($value, '\\')) {
            throw ValidationException::withMessages(['target_path' => ['The target folder must use forward slashes.']]);
        }

        if (str_starts_with($value, '/')) {
            $value = mb_ltrim($value, '/');
        }
        $value = mb_rtrim($value, '/');

        if ($value === '') {
            return '';
        }

        $segments = explode('/', $value);
        foreach ($segments as $segment) {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                throw ValidationException::withMessages(['target_path' => ['The target folder cannot contain empty, "." or ".." segments.']]);
            }

            if (in_array($segment, ['.pterostack', '.git'], true)) {
                throw ValidationException::withMessages(['target_path' => ['The target folder cannot be inside .pterostack or .git.']]);
            }

            if (preg_match('/^[A-Za-z0-9._@+-]+$/', $segment) !== 1) {
                throw ValidationException::withMessages(['target_path' => ['The target folder may only contain letters, digits, dots, underscores, @, + and hyphens.']]);
            }
        }

        if (mb_strlen($value) > 191) {
            throw ValidationException::withMessages(['target_path' => ['The target folder may not be longer than 191 characters.']]);
        }

        return implode('/', $segments);
    }

    private function normalizeRepositoryOrFail(string $value): string
    {
        $repository = $this->github->normalizeRepository($value);
        if ($repository === null) {
            throw ValidationException::withMessages([
                'repository' => ['Enter a GitHub repository as owner/repo or a https://github.com/owner/repo URL.'],
            ]);
        }

        return $repository;
    }

    private function normalizeBranch(mixed $value, string $fallback): string
    {
        $branch = is_string($value) ? mb_trim($value) : '';
        if ($branch === '') {
            $branch = mb_trim($fallback);
        }

        if ($branch === '') {
            $branch = 'main';
        }

        if (mb_strlen($branch) > 191
            || preg_match('~^[A-Za-z0-9._/-]+$~', $branch) !== 1
            || str_starts_with($branch, '/')
            || str_ends_with($branch, '/')
            || str_contains($branch, '..')
            || str_contains($branch, '//')) {
            throw ValidationException::withMessages([
                'branch' => ['Enter a valid Git branch name (letters, digits, ., _, - and / only).'],
            ]);
        }

        return $branch;
    }

    private function normalizeToken(mixed $value): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $value = mb_trim($value);

        return $value === '' ? null : $value;
    }

    private function configureWebhook(GitHubDeployment $deployment): void
    {
        $token = $deployment->token;
        if ($token === null || $token === '') {
            $deployment->forceFill(['webhook_id' => null, 'webhook_error' => null])->save();

            return;
        }

        try {
            $hookId = $this->github->ensureWebhook(
                $deployment->repository,
                $token,
                $deployment->webhookUrl(),
                $deployment->webhook_secret,
                $deployment->webhook_id,
            );

            $deployment->forceFill(['webhook_id' => $hookId, 'webhook_error' => null])->save();
        } catch (Throwable $exception) {
            $deployment->forceFill(['webhook_id' => null, 'webhook_error' => $this->errorMessage($exception)])->save();
        }
    }

    private function uniqueWebhookKey(): string
    {
        do {
            $key = Str::random(48);
        } while (GitHubDeployment::query()->where('webhook_key', $key)->exists());

        return $key;
    }

    private function toBool(mixed $value, bool $default): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        if (is_scalar($value)) {
            $parsed = filter_var($value, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);

            return $parsed ?? $default;
        }

        return $default;
    }

    private function errorMessage(Throwable $exception): string
    {
        $message = mb_trim(strip_tags($exception->getMessage()));
        if ($message === '') {
            $message = $exception::class;
        }

        return mb_substr($message, 0, 2000);
    }

    /**
     * Rebuild the GitHub archive with its top-level directory removed and the target folder
     * prefixed onto every entry, while skipping runtime-managed files.
     */
    private function packArchive(string $sourceZip, string $destinationZip, string $targetPath): int
    {
        if (! class_exists(ZipArchive::class)) {
            throw new DisplayException('The PHP zip extension is required to deploy GitHub repositories.');
        }

        $source = new ZipArchive;
        if ($source->open($sourceZip) !== true) {
            throw new DisplayException('Could not open the repository archive downloaded from GitHub.');
        }

        $packed = new ZipArchive;
        if ($packed->open($destinationZip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            $source->close();

            throw new RuntimeException('Could not create the deployment archive.');
        }

        try {
            $prefix = '';
            $firstName = $source->getNameIndex(0);
            if (is_string($firstName)) {
                $firstName = str_replace('\\', '/', $firstName);
                $slash = mb_strpos($firstName, '/');
                if ($slash !== false) {
                    $prefix = mb_substr($firstName, 0, $slash + 1);
                }
            }

            $count = 0;
            for ($index = 0; $index < $source->numFiles; $index++) {
                $name = $source->getNameIndex($index);
                if (! is_string($name) || $name === '') {
                    continue;
                }

                $name = str_replace('\\', '/', $name);
                if (str_starts_with($name, '/') || str_contains($name, "\0")) {
                    continue;
                }

                if ($prefix !== '' && ! str_starts_with($name, $prefix)) {
                    continue;
                }

                $relative = $prefix !== '' ? mb_substr($name, mb_strlen($prefix)) : $name;
                $relative = mb_ltrim($relative, '/');
                if ($relative === '') {
                    continue;
                }

                $isDirectory = str_ends_with($relative, '/');
                $relative = mb_rtrim($relative, '/');
                $segments = explode('/', $relative);
                $safe = true;
                foreach ($segments as $segment) {
                    if ($segment === '' || $segment === '.' || $segment === '..') {
                        $safe = false;
                        break;
                    }
                }

                if (! $safe) {
                    continue;
                }

                if (in_array($segments[0], ['.git', '.pterostack'], true)) {
                    continue;
                }

                $relativeTarget = implode('/', $segments);
                $target = $targetPath === '' ? $relativeTarget : $targetPath.'/'.$relativeTarget;

                // Keep the server's generated .env and deploy tooling intact at the server root.
                if (! $isDirectory && ($target === '.env' || str_starts_with($target, '.pterostack/'))) {
                    continue;
                }

                $operations = 0;
                $attributes = 0;
                $hasAttributes = $source->getExternalAttributesIndex($index, $operations, $attributes);
                $unixMode = ($hasAttributes && $operations === ZipArchive::OPSYS_UNIX) ? (($attributes >> 16) & 0170000) : null;
                if ($unixMode === 0120000) {
                    // Skip symbolic links from the repository archive.
                    continue;
                }

                if ($isDirectory) {
                    $packed->addEmptyDir($target);
                    $count++;

                    continue;
                }

                $contents = $source->getFromIndex($index);
                if ($contents === false) {
                    continue;
                }

                $packed->addFromString($target, $contents);
                $count++;

                if ($hasAttributes && $operations === ZipArchive::OPSYS_UNIX) {
                    $permissions = ($attributes >> 16) & 0777;
                    if ($permissions !== 0) {
                        $packed->setExternalAttributesName($target, ZipArchive::OPSYS_UNIX, $permissions << 16);
                    }
                }
            }

            return $count;
        } finally {
            $source->close();
            $packed->close();
        }
    }
}
