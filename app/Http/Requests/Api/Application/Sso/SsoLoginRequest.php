<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Application\Sso;

use Pterodactyl\Http\Requests\Api\Application\ApplicationApiRequest;
use Pterodactyl\Services\Acl\Api\AdminAcl;

class SsoLoginRequest extends ApplicationApiRequest
{
    protected ?string $resource = AdminAcl::RESOURCE_USERS;

    protected int $permission = AdminAcl::WRITE;

    public function rules(): array
    {
        return [
            'email' => ['required', 'email:strict', 'between:1,191'],
            'server' => ['nullable', 'string', 'between:1,191'],
            'redirect' => ['nullable', 'string', 'max:2048'],
        ];
    }
}
