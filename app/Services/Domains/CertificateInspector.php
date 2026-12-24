<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * Validates imported certificates and extracts the metadata stored on a custom domain.
 */
final class CertificateInspector
{
    public const int MAX_PEM_BYTES = 131072;

    private const string CERTIFICATE_PATTERN = '/-----BEGIN CERTIFICATE-----\s+.+?\s+-----END CERTIFICATE-----/s';

    private const string PRIVATE_KEY_PATTERN = '/-----BEGIN (?:RSA |EC |ENCRYPTED )?PRIVATE KEY-----\s+.+?\s+-----END (?:RSA |EC |ENCRYPTED )?PRIVATE KEY-----/s';

    /**
     * @return array{
     *     certificate: string,
     *     private_key: string,
     *     issuer: string|null,
     *     subject: string|null,
     *     domains: list<string>,
     *     fingerprint: string,
     *     issued_at: CarbonImmutable,
     *     expires_at: CarbonImmutable
     * }
     */
    public function inspect(string $certificatePem, string $privateKeyPem, string $domain): array
    {
        $certificate = $this->normalizeCertificate($certificatePem);
        $privateKey = $this->normalizePrivateKey($privateKeyPem);
        $domain = mb_strtolower($domain);

        $x509 = openssl_x509_read($certificate);
        if ($x509 === false) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate could not be parsed. Provide a valid PEM encoded certificate.'],
            ]);
        }

        $key = openssl_pkey_get_private($privateKey);
        if ($key === false) {
            throw ValidationException::withMessages([
                'private_key' => ['The private key could not be parsed. Provide an unencrypted PEM encoded private key.'],
            ]);
        }

        if (! openssl_x509_check_private_key($x509, $key)) {
            throw ValidationException::withMessages([
                'private_key' => ['The private key does not match the certificate.'],
            ]);
        }

        $parsed = openssl_x509_parse($x509);
        if (! is_array($parsed)) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate could not be parsed. Provide a valid PEM encoded certificate.'],
            ]);
        }

        $validFrom = $this->intValue($parsed['validFrom_time_t'] ?? null);
        $validTo = $this->intValue($parsed['validTo_time_t'] ?? null);
        $now = CarbonImmutable::now()->getTimestamp();

        if ($validTo <= $now) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate has expired.'],
            ]);
        }

        if ($validFrom > $now + 300) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate is not valid yet.'],
            ]);
        }

        $domains = $this->coveredDomains($parsed);
        if (! $this->covers($domains, $domain)) {
            $issuedFor = $domains === [] ? 'no DNS names' : implode(', ', $domains);

            throw ValidationException::withMessages([
                'certificate' => ["The certificate does not cover {$domain}. It was issued for: {$issuedFor}."],
            ]);
        }

        $fingerprint = openssl_x509_fingerprint($x509, 'sha256');
        if ($fingerprint === false) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate fingerprint could not be calculated.'],
            ]);
        }

        $fingerprint = mb_strtoupper($fingerprint);
        if (! str_contains($fingerprint, ':')) {
            $fingerprint = implode(':', mb_str_split($fingerprint, 2));
        }

        return [
            'certificate' => $certificate,
            'private_key' => $privateKey,
            'issuer' => $this->name($parsed['issuer'] ?? null),
            'subject' => $this->name($parsed['subject'] ?? null),
            'domains' => $domains,
            'fingerprint' => $fingerprint,
            'issued_at' => CarbonImmutable::createFromTimestampUTC($validFrom),
            'expires_at' => CarbonImmutable::createFromTimestampUTC($validTo),
        ];
    }

    /**
     * @param  array<mixed>  $parsed
     * @return list<string>
     */
    public function coveredDomains(array $parsed): array
    {
        $domains = [];
        $extensions = $parsed['extensions'] ?? [];
        $alternativeNames = is_array($extensions) ? ($extensions['subjectAltName'] ?? null) : null;

        if (is_string($alternativeNames)) {
            foreach (explode(',', $alternativeNames) as $entry) {
                $entry = mb_trim($entry);
                if (preg_match('/^DNS:(.+)$/i', $entry, $matches) === 1) {
                    $domains[] = mb_strtolower(mb_trim($matches[1]));
                }
            }
        }

        $subject = $parsed['subject'] ?? [];
        if (is_array($subject)) {
            $commonName = $subject['CN'] ?? null;
            if (is_array($commonName)) {
                $first = reset($commonName);
                $commonName = is_string($first) ? $first : null;
            }
            if (is_string($commonName) && $commonName !== '') {
                $domains[] = mb_strtolower($commonName);
            }
        }

        $domains = array_values(array_unique(array_filter($domains, fn (string $value): bool => $value !== '')));
        sort($domains);

        return $domains;
    }

    /**
     * @param  list<string>  $domains
     */
    public function covers(array $domains, string $domain): bool
    {
        $domain = mb_strtolower($domain);

        foreach ($domains as $issued) {
            $issued = mb_strtolower($issued);
            if ($issued === $domain) {
                return true;
            }

            if (str_starts_with($issued, '*.')) {
                $suffix = mb_substr($issued, 1);
                if (str_ends_with($domain, $suffix)) {
                    $prefix = mb_substr($domain, 0, -mb_strlen($suffix));
                    if ($prefix !== '' && ! str_contains($prefix, '.')) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    public function normalizeCertificate(string $certificatePem): string
    {
        $certificatePem = str_replace("\r\n", "\n", $certificatePem);
        $certificatePem = str_replace("\r", "\n", $certificatePem);

        if (mb_strlen($certificatePem) > self::MAX_PEM_BYTES) {
            throw ValidationException::withMessages([
                'certificate' => ['The certificate is too large.'],
            ]);
        }

        preg_match_all(self::CERTIFICATE_PATTERN, $certificatePem, $matches);
        $blocks = $matches[0];
        if ($blocks === []) {
            throw ValidationException::withMessages([
                'certificate' => ['Enter a valid PEM encoded certificate (-----BEGIN CERTIFICATE-----).'],
            ]);
        }

        $normalized = [];
        foreach ($blocks as $block) {
            $block = mb_trim($block)."\n";
            if (openssl_x509_read($block) === false) {
                throw ValidationException::withMessages([
                    'certificate' => ['One of the certificates in the chain could not be parsed.'],
                ]);
            }
            $normalized[] = $block;
        }

        return implode('', $normalized);
    }

    public function normalizePrivateKey(string $privateKeyPem): string
    {
        $privateKeyPem = str_replace("\r\n", "\n", $privateKeyPem);
        $privateKeyPem = str_replace("\r", "\n", $privateKeyPem);

        if (mb_strlen($privateKeyPem) > self::MAX_PEM_BYTES) {
            throw ValidationException::withMessages([
                'private_key' => ['The private key is too large.'],
            ]);
        }

        if (preg_match(self::PRIVATE_KEY_PATTERN, $privateKeyPem, $matches) !== 1) {
            throw ValidationException::withMessages([
                'private_key' => ['Enter a valid PEM encoded private key.'],
            ]);
        }

        return mb_trim($matches[0])."\n";
    }

    private function name(mixed $name): ?string
    {
        if (! is_array($name)) {
            return null;
        }

        $organization = $this->firstString($name['O'] ?? null);
        $commonName = $this->firstString($name['CN'] ?? null);

        if ($organization !== null && $commonName !== null && $organization !== $commonName) {
            return "{$organization} ({$commonName})";
        }

        return $commonName ?? $organization ?? $this->firstString($name['OU'] ?? null);
    }

    private function firstString(mixed $value): ?string
    {
        if (is_array($value)) {
            $value = reset($value);
        }

        return is_string($value) && $value !== '' ? $value : null;
    }

    private function intValue(mixed $value): int
    {
        if (is_int($value)) {
            return $value;
        }

        if (is_float($value)) {
            return (int) $value;
        }

        if (is_string($value) && preg_match('/^-?\d+$/', $value) === 1) {
            return (int) $value;
        }

        return 0;
    }
}
