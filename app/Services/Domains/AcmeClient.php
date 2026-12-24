<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use RuntimeException;
use stdClass;
use Throwable;

/**
 * Minimal ACME v2 (RFC 8555) client for Let's Encrypt certificates.
 *
 * Supports HTTP-01 through the Panel's challenge route and DNS-01 through Cloudflare.
 */
final class AcmeClient
{
    private ?string $nonce = null;

    private string $newNonceUrl = '';

    private ?string $accountKey = null;

    private ?string $accountUrl = null;

    /** @var array{e: string, kty: string, n: string}|null */
    private ?array $jwk = null;

    private ?string $thumbprint = null;

    public function __construct(
        private readonly AcmeChallengeStore $challenges,
        private readonly CloudflareDnsClient $dns,
    ) {}

    /**
     * @return array{certificate: string, private_key: string}
     */
    public function issue(string $domain, string $method = 'http', ?string $dnsApiToken = null): array
    {
        $directory = $this->fetchDirectory();
        $this->newNonceUrl = $directory['newNonce'];
        $this->nonce = null;
        $this->accountKey = $this->accountKey();
        $this->jwk = OpenSsl::publicJwk($this->accountKey);
        $this->thumbprint = OpenSsl::thumbprint($this->jwk);
        $this->accountUrl = null;
        $this->ensureAccount($directory['newAccount']);

        $orderResponse = $this->signedRequest($directory['newOrder'], [
            'identifiers' => [['type' => 'dns', 'value' => $domain]],
        ]);
        $order = $this->data($orderResponse);
        $orderUrl = $orderResponse->header('Location');
        if ($orderUrl === '') {
            throw new RuntimeException('The ACME server did not return an order URL.');
        }

        $authorizations = $order['authorizations'] ?? null;
        $authorizationUrl = is_array($authorizations) ? ($authorizations[0] ?? null) : null;
        if (! is_string($authorizationUrl) || $authorizationUrl === '') {
            throw new RuntimeException('The ACME server did not return an authorization URL.');
        }

        $finalizeUrl = $order['finalize'] ?? null;
        if (! is_string($finalizeUrl) || $finalizeUrl === '') {
            throw new RuntimeException('The ACME server did not return a finalize URL.');
        }

        $authorization = $this->data($this->signedRequest($authorizationUrl, null));
        $challengeType = $method === 'cloudflare' ? 'dns-01' : 'http-01';
        $challenge = $this->findChallenge($authorization, $challengeType);
        $cleanup = null;

        try {
            if (($authorization['status'] ?? null) !== 'valid') {
                if ($challenge === null) {
                    throw new RuntimeException("The ACME server did not offer a {$challengeType} challenge.");
                }

                $token = $challenge['token'];
                $challengeUrl = $challenge['url'];
                $keyAuthorization = $token.'.'.$this->thumbprint;
                if ($challengeType === 'dns-01') {
                    $token = mb_trim((string) $dnsApiToken);
                    if ($token === '') {
                        throw new RuntimeException('A Cloudflare API token is required for DNS-01 validation.');
                    }

                    $txtValue = OpenSsl::base64Url(hash('sha256', $keyAuthorization, true));
                    $record = $this->dns->createTxtRecord($token, $domain, $txtValue);
                    $cleanup = fn () => $this->dns->deleteTxtRecord($token, $record['zone_id'], $record['record_id']);
                    $this->dns->waitForTxtRecord($domain, $txtValue);
                } else {
                    $this->challenges->put($token, $keyAuthorization);
                    $cleanup = fn () => $this->challenges->delete($token);
                }

                $this->signedRequest($challengeUrl, new stdClass());
                $this->waitForAuthorization($authorizationUrl);
            }

            $readyOrder = $this->waitForOrder($orderUrl, ['ready']);
            if (is_string($readyOrder['finalize'] ?? null) && $readyOrder['finalize'] !== '') {
                $finalizeUrl = $readyOrder['finalize'];
            }

            $certificatePrivateKey = OpenSsl::generatePrivateKey();
            $csrDer = OpenSsl::certificateRequestDer($domain, $certificatePrivateKey);
            $this->signedRequest($finalizeUrl, ['csr' => OpenSsl::base64Url($csrDer)]);

            $finalOrder = $this->waitForOrder($orderUrl, ['valid']);
            $certificateUrl = $finalOrder['certificate'] ?? null;
            if (! is_string($certificateUrl) || $certificateUrl === '') {
                throw new RuntimeException('The ACME server did not return a certificate URL.');
            }

            $certificate = $this->signedRequest($certificateUrl, null, 'application/pem-certificate-chain')->body();
            if (! str_contains($certificate, '-----BEGIN CERTIFICATE-----')) {
                throw new RuntimeException('The ACME server returned an invalid certificate.');
            }

            return [
                'certificate' => $certificate,
                'private_key' => $certificatePrivateKey,
            ];
        } finally {
            if ($cleanup !== null) {
                try {
                    $cleanup();
                } catch (Throwable $exception) {
                    report($exception);
                }
            }
        }
    }

