<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands\Sso;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Crypt;
use Pterodactyl\Contracts\Api\CreatesApiKeys;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Models\User;
use Pterodactyl\Services\Acl\Api\AdminAcl;
use UnexpectedValueException;

#[Description('Creates an application API key for the SSO server delivery endpoints used by a selling website.')]
#[Signature('p:sso:key
                            {--user-id= : The root administrator user ID that will own the key.}
                            {--memo= : A short description for the API key.}')]
class CreateSsoKeyCommand extends Command
{
    public function handle(CreatesApiKeys $keys): int
    {
        $userId = $this->option('user-id');
        $user = $userId !== null && $userId !== ''
            ? User::query()->find((int) $userId)
            : User::query()->where('root_admin', true)->orderBy('id')->first();

        if (! $user) {
            $this->error('No root administrator user was found. Create one first with: php artisan p:user:make');

            return self::FAILURE;
        }

        if (! $user->root_admin) {
            $this->error('The selected user must be a root administrator.');

            return self::FAILURE;
        }

        $memo = $this->option('memo');
        $memo = is_string($memo) && $memo !== '' ? $memo : 'Automated SSO server delivery key';

        $writable = [
            AdminAcl::RESOURCE_SERVERS,
            AdminAcl::RESOURCE_USERS,
            AdminAcl::RESOURCE_NODES,
            AdminAcl::RESOURCE_ALLOCATIONS,
            AdminAcl::RESOURCE_LOCATIONS,
            AdminAcl::RESOURCE_EGGS,
        ];

        $permissions = [];
        foreach (AdminAcl::getResourceList() as $resource) {
            $permissions[AdminAcl::COLUMN_IDENTIFIER.$resource] = in_array($resource, $writable, true)
                ? AdminAcl::READ | AdminAcl::WRITE
                : AdminAcl::NONE;
        }

        $key = $keys->create(ApiKey::TYPE_APPLICATION, [
            'user_id' => $user->id,
            'memo' => $memo,
            'allowed_ips' => [],
        ], $permissions);

        $token = Crypt::decrypt($key->token);
        throw_unless(is_string($token), UnexpectedValueException::class, 'The decrypted API key must be a string.');

        $this->line($key->identifier.$token);

        return self::SUCCESS;
    }
}
