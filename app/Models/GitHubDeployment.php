<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Database\Factories\GitHubDeploymentFactory;
use Illuminate\Database\Eloquent\Attributes\Guarded;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A linked GitHub repository that deploys pushed files into a server folder.
 *
 * @property int $id
 * @property int $server_id
 * @property int|null $created_by
 * @property string $repository
 * @property string $branch
 * @property string $target_path
 * @property string|null $token
 * @property string $webhook_key
 * @property string $webhook_secret
 * @property int|null $webhook_id
 * @property string|null $webhook_error
 * @property bool $auto_deploy
 * @property bool $auto_restart
 * @property string|null $last_status
 * @property string|null $last_error
 * @property string|null $last_deployed_sha
 * @property \Carbon\CarbonImmutable|null $last_deployed_at
 * @property-read Server $server
 * @property-read User|null $creator
 * @property-read \Illuminate\Database\Eloquent\Collection<int, GitHubDeploymentRun> $runs
 */
#[Guarded(['id', 'created_at', 'updated_at'])]
#[RouteKey('id')]
class GitHubDeployment extends Model
{
    /** @use HasFactory<GitHubDeploymentFactory> */
    use HasFactory;

    public const string RESOURCE_NAME = 'github_deployment';

    public const string STATUS_PENDING = 'pending';

    public const string STATUS_RUNNING = 'running';

    public const string STATUS_SUCCESS = 'success';

    public const string STATUS_FAILED = 'failed';

    public const string TRIGGER_WEBHOOK = 'webhook';

    public const string TRIGGER_MANUAL = 'manual';

    public const string TRIGGER_INITIAL = 'initial';

    protected $table = 'github_deployments';

    /** The token is encrypted and only ever exposed as has_token in API responses. */
    protected $hidden = ['token'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'server_id' => 'int',
            'created_by' => 'int',
            'token' => 'encrypted',
            'webhook_secret' => 'encrypted',
            'webhook_id' => 'int',
            'auto_deploy' => 'bool',
            'auto_restart' => 'bool',
            'last_deployed_at' => 'immutable_datetime',
        ];
    }

    /**
     * @return BelongsTo<Server, $this>
     */
    public function server(): BelongsTo
    {
        return $this->belongsTo(Server::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return HasMany<GitHubDeploymentRun, $this>
     */
    public function runs(): HasMany
    {
        return $this->hasMany(GitHubDeploymentRun::class, 'deployment_id')->orderByDesc('id');
    }

    public function webhookUrl(): string
    {
        return url('/api/github/webhook/'.$this->webhook_key);
    }
}
