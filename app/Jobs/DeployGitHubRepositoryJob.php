<?php

declare(strict_types=1);

namespace Pterodactyl\Jobs;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Pterodactyl\Services\GitHub\GitHubDeploymentService;
use RuntimeException;
use Throwable;

class DeployGitHubRepositoryJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 600;

    public int $tries = 1;

    public function __construct(public int $runId)
    {
        // The Panel's queue worker consumes the "standard" queue.
        $this->queue = 'standard';
    }

    public function handle(GitHubDeploymentService $service): void
    {
        $service->run($this->runId);
    }

    public function failed(?Throwable $exception = null): void
    {
        app(GitHubDeploymentService::class)->failRun(
            $this->runId,
            $exception ?? new RuntimeException('The GitHub deployment job failed.'),
        );
    }
}
