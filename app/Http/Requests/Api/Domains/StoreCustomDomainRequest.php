<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Domains;

class StoreCustomDomainRequest extends ManageCustomDomainRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'domain' => ['required', 'string', 'max:253'],
            'allocation_id' => ['sometimes', 'nullable', 'integer'],
        ];
    }
}