    /**
     * @return array{newNonce: string, newAccount: string, newOrder: string}
     */
    private function fetchDirectory(): array
    {
        $url = (string) config('pterodactyl.custom_domains.acme.directory', 'https://acme-v02.api.letsencrypt.org/directory');
        $response = Http::acceptJson()->timeout(15)->get($url);
        $data = $this->data($response);
        if ($response->failed()) {
            throw new RuntimeException('Could not load the ACME directory: '.$this->errorMessage($response));
        }

        foreach (['newNonce', 'newAccount', 'newOrder'] as $key) {
            if (! is_string($data[$key] ?? null) || $data[$key] === '') {
                throw new RuntimeException('The ACME directory is missing the '.$key.' endpoint.');
            }
        }

        return [
            'newNonce' => $data['newNonce'],
            'newAccount' => $data['newAccount'],
            'newOrder' => $data['newOrder'],
        ];
    }

    private function accountKey(): string
    {
        $relative = (string) config('pterodactyl.custom_domains.acme.account_key_path', 'app/private/acme/account.key');
        $path = str_starts_with($relative, DIRECTORY_SEPARATOR) ? $relative : storage_path($relative);

        if (is_file($path)) {
            $existing = file_get_contents($path);
            if (is_string($existing) && $existing !== '' && openssl_pkey_get_private($existing) !== false) {
                return $existing;
            }
        }

        $key = OpenSsl::generatePrivateKey();
        File::ensureDirectoryExists(dirname($path), 0700);
        file_put_contents($path, $key);
        @chmod($path, 0600);

        return $key;
    }

    private function ensureAccount(string $newAccountUrl): void
    {
        $payload = ['termsOfServiceAgreed' => true];
        $contact = config('pterodactyl.custom_domains.acme.contact');
        if (is_string($contact) && mb_trim($contact) !== '') {
            $payload['contact'] = ['mailto:'.mb_trim($contact)];
        }

        $response = $this->signedRequest($newAccountUrl, $payload);
        $accountUrl = $response->header('Location');
        if ($accountUrl === '') {
            throw new RuntimeException('The ACME server did not return an account URL.');
        }

        $this->accountUrl = $accountUrl;
    }

