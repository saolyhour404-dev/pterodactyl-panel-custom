<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Illuminate\Validation\ValidationException;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Models\CustomDomain;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;
use Throwable;

final readonly class CustomDomainService
{
    public function __construct(
        private CertificateInspector $inspector,
        private AcmeClient $acme,
    ) {}

    /**
     * @param  array<string, mixed>  $input
     */
    public function create(Server $server, User $creator, array $input): CustomDomain
    {
        $inputDomain = $input['domain'] ?? null;
        $domain = $this->normalizeDomain(is_string($inputDomain) ? $inputDomain : '');

        if (CustomDomain::query()->where('domain', $domain)->exists()) {
            throw ValidationException::withMessages([
                'domain' => ['This domain is already configured.'],
            ]);
        }

        $maximum = (int) config('pterodactyl.custom_domains.max_per_server', 20);
        if ($maximum > 0 && $server->customDomains()->count() >= $maximum) {
            throw ValidationException::withMessages([
                'domain' => ["This server can have at most {$maximum} custom domains."],
            ]);
        }

        $allocationId = $server->allocation_id;
        if (array_key_exists('allocation_id', $input) && $input['allocation_id'] !== null) {
            $allocationInput = $input['allocation_id'];
            if (! is_int($allocationInput) && ! (is_string($allocationInput) && ctype_digit($allocationInput))) {
                throw ValidationException::withMessages([
                    'allocation_id' => ['The selected allocation does not belong to this server.'],
                ]);
            }

            $allocationId = (int) $allocationInput;
            if (! $server->allocations()->whereKey($allocationId)->exists()) {
                throw ValidationException::withMessages([
                    'allocation_id' => ['The selected allocation does not belong to this server.'],
                ]);
            }
        }

        return CustomDomain::query()->create([
            'server_id' => $server->id,
            'created_by' => $creator->id,
            'allocation_id' => $allocationId,
            'domain' => $domain,
            'ssl_mode' => CustomDomain::SSL_MODE_NONE,
            'ssl_status' => CustomDomain::SSL_STATUS_NONE,
        ])->refresh();
    }

    public function delete(CustomDomain $domain): void
    {
        $domain->delete();
    }

    public function importCertificate(CustomDomain $domain, string $certificate, string $privateKey): CustomDomain
    {
        $metadata = $this->inspector->inspect($certificate, $privateKey, $domain->domain);

        $domain->forceFill([
            'ssl_mode' => CustomDomain::SSL_MODE_IMPORTED,
            'ssl_status' => CustomDomain::SSL_STATUS_ACTIVE,
            'certificate' => $metadata['certificate'],
            'private_key' => $metadata['private_key'],
            'issuer' => $metadata['issuer'],
            'subject' => $metadata['subject'],
            'fingerprint' => $metadata['fingerprint'],
            'domains' => $metadata['domains'],
            'certificate_issued_at' => $metadata['issued_at'],
            'certificate_expires_at' => $metadata['expires_at'],
            'last_error' => null,
        ])->save();

        return $domain->refresh();
    }

    public function issueCertificate(CustomDomain $domain, string $method = 'http', ?string $dnsApiToken = null): CustomDomain
    {
        $limit = (int) config('pterodactyl.custom_domains.acme.timeout', 60)
            + (int) config('pterodactyl.custom_domains.dns.timeout', 60)
            + 30;
        @set_time_limit(max(60, $limit));

        $domain->forceFill([
            'ssl_status' => CustomDomain::SSL_STATUS_PENDING,
            'last_error' => null,
        ])->save();

        try {
            $issued = $this->acme->issue($domain->domain, $method, $dnsApiToken);
            $metadata = $this->inspector->inspect($issued['certificate'], $issued['private_key'], $domain->domain);
        } catch (Throwable $exception) {
            $message = $this->errorMessage($exception);
            $domain->forceFill([
                'ssl_status' => CustomDomain::SSL_STATUS_FAILED,
                'last_error' => $message,
            ])->save();

            if ($exception instanceof ValidationException) {
                throw $exception;
            }

            throw new DisplayException($message);
        }

        $domain->forceFill([
            'ssl_mode' => CustomDomain::SSL_MODE_LETSENCRYPT,
            'ssl_status' => CustomDomain::SSL_STATUS_ACTIVE,
            'certificate' => $metadata['certificate'],
            'private_key' => $metadata['private_key'],
            'issuer' => $metadata['issuer'],
            'subject' => $metadata['subject'],
            'fingerprint' => $metadata['fingerprint'],
            'domains' => $metadata['domains'],
            'certificate_issued_at' => $metadata['issued_at'],
            'certificate_expires_at' => $metadata['expires_at'],
            'last_error' => null,
        ])->save();

        return $domain->refresh();
    }

    public function removeCertificate(CustomDomain $domain): CustomDomain
    {
        $domain->forceFill([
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
        ])->save();

        return $domain->refresh();
    }

    /**
     * @return array{certificate: string, private_key: string}
     */
    public function certificateBundle(CustomDomain $domain): array
    {
        if (! $domain->hasCertificate()) {
            throw new DisplayException('This domain does not have a stored certificate.');
        }

        return [
            'certificate' => (string) $domain->certificate,
            'private_key' => (string) $domain->private_key,
        ];
    }

    public function normalizeDomain(string $value): string
    {
        $domain = mb_trim($value);
        if (preg_match('~^https?://~i', $domain) === 1) {
            $domain = preg_replace('~^https?://~i', '', $domain) ?? $domain;
        }
        $domain = preg_replace('~/.*$~', '', $domain) ?? $domain;
        $domain = preg_replace('~:\d+$~', '', $domain) ?? $domain;
        $domain = mb_strtolower(mb_rtrim(mb_trim($domain), '/.'));

        if ($domain === '') {
            throw ValidationException::withMessages([
                'domain' => ['Enter a domain name such as app.example.com.'],
            ]);
        }

        if (str_contains($domain, '*')) {
            throw ValidationException::withMessages([
                'domain' => ['Wildcard domains are not supported. Add each hostname individually.'],
            ]);
        }

        if (filter_var($domain, FILTER_VALIDATE_IP) !== false) {
            throw ValidationException::withMessages([
                'domain' => ['Enter a domain name, not an IP address.'],
            ]);
        }

        if (function_exists('idn_to_ascii') && preg_match('/[^\x20-\x7E]/', $domain) === 1) {
            $ascii = idn_to_ascii($domain, IDNA_DEFAULT, INTL_IDNA_VARIANT_UTS46);
            if (! is_string($ascii) || $ascii === '') {
                throw ValidationException::withMessages([
                    'domain' => ['Enter a valid domain name such as app.example.com.'],
                ]);
            }
            $domain = mb_strtolower($ascii);
        }

        if (mb_strlen($domain) > 253) {
            throw ValidationException::withMessages([
                'domain' => ['The domain name may not be longer than 253 characters.'],
            ]);
        }

        $labels = explode('.', $domain);
        if (count($labels) < 2) {
            throw ValidationException::withMessages([
                'domain' => ['Enter a full domain name such as app.example.com.'],
            ]);
        }

        foreach ($labels as $label) {
            if ($label === ''
                || mb_strlen($label) > 63
                || preg_match('/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/', $label) !== 1) {
                throw ValidationException::withMessages([
                    'domain' => ['Enter a valid domain name such as app.example.com.'],
                ]);
            }
        }

        $tld = end($labels);
        if (preg_match('/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/', $tld) !== 1) {
            throw ValidationException::withMessages([
                'domain' => ['Enter a valid domain name such as app.example.com.'],
            ]);
        }

        return $domain;
    }

    private function errorMessage(Throwable $exception): string
    {
        if ($exception instanceof ValidationException) {
            $message = collect($exception->errors())->flatten()->first();
            if (is_string($message) && $message !== '') {
                return $message;
            }
        }

        $message = mb_trim($exception->getMessage());

        return $message === '' ? 'The SSL certificate request failed.' : mb_substr($message, 0, 1000);
    }
}
