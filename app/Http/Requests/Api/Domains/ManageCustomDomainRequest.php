<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Domains;

class ManageCustomDomainRequest extends ViewCustomDomainRequest
{
    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [];
    }
}
