<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Nodes;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Crypt;
use Knuckles\Scribe\Attributes\Endpoint;
use Knuckles\Scribe\Attributes\Group;
use Knuckles\Scribe\Attributes\Response as ScribeResponse;
use Knuckles\Scribe\Attributes\Subgroup;
use Pterodactyl\Contracts\Api\CreatesApiKeys;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Nodes\DeployTokenRequest;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Models\Node;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use Pterodactyl\Services\Nodes\NodeDeployKey;
use UnexpectedValueException;

#[Group('Admin API', 'Root administrator endpoints for managing panel configuration and resources.')]
#[Subgroup('Nodes', 'Create, update, retrieve, and delete Wings nodes.')]
class DeployTokenController extends AdminApiController
{
    private const array DEPLOY_TOKEN_EXAMPLE = [
        'node' => 1,
        'token' => 'ptla_1234567890abcdef',
        'deploy_key' => 'ptdeploy_aHR0cHM6Ly9wYW5lbC5leGFtcGxlLmNvbQpwdGxhXzEyMzQ1Njc4OTBhYmNkZWY',
        'panel_url' => 'https://panel.example.com',
        'allow_insecure' => false,
        'name' => 'Node 1',
        'fqdn' => 'node.example.com',
        'scheme' => 'https',
        'daemon_port' => 8080,
        'sftp_port' => 2022,
        'daemon_base' => '/var/lib/pterodactyl/volumes',
        'behind_proxy' => false,
        'location_id' => 1,
    ];

    /**
     * Create node deployment token.
     */
    #[Endpoint('Create node deploy token', 'Creates or reuses an application API key that can deploy the specified node.')]
    #[ScribeResponse(self::DEPLOY_TOKEN_EXAMPLE, description: 'Deploy token returned.')]
    public function __invoke(DeployTokenRequest $request, CreatesApiKeys $keyCreator, Node $node): JsonResponse
    {
        $writable = [
            AdminAcl::RESOURCE_NODES,
            AdminAcl::RESOURCE_ALLOCATIONS,
            AdminAcl::RESOURCE_LOCATIONS,
        ];

        $permissions = [];
        foreach (AdminAcl::getResourceList() as $resource) {
            $permissions[AdminAcl::COLUMN_IDENTIFIER.$resource] = in_array($resource, $writable, true)
                ? AdminAcl::READ | AdminAcl::WRITE
                : AdminAcl::NONE;
        }

        $key = ApiKey::query()
            ->where('user_id', $request->user()->id)
            ->where('key_type', ApiKey::TYPE_APPLICATION)
            ->where($permissions)
            ->first();

        if (! $key) {
            $key = $keyCreator->create(ApiKey::TYPE_APPLICATION, [
                'user_id' => $request->user()->id,
                'memo' => 'Automatically generated node deployment key.',
                'allowed_ips' => [],
            ], $permissions);
        }

        Activity::event('admin:node.deploy-token')
            ->subject($node)
            ->property('name', $node->name)
            ->log();

        $token = Crypt::decrypt($key->token);
        throw_unless(is_string($token), UnexpectedValueException::class, 'The decrypted API key must be a string.');

        $apiKey = $key->identifier.$token;
        $panelUrl = mb_rtrim(config()->string('app.url'), '/');

        return new JsonResponse([
            'node' => $node->id,
            'token' => $apiKey,
            'deploy_key' => NodeDeployKey::encode($panelUrl, $apiKey),
            'panel_url' => $panelUrl,
            'allow_insecure' => config('app.debug'),
            'name' => $node->name,
            'fqdn' => $node->fqdn,
            'scheme' => $node->scheme,
            'daemon_port' => $node->daemonListen,
            'sftp_port' => $node->daemonSFTP,
            'daemon_base' => $node->daemonBase,
            'behind_proxy' => (bool) $node->behind_proxy,
            'location_id' => $node->location_id,
        ]);
    }
}
