<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Domains;

use Illuminate\Validation\Rule;

class IssueCustomDomainCertificateRequest extends ManageCustomDomainRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'method' => ['sometimes', 'string', Rule::in(['http', 'cloudflare'])],
            'dns_api_token' => ['nullable', 'string', 'max:1000', 'required_if:method,cloudflare'],
        ];
    }
}
