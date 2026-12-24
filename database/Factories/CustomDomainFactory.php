<?php

declare(strict_types=1);

namespace Database\Factories;

use Illuminate\Database\Eloquent\Factories\Factory;
use Pterodactyl\Models\CustomDomain;
use Pterodactyl\Models\Server;

/**
 * @extends Factory<CustomDomain>
 */
class CustomDomainFactory extends Factory
{
    /**
     * @var string
     */
    protected $model = CustomDomain::class;

    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'server_id' => Server::factory()->withRelationships(),
            'created_by' => null,
            'allocation_id' => null,
            'domain' => fake()->unique()->domainName(),
            'ssl_mode' => CustomDomain::SSL_MODE_NONE,
            'ssl_status' => CustomDomain::SSL_STATUS_NONE,
            'certificate' => null,
            'private_key' => null,
            'issuer' => null,
            'subject' => null,
            'fingerprint' => null,
            'domains' => null,
            'certificate_issued_at' => null,
            'certificate_expires_at' => null,
            'last_error' => null,
        ];
    }
}
