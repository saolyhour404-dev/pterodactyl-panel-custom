<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Application\Sso;

use Pterodactyl\Http\Requests\Api\Application\ApplicationApiRequest;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Services\Acl\Api\AdminAcl;

class SsoReadRequest extends ApplicationApiRequest
{
    protected ?string $resource = AdminAcl::RESOURCE_SERVERS;

    protected int $permission = AdminAcl::READ;

    public function authorize(): bool
    {
        if (! parent::authorize()) {
            return false;
        }

        $token = $this->user()?->currentAccessToken();

        if ($token instanceof ApiKey && $token->key_type === ApiKey::TYPE_APPLICATION) {
            return AdminAcl::check($token, AdminAcl::RESOURCE_NODES, AdminAcl::READ)
                && AdminAcl::check($token, AdminAcl::RESOURCE_EGGS, AdminAcl::READ);
        }

        return true;
    }
}
