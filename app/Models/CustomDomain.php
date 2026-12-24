<?php

declare(strict_types=1);

namespace Pterodactyl\Models;

use Carbon\CarbonImmutable;
use Database\Factories\CustomDomainFactory;
use Illuminate\Database\Eloquent\Attributes\Guarded;
use Illuminate\Database\Eloquent\Attributes\RouteKey;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A domain name served by a server, with its optional SSL certificate.
 *
 * @property int $id
 * @property int $server_id
 * @property int|null $created_by
 * @property int|null $allocation_id
 * @property string $domain
 * @property string $ssl_mode
 * @property string $ssl_status
 * @property string|null $certificate
 * @property string|null $private_key
 * @property string|null $issuer
 * @property string|null $subject
 * @property string|null $fingerprint
 * @property list<string>|null $domains
 * @property CarbonImmutable|null $certificate_issued_at
 * @property CarbonImmutable|null $certificate_expires_at
 * @property string|null $last_error
 * @property \Illuminate\Support\Carbon|null $created_at
 * @property \Illuminate\Support\Carbon|null $updated_at
 * @property-read Server $server
 * @property-read User|null $creator
 * @property-read Allocation|null $allocation
 */
#[Guarded(['id', 'created_at', 'updated_at'])]
#[RouteKey('id')]
class CustomDomain extends Model
{
    /** @use HasFactory<CustomDomainFactory> */
    use HasFactory;

    public const string RESOURCE_NAME = 'custom_domain';

    public const string SSL_MODE_NONE = 'none';

    public const string SSL_MODE_LETSENCRYPT = 'letsencrypt';

    public const string SSL_MODE_IMPORTED = 'imported';

    public const string SSL_STATUS_NONE = 'none';

    public const string SSL_STATUS_PENDING = 'pending';

    public const string SSL_STATUS_ACTIVE = 'active';

    public const string SSL_STATUS_FAILED = 'failed';

    protected $table = 'custom_domains';

    /** Certificate and key are encrypted and only exposed through the certificate endpoint. */
    protected $hidden = ['certificate', 'private_key'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'server_id' => 'int',
            'created_by' => 'int',
            'allocation_id' => 'int',
            'certificate' => 'encrypted',
            'private_key' => 'encrypted',
            'domains' => 'array',
            'certificate_issued_at' => 'immutable_datetime',
            'certificate_expires_at' => 'immutable_datetime',
        ];
    }

    /**
     * @return BelongsTo<Server, $this>
     */
    public function server(): BelongsTo
    {
        return $this->belongsTo(Server::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return BelongsTo<Allocation, $this>
     */
    public function allocation(): BelongsTo
    {
        return $this->belongsTo(Allocation::class);
    }

    public function hasCertificate(): bool
    {
        return $this->certificate !== null && $this->certificate !== '';
    }

    public function isCertificateExpired(): bool
    {
        return $this->certificate_expires_at !== null && $this->certificate_expires_at->isPast();
    }
}
