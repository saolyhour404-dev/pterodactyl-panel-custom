<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Application\Sso;

use Closure;
use Pterodactyl\Http\Requests\Api\Application\ApplicationApiRequest;
use Pterodactyl\Models\ApiKey;
use Pterodactyl\Rules\UserEmail;
use Pterodactyl\Services\Acl\Api\AdminAcl;

class DeliverServerRequest extends ApplicationApiRequest
{
    protected ?string $resource = AdminAcl::RESOURCE_SERVERS;

    protected int $permission = AdminAcl::WRITE;

    public function authorize(): bool
    {
        if (! parent::authorize()) {
            return false;
        }

        $token = $this->user()?->currentAccessToken();

        if ($token instanceof ApiKey && $token->key_type === ApiKey::TYPE_APPLICATION) {
            return AdminAcl::check($token, AdminAcl::RESOURCE_USERS, AdminAcl::WRITE)
                && AdminAcl::check($token, AdminAcl::RESOURCE_NODES, AdminAcl::READ)
                && AdminAcl::check($token, AdminAcl::RESOURCE_ALLOCATIONS, AdminAcl::WRITE)
                && AdminAcl::check($token, AdminAcl::RESOURCE_LOCATIONS, AdminAcl::READ)
                && AdminAcl::check($token, AdminAcl::RESOURCE_EGGS, AdminAcl::READ);
        }

        return true;
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'email:strict', 'between:1,191', new UserEmail],
            'username' => ['nullable', 'string', 'between:1,191'],
            'first_name' => ['nullable', 'string', 'between:1,191'],
            'last_name' => ['nullable', 'string', 'between:1,191'],
            'name' => ['nullable', 'string', 'between:1,191'],
            'description' => ['nullable', 'string'],
            'external_id' => ['nullable', 'string', 'between:1,191'],

            'ram' => ['required_without:memory', 'nullable', 'integer', 'min:1'],
            'memory' => ['required_without:ram', 'nullable', 'integer', 'min:1'],
            'cpu' => ['nullable', 'integer', 'min:0'],
            'cpu_limit' => ['nullable', 'integer', 'min:0'],
            'ssd' => ['required_without:disk', 'nullable', 'integer', 'min:1'],
            'disk' => ['required_without:ssd', 'nullable', 'integer', 'min:1'],

            'egg' => [
                'required_without:egg_id',
                function (string $attribute, mixed $value, Closure $fail): void {
                    if (! is_int($value) && ! is_float($value) && ! is_string($value)) {
                        $fail('The egg field must be an egg ID, UUID, exact egg name, or alias (mysql, redis, python, api, laravel, node, php, static, go, java, fullstack, web).');
                    }
                },
            ],
            'egg_id' => ['required_without:egg', 'nullable', 'integer', 'exists:eggs,id'],
            'location' => ['nullable', 'integer', 'exists:locations,id'],
            'location_id' => ['nullable', 'integer', 'exists:locations,id'],
            'locations' => ['nullable', 'array', 'list'],
            'locations.*' => ['integer', 'exists:locations,id'],
            'port_range' => ['nullable', 'array', 'list'],
            'port_range.*' => ['string'],
            'dedicated_ip' => ['sometimes', 'boolean'],
            'environment' => ['nullable', 'array'],
            'docker_image' => ['nullable', 'string', 'max:191'],
            'startup' => ['nullable', 'string'],
            'skip_scripts' => ['sometimes', 'boolean'],
            'start_on_completion' => ['sometimes', 'boolean'],
            'feature_limits' => ['nullable', 'array'],
            'feature_limits.databases' => ['nullable', 'integer', 'min:0'],
            'feature_limits.allocations' => ['nullable', 'integer', 'min:0'],
            'feature_limits.backups' => ['nullable', 'integer', 'min:0'],
            'redirect' => ['nullable', 'string', 'max:2048'],
        ];
    }
}
