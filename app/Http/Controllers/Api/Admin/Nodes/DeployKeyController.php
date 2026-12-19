<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Nodes;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Crypt;
use Pterodactyl\Contracts\Api\CreatesApiKeys;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Http\Requests\Api\Admin\Nodes\DeployKeyRequest;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use Pterodactyl\Services\Nodes\NodeDeployKey;
use UnexpectedValueException;

class DeployKeyController extends AdminApiController
{
    /**
     * Create or reuse an application API key that can create new nodes and return a
     * ready one-command installer. The deploy key embeds the Panel URL, so the
     * command only needs --api-key and no --panel-url flag.
     */
    public function __invoke(DeployKeyRequest $request, CreatesApiKeys $keyCreator): JsonResponse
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

        $user = $request->user();

        $key = ApiKey::query()
            ->where('user_id', $user->id)
            ->where('key_type', ApiKey::TYPE_APPLICATION)
            ->where($permissions)
            ->first();

        if (! $key) {
            $key = $keyCreator->create(ApiKey::TYPE_APPLICATION, [
                'user_id' => $user->id,
                'memo' => 'Automatically generated new node deployment key.',
                'allowed_ips' => [],
            ], $permissions);
        }

        $secret = Crypt::decrypt($key->token);
        throw_unless(is_string($secret), UnexpectedValueException::class, 'The decrypted API key must be a string.');

        $token = $key->identifier.$secret;
        $panelUrl = mb_rtrim(config()->string('app.url'), '/');
        $deployKey = NodeDeployKey::encode($panelUrl, $token);

        return new JsonResponse([
            'token' => $token,
            'deploy_key' => $deployKey,
            'panel_url' => $panelUrl,
            'allow_insecure' => (bool) config('app.debug'),
            'command' => NodeDeployKey::command($deployKey, (bool) config('app.debug')),
        ]);
    }
}
