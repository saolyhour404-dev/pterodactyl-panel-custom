<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Admin\Nodes;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Crypt;
use Pterodactyl\Contracts\Api\CreatesApiKeys;
use Pterodactyl\Http\Controllers\Api\Admin\AdminApiController;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use UnexpectedValueException;

class DeployKeyController extends AdminApiController
{
    private const string NODE_INSTALLER_URL = 'https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh';

    /**
     * Create or reuse an application API key that can create new nodes and return a
     * ready one-command installer (Panel URL and token already included).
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

        return new JsonResponse([
            'token' => $token,
            'panel_url' => $panelUrl,
            'allow_insecure' => (bool) config('app.debug'),
            'command' => sprintf(
                'curl -fsSL %s | sudo bash -s -- --panel-url %s --api-key %s',
                self::NODE_INSTALLER_URL,
                $panelUrl,
                $token,
            ),
        ]);
    }
}
