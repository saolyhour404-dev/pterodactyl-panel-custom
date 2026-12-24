<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Services\Domains\CertificateInspectorTest;

use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Services\Domains\CertificateInspector;
use Pterodactyl\Services\Domains\OpenSsl;
use Pterodactyl\Tests\TestCase;

uses(TestCase::class);

/**
 * @return array{certificate: string, private_key: string}
 */
function selfSignedPairFor(string $domain, int $days = 90): array
{
    $privateKey = OpenSsl::generatePrivateKey();
    $config = OpenSsl::writeDomainConfig($domain);

    try {
        $key = openssl_pkey_get_private($privateKey);
        expect($key)->not->toBeFalse();

        $csr = openssl_csr_new(['commonName' => $domain], $key, ['config' => $config, 'digest_alg' => 'sha256']);
        expect($csr)->not->toBeFalse();

        $certificate = openssl_csr_sign(
            $csr,
            null,
            $key,
            $days,
            ['config' => $config, 'digest_alg' => 'sha256', 'x509_extensions' => 'v3_req'],
        );
        expect($certificate)->not->toBeFalse();

        openssl_x509_export($certificate, $pem);
    } finally {
        @unlink($config);
    }

    return ['certificate' => $pem, 'private_key' => $privateKey];
}

test('inspects a valid certificate and private key', function (): void {
    $pair = selfSignedPairFor('app.example.com');

    $metadata = (new CertificateInspector)->inspect($pair['certificate'], $pair['private_key'], 'APP.example.com');

    expect($metadata['domains'])->toBe(['app.example.com'])
        ->and($metadata['issuer'])->toBe('app.example.com')
        ->and($metadata['subject'])->toBe('app.example.com')
        ->and($metadata['fingerprint'])->toMatch('/^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/')
        ->and($metadata['certificate'])->toContain('-----BEGIN CERTIFICATE-----')
        ->and($metadata['private_key'])->toContain('PRIVATE KEY-----')
        ->and($metadata['issued_at']->lessThanOrEqualTo(CarbonImmutable::now()->addMinute()))->toBeTrue()
        ->and($metadata['expires_at']->isFuture())->toBeTrue();
});

test('rejects a private key that does not match the certificate', function (): void {
    $pair = selfSignedPairFor('app.example.com');
    $otherKey = OpenSsl::generatePrivateKey();

    expect(fn () => (new CertificateInspector)->inspect($pair['certificate'], $otherKey, 'app.example.com'))
        ->toThrow(ValidationException::class, 'The private key does not match the certificate.');
});

test('rejects a certificate that does not cover the domain', function (): void {
    $pair = selfSignedPairFor('app.example.com');

    expect(fn () => (new CertificateInspector)->inspect($pair['certificate'], $pair['private_key'], 'other.example.com'))
        ->toThrow(ValidationException::class, 'The certificate does not cover other.example.com.');
});

test('rejects an expired certificate', function (): void {
    $pair = selfSignedPairFor('app.example.com', 1);
    CarbonImmutable::setTestNow(CarbonImmutable::now()->addDays(2));

    expect(fn () => (new CertificateInspector)->inspect($pair['certificate'], $pair['private_key'], 'app.example.com'))
        ->toThrow(ValidationException::class, 'The certificate has expired.');
});

test('rejects invalid certificate and key input', function (): void {
    $inspector = new CertificateInspector;

    expect(fn () => $inspector->normalizeCertificate('not a certificate'))
        ->toThrow(ValidationException::class, 'Enter a valid PEM encoded certificate');
    expect(fn () => $inspector->normalizePrivateKey('not a key'))
        ->toThrow(ValidationException::class, 'Enter a valid PEM encoded private key');
});

test('keeps the full certificate chain when normalizing', function (): void {
    $leaf = selfSignedPairFor('app.example.com')['certificate'];
    $chain = $leaf."\r\n\r\n".selfSignedPairFor('example.com')['certificate'];

    $normalized = (new CertificateInspector)->normalizeCertificate($chain);

    expect(mb_substr_count($normalized, '-----BEGIN CERTIFICATE-----'))->toBe(2)
        ->and($normalized)->not->toContain("\r");
});

test('matches wildcard certificates for a single subdomain label only', function (): void {
    $inspector = new CertificateInspector;

    expect($inspector->covers(['*.example.com'], 'www.example.com'))->toBeTrue()
        ->and($inspector->covers(['*.example.com'], 'example.com'))->toBeFalse()
        ->and($inspector->covers(['*.example.com'], 'a.b.example.com'))->toBeFalse()
        ->and($inspector->covers(['example.com'], 'example.com'))->toBeTrue();
});

test('inspects a wildcard certificate for a subdomain', function (): void {
    $pair = selfSignedPairFor('*.example.com');

    $metadata = (new CertificateInspector)->inspect($pair['certificate'], $pair['private_key'], 'www.example.com');

    expect($metadata['domains'])->toBe(['*.example.com']);
});
