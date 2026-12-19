<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\GitHub;

class StoreGitHubDeploymentRequest extends ManageGitHubDeploymentRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'repository' => ['required', 'string', 'max:500'],
            'branch' => ['nullable', 'string', 'max:191'],
            'target_path' => ['nullable', 'string', 'max:191'],
            'token' => ['nullable', 'string', 'max:500'],
            'auto_deploy' => ['sometimes', 'boolean'],
            'auto_restart' => ['sometimes', 'boolean'],
            'deploy_now' => ['sometimes', 'boolean'],
        ];
    }
}