    private function signedRequest(string $url, mixed $payload = null, string $accept = 'application/json'): Response
    {
        $attempts = 0;

        while (true) {
            $protected = [
                'alg' => 'RS256',
                'nonce' => $this->takeNonce(),
                'url' => $url,
            ];

            if ($this->accountUrl !== null) {
                $protected['kid'] = $this->accountUrl;
            } else {
                $protected['jwk'] = $this->jwk;
            }

            $protectedB64 = OpenSsl::base64Url(json_encode($protected, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
            $payloadJson = $payload === null ? '' : json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
            $payloadB64 = $payload === null ? '' : OpenSsl::base64Url($payloadJson);
            $signature = OpenSsl::base64Url(OpenSsl::sign($protectedB64.'.'.$payloadB64, (string) $this->accountKey));
            $body = json_encode([
                'protected' => $protectedB64,
                'payload' => $payloadB64,
                'signature' => $signature,
            ], JSON_THROW_ON_ERROR);

            $response = Http::withHeaders([
                'Content-Type' => 'application/jose+json',
                'Accept' => $accept,
            ])
                ->withBody($body, 'application/jose+json')
                ->timeout(30)
                ->post($url);

            $nonce = $response->header('Replay-Nonce');
            if ($nonce !== '') {
                $this->nonce = $nonce;
            }

            if ($response->status() === 400 && ($this->data($response)['type'] ?? null) === 'urn:ietf:params:acme:error:badNonce' && $attempts < 1) {
                $attempts++;
                $this->nonce = null;

                continue;
            }

            if ($response->failed()) {
                throw new RuntimeException($this->errorMessage($response));
            }

            return $response;
        }
    }

    private function takeNonce(): string
    {
        if ($this->nonce !== null && $this->nonce !== '') {
            $nonce = $this->nonce;
            $this->nonce = null;

            return $nonce;
        }

        $response = Http::acceptJson()->timeout(15)->head($this->newNonceUrl);
        $nonce = $response->header('Replay-Nonce');
        if ($nonce === '') {
            throw new RuntimeException('Could not fetch an ACME nonce from the server.');
        }

        return $nonce;
    }

    private function waitForAuthorization(string $authorizationUrl): void
    {
        $attempts = $this->attempts();
        $interval = $this->pollInterval();

        for ($attempt = 0; $attempt < $attempts; $attempt++) {
            $authorization = $this->data($this->signedRequest($authorizationUrl, null));
            $status = $authorization['status'] ?? null;

            if ($status === 'valid') {
                return;
            }

            if (in_array($status, ['invalid', 'revoked', 'deactivated', 'expired'], true)) {
                throw new RuntimeException('The domain validation failed: '.$this->authorizationProblem($authorization));
            }

            if ($attempt < $attempts - 1) {
                Sleep::for($interval)->milliseconds();
            }
        }

        throw new RuntimeException('Timed out waiting for the ACME domain validation to complete.');
    }

    /**
     * @param  list<string>  $acceptedStatuses
     * @return array<string, mixed>
     */
    private function waitForOrder(string $orderUrl, array $acceptedStatuses): array
    {
        $attempts = $this->attempts();
        $interval = $this->pollInterval();

        for ($attempt = 0; $attempt < $attempts; $attempt++) {
            $order = $this->data($this->signedRequest($orderUrl, null));
            $status = $order['status'] ?? null;

            if (is_string($status) && in_array($status, $acceptedStatuses, true)) {
                return $order;
            }

            if ($status === 'invalid') {
                throw new RuntimeException('The certificate order failed: '.$this->orderProblem($order));
            }

            if ($attempt < $attempts - 1) {
                Sleep::for($interval)->milliseconds();
            }
        }

        throw new RuntimeException('Timed out waiting for the ACME certificate order to finish.');
    }

    /**
     * @param  array<string, mixed>  $authorization
     * @return array{url: string, token: string}|null
     */
    private function findChallenge(array $authorization, string $type): ?array
    {
        $challenges = $authorization['challenges'] ?? null;
        if (! is_array($challenges)) {
            return null;
        }

        foreach ($challenges as $challenge) {
            if (! is_array($challenge) || ($challenge['type'] ?? null) !== $type) {
                continue;
            }

            $url = $challenge['url'] ?? null;
            $token = $challenge['token'] ?? null;
            if (is_string($url) && $url !== '' && is_string($token) && $token !== '') {
                return ['url' => $url, 'token' => $token];
            }
        }

        return null;
    }

    private function attempts(): int
    {
        $timeoutMs = max(0, (int) config('pterodactyl.custom_domains.acme.timeout', 60) * 1000);
        if ($timeoutMs === 0) {
            return 1;
        }

        return max(1, (int) ceil($timeoutMs / $this->pollInterval()));
    }

    private function pollInterval(): int
    {
        return max(1, (int) config('pterodactyl.custom_domains.acme.poll_interval_ms', 2000));
    }

    /**
     * @return array<string, mixed>
     */
    private function data(Response $response): array
    {
        $data = json_decode($response->body(), true);
        if (! is_array($data)) {
            return [];
        }

        $result = [];
        foreach ($data as $key => $value) {
            if (is_string($key)) {
                $result[$key] = $value;
            }
        }

        return $result;
    }

    /**
     * @param  array<string, mixed>  $authorization
     */
    private function authorizationProblem(array $authorization): string
    {
        $challenges = $authorization['challenges'] ?? null;
        if (is_array($challenges)) {
            foreach ($challenges as $challenge) {
                $detail = $this->problemDetail($challenge);
                if ($detail !== null) {
                    return $detail;
                }
            }
        }

        $detail = $this->problemDetail($authorization);
        if ($detail !== null) {
            return $detail;
        }

        $status = $authorization['status'] ?? null;

        return is_string($status) && $status !== ''
            ? "The ACME server rejected the {$status} authorization."
            : 'The ACME server rejected the authorization.';
    }

    /**
     * @param  array<string, mixed>  $order
     */
    private function orderProblem(array $order): string
    {
        return $this->problemDetail($order) ?? 'The ACME server could not complete the certificate order.';
    }

    private function problemDetail(mixed $data): ?string
    {
        if (! is_array($data)) {
            return null;
        }

        $error = $data['error'] ?? null;
        if (! is_array($error)) {
            return null;
        }

        foreach (['detail', 'title'] as $key) {
            $value = $error[$key] ?? null;
            if (is_string($value) && $value !== '') {
                return $value;
            }
        }

        return null;
    }

    private function errorMessage(Response $response): string
    {
        $data = $this->data($response);
        $detail = $data['detail'] ?? $data['title'] ?? null;
        $message = is_string($detail) && $detail !== '' ? $detail : 'HTTP '.$response->status();

        return 'Let\'s Encrypt request failed: '.mb_substr($message, 0, 500);
    }
}
