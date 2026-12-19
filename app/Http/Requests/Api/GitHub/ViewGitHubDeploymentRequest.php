<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\GitHub;

use Pterodactyl\Enum\Permissions;
use Pterodactyl\Http\Requests\Api\Client\ClientApiRequest;
use Pterodactyl\Models\Server;

class ViewGitHubDeploymentRequest extends ClientApiRequest
{
    public function authorize(): bool
    {
        $server = $this->parameter('server', Server::class);

        return $this->user()->can(Permissions::FileRead->value, $server)
            || $this->user()->can(Permissions::FileCreate->value, $server)
            || $this->user()->can(Permissions::FileUpdate->value, $server);
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [];
    }
}
