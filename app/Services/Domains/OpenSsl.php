<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Illuminate\Support\Facades\File;
use OpenSSLCertificateSigningRequest;
use RuntimeException;

/**
 * Small OpenSSL helpers shared by ACME certificate issuance and the test suite.
 */
final class OpenSsl
{
    private const string BASE_CONFIG = <<<'CNF'
openssl_conf = default_conf
[default_conf]
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req
prompt = no
[req_distinguished_name]
CN = localhost
[v3_req]
subjectAltName = DNS:localhost
CNF;

    public static function base64Url(string $value): string
    {
        return mb_rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    public static function generatePrivateKey(int $bits = 2048): string
    {
        $options = self::options();
        $options['private_key_bits'] = $bits;
        $options['private_key_type'] = OPENSSL_KEYTYPE_RSA;

        $key = openssl_pkey_new($options);
        if ($key === false) {
            throw new RuntimeException('Unable to generate a private key: '.self::lastError());
        }

        $exported = openssl_pkey_export($key, $pem, null, $options);
        if (! $exported || ! is_string($pem) || $pem === '') {
            throw new RuntimeException('Unable to export the generated private key: '.self::lastError());
        }

        return $pem;
    }

    /**
     * @return array{e: string, kty: string, n: string}
     */
    public static function publicJwk(string $privateKeyPem): array
    {
        $key = openssl_pkey_get_private($privateKeyPem);
        if ($key === false) {
            throw new RuntimeException('The ACME account key could not be read.');
        }

        $details = openssl_pkey_get_details($key);
        if (! is_array($details) || ! is_array($details['rsa'] ?? null)) {
            throw new RuntimeException('The ACME account key must be an RSA key.');
        }

        $publicExponent = $details['rsa']['e'] ?? null;
        $modulus = $details['rsa']['n'] ?? null;
        if (! is_string($publicExponent) || ! is_string($modulus)) {
            throw new RuntimeException('The ACME account key could not be exported.');
        }

        return [
            'e' => self::base64Url($publicExponent),
            'kty' => 'RSA',
            'n' => self::base64Url($modulus),
        ];
    }

    /**
     * @param  array{e: string, kty: string, n: string}  $jwk
     */
    public static function thumbprint(array $jwk): string
    {
        $canonical = json_encode([
            'e' => $jwk['e'],
            'kty' => $jwk['kty'],
            'n' => $jwk['n'],
        ], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

        return self::base64Url(hash('sha256', $canonical, true));
    }

    public static function sign(string $data, string $privateKeyPem): string
    {
        $key = openssl_pkey_get_private($privateKeyPem);
        if ($key === false) {
            throw new RuntimeException('The signing key could not be read.');
        }

        $signed = openssl_sign($data, $signature, $key, OPENSSL_ALGO_SHA256);
        if (! $signed || ! is_string($signature)) {
            throw new RuntimeException('Unable to sign the ACME request: '.self::lastError());
        }

        return $signature;
    }

    public static function certificateRequestDer(string $domain, string $privateKeyPem): string
    {
        $key = openssl_pkey_get_private($privateKeyPem);
        if ($key === false) {
            throw new RuntimeException('The certificate private key could not be read.');
        }

        $config = self::writeDomainConfig($domain);

        try {
            $csr = openssl_csr_new(
                ['commonName' => $domain],
                $key,
                ['config' => $config, 'digest_alg' => 'sha256'],
            );
            if (! $csr instanceof OpenSSLCertificateSigningRequest) {
                throw new RuntimeException('Unable to create a certificate request: '.self::lastError());
            }

            if (! openssl_csr_export($csr, $pem) || ! is_string($pem)) {
                throw new RuntimeException('Unable to export the certificate request: '.self::lastError());
            }

            $body = preg_replace('/-----(BEGIN|END) CERTIFICATE REQUEST-----/', '', $pem) ?? '';
            $body = preg_replace('/\s+/', '', $body) ?? '';
            $der = base64_decode($body, true);
            if ($der === false || $der === '') {
                throw new RuntimeException('The generated certificate request could not be encoded.');
            }

            return $der;
        } finally {
            @unlink($config);
        }
    }

    public static function certificateRequestPem(string $domain, string $privateKeyPem): string
    {
        $der = self::certificateRequestDer($domain, $privateKeyPem);

        return "-----BEGIN CERTIFICATE REQUEST-----\n".chunk_split(base64_encode($der), 64, "\n")."-----END CERTIFICATE REQUEST-----\n";
    }

    public static function configPath(): string
    {
        $path = storage_path('app/private/custom-domains-openssl.cnf');
        if (! is_file($path)) {
            File::ensureDirectoryExists(dirname($path), 0700);
            file_put_contents($path, self::BASE_CONFIG);
        }

        return $path;
    }

    /**
     * @return array<string, mixed>
     */
    public static function options(): array
    {
        return [
            'config' => self::configPath(),
            'digest_alg' => 'sha256',
        ];
    }

    public static function writeDomainConfig(string $domain, string $extraExtensions = ''): string
    {
        $path = storage_path('app/private/custom-domains-csr-'.bin2hex(random_bytes(8)).'.cnf');
        File::ensureDirectoryExists(dirname($path), 0700);
        $config = <<<CNF
openssl_conf = default_conf
[default_conf]
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req
prompt = no
[req_distinguished_name]
CN = {$domain}
[v3_req]
subjectAltName = DNS:{$domain}
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
{$extraExtensions}
CNF;
        file_put_contents($path, $config);

        return $path;
    }

    private static function lastError(): string
    {
        $errors = [];
        while (($error = openssl_error_string()) !== false) {
            $errors[] = $error;
        }

        return $errors === [] ? 'unknown OpenSSL error' : implode('; ', $errors);
    }
}
