<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\GitHub;

class UpdateGitHubDeploymentRequest extends ManageGitHubDeploymentRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'repository' => ['sometimes', 'required', 'string', 'max:500'],
            'branch' => ['nullable', 'string', 'max:191'],
            'target_path' => ['sometimes', 'nullable', 'string', 'max:191'],
            'token' => ['nullable', 'string', 'max:500'],
            'remove_token' => ['sometimes', 'boolean'],
            'auto_deploy' => ['sometimes', 'boolean'],
            'auto_restart' => ['sometimes', 'boolean'],
        ];
    }
}
