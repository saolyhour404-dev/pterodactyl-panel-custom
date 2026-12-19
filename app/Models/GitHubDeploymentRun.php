<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Carbon\CarbonImmutable;
use Database\Factories\GitHubDeploymentRunFactory;
use Illuminate\Database\Eloquent\Attributes\Guarded;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $deployment_id
 * @property string $status
 * @property string $trigger
 * @property string|null $commit_sha
 * @property string|null $commit_message
 * @property string|null $pusher
 * @property string|null $error
 * @property string|null $restart_error
 * @property CarbonImmutable|null $started_at
 * @property CarbonImmutable|null $finished_at
 * @property CarbonImmutable|null $created_at
 * @property-read GitHubDeployment $deployment
 */
#[Guarded(['id', 'created_at', 'updated_at'])]
#[RouteKey('id')]
class GitHubDeploymentRun extends Model
{
    /** @use HasFactory<GitHubDeploymentRunFactory> */
    use HasFactory;

    public const string RESOURCE_NAME = 'github_deployment_run';

    protected $table = 'github_deployment_runs';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'deployment_id' => 'int',
            'started_at' => 'immutable_datetime',
            'finished_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
            'updated_at' => 'immutable_datetime',
        ];
    }

    /**
     * @return BelongsTo<GitHubDeployment, $this>
     */
    public function deployment(): BelongsTo
    {
        return $this->belongsTo(GitHubDeployment::class, 'deployment_id');
    }
}
