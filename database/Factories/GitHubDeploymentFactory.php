<?php

declare(strict_types=1);

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Models\Server;

/**
 * @extends Factory<GitHubDeployment>
 */
class GitHubDeploymentFactory extends Factory
{
    /**
     * @var string
     */
    protected $model = GitHubDeployment::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'server_id' => Server::factory()->withRelationships(),
            'created_by' => null,
            'repository' => 'octocat/Hello-World',
            'branch' => 'main',
            'target_path' => '',
            'token' => null,
            'webhook_key' => Str::random(48),
            'webhook_secret' => Str::random(64),
            'webhook_id' => null,
            'webhook_error' => null,
            'auto_deploy' => true,
            'auto_restart' => false,
            'last_status' => null,
            'last_error' => null,
            'last_deployed_sha' => null,
            'last_deployed_at' => null,
        ];
    }
}
