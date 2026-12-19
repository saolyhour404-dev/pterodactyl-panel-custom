<?php

declare(strict_types=1);

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Models\GitHubDeploymentRun;

/**
 * @extends Factory<GitHubDeploymentRun>
 */
class GitHubDeploymentRunFactory extends Factory
{
    /**
     * @var string
     */
    protected $model = GitHubDeploymentRun::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'deployment_id' => GitHubDeployment::factory(),
            'status' => GitHubDeployment::STATUS_PENDING,
            'trigger' => GitHubDeployment::TRIGGER_MANUAL,
            'commit_sha' => null,
            'commit_message' => null,
            'pusher' => null,
            'error' => null,
            'restart_error' => null,
            'started_at' => null,
            'finished_at' => null,
        ];
    }
}
