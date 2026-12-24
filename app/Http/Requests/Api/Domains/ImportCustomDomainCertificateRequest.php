<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Requests\Api\Domains;

use Pterodactyl\Services\Domains\CertificateInspector;

class ImportCustomDomainCertificateRequest extends ManageCustomDomainRequest
{
    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'certificate' => ['required', 'string', 'max:'.CertificateInspector::MAX_PEM_BYTES],
            'private_key' => ['required', 'string', 'max:'.CertificateInspector::MAX_PEM_BYTES],
        ];
    }
}
