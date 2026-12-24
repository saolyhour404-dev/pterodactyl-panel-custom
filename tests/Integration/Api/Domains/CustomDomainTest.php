<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Api\Domains\CustomDomainTest;

use Closure;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Models\CustomDomain;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Domains\AcmeChallengeStore;
use Pterodactyl\Services\Domains\OpenSsl;
use Pterodactyl\Tests\Integration\Api\Client\ClientApiIntegrationTestCase;

uses(ClientApiIntegrationTestCase::class);

function domainUrl(Server $server, ?CustomDomain $domain = null, string $append = ''): string
{
    $url = '/api/domains/servers/'.$server->uuid.'/domains';
    if ($domain !== null) {
        $url .= '/'.$domain->id;
    }

    return $append === '' ? $url : $url.'/'.mb_ltrim($append, '/');
}

/**
 * @return array{certificate: string, private_key: string}
 */
function pairFor(string $domain, int $days = 90): array
{
    $privateKey = OpenSsl::generatePrivateKey();
    $config = OpenSsl::writeDomainConfig($domain);

    try {
        $key = openssl_pkey_get_private($privateKey);
        $csr = openssl_csr_new(['commonName' => $domain], $key, ['config' => $config, 'digest_alg' => 'sha256']);
        $certificate = openssl_csr_sign($csr, null, $key, $days, [
            'config' => $config,
            'digest_alg' => 'sha256',
            'x509_extensions' => 'v3_req',
        ]);
        openssl_x509_export($certificate, $pem);
    } finally {
        @unlink($config);
    }

    return ['certificate' => $pem, 'private_key' => $privateKey];
}

/**
 * @return array{key: string, certificate: string}
 */
function testCa(): array
{
    $key = OpenSsl::generatePrivateKey();
    $config = OpenSsl::writeDomainConfig('test-ca.example');

    try {
        $keyResource = openssl_pkey_get_private($key);
        $csr = openssl_csr_new(['commonName' => 'Test ACME CA'], $keyResource, ['config' => $config, 'digest_alg' => 'sha256']);
        $certificate = openssl_csr_sign($csr, null, $keyResource, 365, [
            'config' => $config,
            'digest_alg' => 'sha256',
        ]);
        openssl_x509_export($certificate, $pem);
    } finally {
        @unlink($config);
    }

    return ['key' => $key, 'certificate' => $pem];
}

function fakeAcmeHandler(string $domain, string $challengeType, object $state, array $ca): Closure
{
    return function (Request $request) use ($domain, $challengeType, $state, $ca) {
        $url = $request->url();
        $path = (string) parse_url($url, PHP_URL_PATH);
        $method = $request->method();
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        $state->calls[] = $method.' '.$path;

        if (str_starts_with($path, '/client/v4/zones')) {
            if ($method === 'GET' && $path === '/client/v4/zones') {
                if (($query['name'] ?? '') === 'example.com') {
                    return Http::response(['success' => true, 'result' => [['id' => 'zone1']]], 200);
                }

                return Http::response(['success' => true, 'result' => []], 200);
            }

            if ($method === 'POST' && $path === '/client/v4/zones/zone1/dns_records') {
                $data = json_decode($request->body(), true);
                $state->txt = $data['content'];
                $state->record_name = $data['name'];
                $state->record_created = true;

                return Http::response(['success' => true, 'result' => ['id' => 'rec1']], 200);
            }

            if ($method === 'DELETE' && $path === '/client/v4/zones/zone1/dns_records/rec1') {
                $state->record_deleted = true;

                return Http::response(['success' => true, 'result' => ['id' => 'rec1']], 200);
            }

            return Http::response(['success' => false, 'errors' => [['message' => 'Unexpected Cloudflare request']]], 400);
        }

        if ($path === '/dns-query') {
            return Http::response(['Answer' => [['data' => '"'.$state->txt.'"']]], 200);
        }

        $headers = ['Replay-Nonce' => 'nonce-'.count($state->calls)];

        if ($method === 'GET' && $path === '/directory') {
            return Http::response([
                'newNonce' => 'https://acme.test/new-nonce',
                'newAccount' => 'https://acme.test/new-account',
                'newOrder' => 'https://acme.test/new-order',
            ], 200, $headers);
        }

        if ($method === 'HEAD' && $path === '/new-nonce') {
            return Http::response('', 200, $headers);
        }

        if ($method !== 'POST') {
            return Http::response(['type' => 'urn:ietf:params:acme:error:malformed', 'detail' => 'Unexpected request'], 400, $headers);
        }

        $body = json_decode($request->body(), true);
        $payload = ($body['payload'] ?? '') === ''
            ? null
            : json_decode(base64_decode(strtr($body['payload'], '-_', '+/')), true);

        if ($path === '/new-account') {
            return Http::response(['status' => 'valid'], 201, $headers + ['Location' => 'https://acme.test/acct/1']);
        }

        if ($path === '/new-order') {
            $state->challenged = false;
            $state->finalized = false;

            return Http::response([
                'status' => 'pending',
                'authorizations' => ['https://acme.test/authz/1'],
                'finalize' => 'https://acme.test/finalize/1',
            ], 201, $headers + ['Location' => 'https://acme.test/order/1']);
        }

        if ($path === '/authz/1') {
            return Http::response([
                'status' => $state->challenged ? 'valid' : 'pending',
                'challenges' => [[
                    'type' => $challengeType,
                    'url' => 'https://acme.test/challenge/1',
                    'token' => 'token-1234567890abcdef',
                    'status' => $state->challenged ? 'valid' : 'pending',
                ]],
            ], 200, $headers);
        }

        if ($path === '/challenge/1') {
            if ($challengeType === 'dns-01') {
                if (! $state->record_created || $state->txt === null) {
                    return Http::response(['type' => 'urn:ietf:params:acme:error:incorrectResponse', 'detail' => 'TXT record missing'], 400, $headers);
                }
            } else {
                $content = app(AcmeChallengeStore::class)->get('token-1234567890abcdef');
                if (! is_string($content) || ! str_starts_with($content, 'token-1234567890abcdef.')) {
                    return Http::response(['type' => 'urn:ietf:params:acme:error:incorrectResponse', 'detail' => 'Challenge file missing'], 400, $headers);
                }
            }

            $state->challenged = true;

            return Http::response(['status' => 'processing'], 200, $headers);
        }

        if ($path === '/order/1') {
            if ($state->finalized) {
                return Http::response([
                    'status' => 'valid',
                    'certificate' => 'https://acme.test/cert/1',
                    'finalize' => 'https://acme.test/finalize/1',
                ], 200, $headers);
            }

            return Http::response([
                'status' => $state->challenged ? 'ready' : 'pending',
                'finalize' => 'https://acme.test/finalize/1',
            ], 200, $headers);
        }

        if ($path === '/finalize/1') {
            $der = base64_decode(strtr((string) $payload['csr'], '-_', '+/'));
            $csrPem = "-----BEGIN CERTIFICATE REQUEST-----\n"
                .chunk_split(base64_encode($der), 64, "\n")
                ."-----END CERTIFICATE REQUEST-----\n";
            $config = OpenSsl::writeDomainConfig($domain);

            try {
                $certificate = openssl_csr_sign(
                    $csrPem,
                    $ca['certificate'],
                    openssl_pkey_get_private($ca['key']),
                    90,
                    ['config' => $config, 'digest_alg' => 'sha256', 'x509_extensions' => 'v3_req'],
                );
                if ($certificate === false) {
                    return Http::response(['type' => 'urn:ietf:params:acme:error:badCSR', 'detail' => 'Could not sign the CSR'], 400, $headers);
                }
                openssl_x509_export($certificate, $state->certificate);
            } finally {
                @unlink($config);
            }

            $state->finalized = true;

            return Http::response(['status' => 'processing'], 200, $headers);
        }

        if ($path === '/cert/1') {
            return Http::response($state->certificate, 200, $headers + ['Content-Type' => 'application/pem-certificate-chain']);
        }

        return Http::response(['type' => 'urn:ietf:params:acme:error:malformed', 'detail' => 'Unexpected '.$method.' '.$path], 400, $headers);
    };
}

function acmeState(string $challengeType): object
{
    return (object) [
        'challenged' => false,
        'finalized' => false,
        'certificate' => '',
        'calls' => [],
        'txt' => null,
        'record_name' => null,
        'record_created' => false,
        'record_deleted' => false,
        'challenge_type' => $challengeType,
    ];
}

function configureAcme(): void
{
    config()->set('pterodactyl.custom_domains.acme.directory', 'https://acme.test/directory');
    config()->set('pterodactyl.custom_domains.acme.timeout', 5);
    config()->set('pterodactyl.custom_domains.acme.poll_interval_ms', 1);
    config()->set('pterodactyl.custom_domains.dns.timeout', 5);
    config()->set('pterodactyl.custom_domains.dns.poll_interval_ms', 1);
}

test('owner can add, list, and delete a custom domain with DNS target details', function (): void {
    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    $response = $this->actingAs($user)->postJson(domainUrl($server), [
        'domain' => 'https://App.Example.com/path',
    ]);

    $allocation = $server->allocation;
    $expectedHost = $allocation->ip_alias ?: $allocation->ip;

    $response->assertCreated()
        ->assertJsonPath('object', 'custom_domain')
        ->assertJsonPath('attributes.domain', 'app.example.com')
        ->assertJsonPath('attributes.ssl_mode', 'none')
        ->assertJsonPath('attributes.ssl_status', 'none')
        ->assertJsonPath('attributes.has_certificate', false)
        ->assertJsonPath('attributes.certificate', null)
        ->assertJsonPath('attributes.target.dns.type', 'A')
        ->assertJsonPath('attributes.target.dns.name', 'app.example.com')
        ->assertJsonPath('attributes.target.dns.value', $expectedHost)
        ->assertJsonPath('attributes.target.host', $server->node->fqdn)
        ->assertJsonPath('attributes.target.ip', $expectedHost)
        ->assertJsonPath('attributes.target.port', $allocation->port)
        ->assertJsonPath('attributes.last_error', null);

    $domain = CustomDomain::query()->sole();
    expect($domain->server_id)->toBe($server->id)
        ->and($domain->created_by)->toBe($user->id)
        ->and($domain->allocation_id)->toBe($server->allocation_id)
        ->and($domain->domain)->toBe('app.example.com');

    $this->actingAs($user)->getJson(domainUrl($server))
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.attributes.domain', 'app.example.com');

    $this->actingAs($user)->postJson(domainUrl($server), ['domain' => 'app.example.com'])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', 'domain')
        ->assertJsonPath('errors.0.detail', 'This domain is already configured.');

    $this->actingAs($user)->deleteJson(domainUrl($server, $domain))->assertNoContent();
    expect(CustomDomain::query()->count())->toBe(0);
});

test('rejects invalid domains and allocations from another server', function (): void {
    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    foreach (['localhost', '*.example.com', '203.0.113.10', 'bad_domain.com'] as $invalid) {
        $this->actingAs($user)->postJson(domainUrl($server), ['domain' => $invalid])
            ->assertUnprocessable()
            ->assertJsonPath('errors.0.meta.source_field', 'domain');
    }

    $otherServer = $this->createServerModel();
    $this->actingAs($user)->postJson(domainUrl($server), [
        'domain' => 'app.example.com',
        'allocation_id' => $otherServer->allocation_id,
    ])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', 'allocation_id');

    expect(CustomDomain::query()->count())->toBe(0);
});

test('imports a certificate and private key and only exposes the key on the certificate endpoint', function (): void {
    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $pair = pairFor('app.example.com');

    $created = $this->actingAs($user)->postJson(domainUrl($server), ['domain' => 'app.example.com'])->assertCreated();
    $id = (int) $created->json('attributes.id');

    $response = $this->actingAs($user)->postJson(domainUrl($server, null, $id.'/certificate/import'), [
        'certificate' => str_replace("\n", "\r\n", $pair['certificate'])."\r\n",
        'private_key' => $pair['private_key'],
    ]);

    $response->assertOk()
        ->assertJsonPath('attributes.ssl_mode', 'imported')
        ->assertJsonPath('attributes.ssl_status', 'active')
        ->assertJsonPath('attributes.has_certificate', true)
        ->assertJsonPath('attributes.certificate.issuer', 'app.example.com')
        ->assertJsonPath('attributes.certificate.subject', 'app.example.com')
        ->assertJsonPath('attributes.certificate.domains', ['app.example.com'])
        ->assertJsonPath('attributes.certificate.expired', false)
        ->assertJsonMissingPath('attributes.private_key')
        ->assertJsonMissingPath('attributes.certificate_pem');

    expect($response->getContent())->not->toContain('BEGIN PRIVATE KEY')
        ->and($response->getContent())->not->toContain('BEGIN CERTIFICATE');

    $domain = CustomDomain::query()->findOrFail($id);
    expect($domain->certificate)->toContain('BEGIN CERTIFICATE')
        ->and($domain->private_key)->toBe($pair['private_key'])
        ->and($domain->certificate)->not->toContain("\r");

    $raw = DB::table('custom_domains')->where('id', $domain->id)->first();
    expect($raw->private_key)->not->toContain('PRIVATE KEY')
        ->and($raw->certificate)->not->toContain('BEGIN CERTIFICATE');

    $list = $this->actingAs($user)->getJson(domainUrl($server))->assertOk();
    expect($list->getContent())->not->toContain('BEGIN PRIVATE KEY')
        ->and($list->getContent())->not->toContain('BEGIN CERTIFICATE');

    $certificate = $this->actingAs($user)->getJson(domainUrl($server, null, $id.'/certificate'));
    $certificate->assertOk()
        ->assertJsonPath('object', 'custom_domain_certificate')
        ->assertJsonPath('attributes.certificate', $domain->certificate)
        ->assertJsonPath('attributes.private_key', $pair['private_key']);
    expect($certificate->headers->get('Cache-Control'))->toContain('no-store');

    $this->actingAs($user)->deleteJson(domainUrl($server, null, $id.'/certificate'))
        ->assertOk()
        ->assertJsonPath('attributes.ssl_mode', 'none')
        ->assertJsonPath('attributes.ssl_status', 'none')
        ->assertJsonPath('attributes.has_certificate', false)
        ->assertJsonPath('attributes.certificate', null);

    expect($domain->refresh()->certificate)->toBeNull()
        ->and($domain->private_key)->toBeNull();

    $other = pairFor('other.example.com');
    $this->actingAs($user)->postJson(domainUrl($server, null, $id.'/certificate/import'), [
        'certificate' => $other['certificate'],
        'private_key' => $other['private_key'],
    ])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', 'certificate')
        ->assertJsonPath('errors.0.detail', 'The certificate does not cover app.example.com. It was issued for: other.example.com.');

    $this->actingAs($user)->postJson(domainUrl($server, null, $id.'/certificate/import'), [
        'certificate' => $pair['certificate'],
        'private_key' => $other['private_key'],
    ])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', 'private_key')
        ->assertJsonPath('errors.0.detail', 'The private key does not match the certificate.');

    expect($domain->refresh()->certificate)->toBeNull();
});

test('issues a Let\'s Encrypt certificate with HTTP-01 and cleans up the challenge', function (): void {
    configureAcme();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $domain = CustomDomain::factory()->for($server)->create(['domain' => 'app.example.com']);
    $state = acmeState('http-01');
    $ca = testCa();

    Http::fake(fakeAcmeHandler('app.example.com', 'http-01', $state, $ca));

    $response = $this->actingAs($user)->postJson(domainUrl($server, $domain, 'certificate/issue'), [
        'method' => 'http',
    ]);

    $response->assertOk()
        ->assertJsonPath('attributes.ssl_mode', 'letsencrypt')
        ->assertJsonPath('attributes.ssl_status', 'active')
        ->assertJsonPath('attributes.has_certificate', true)
        ->assertJsonPath('attributes.certificate.issuer', 'Test ACME CA')
        ->assertJsonPath('attributes.certificate.domains', ['app.example.com'])
        ->assertJsonPath('attributes.certificate.expired', false)
        ->assertJsonPath('attributes.last_error', null);

    expect($response->json('attributes.certificate.expires_at'))->not->toBeNull()
        ->and($response->json('attributes.certificate.fingerprint'))->toMatch('/^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/');

    $domain->refresh();
    expect($domain->certificate)->toContain('BEGIN CERTIFICATE')
        ->and($domain->private_key)->toContain('PRIVATE KEY-----')
        ->and(app(AcmeChallengeStore::class)->get('token-1234567890abcdef'))->toBeNull()
        ->and($state->calls)->toContain('POST /challenge/1')
        ->and($state->calls)->toContain('POST /finalize/1');

    $raw = DB::table('custom_domains')->where('id', $domain->id)->first();
    expect($raw->private_key)->not->toContain('PRIVATE KEY');
});

test('issues a certificate through Cloudflare DNS-01 and removes the TXT record', function (): void {
    configureAcme();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $domain = CustomDomain::factory()->for($server)->create(['domain' => 'app.example.com']);
    $state = acmeState('dns-01');
    $ca = testCa();

    Http::fake(fakeAcmeHandler('app.example.com', 'dns-01', $state, $ca));

    $this->actingAs($user)->postJson(domainUrl($server, $domain, 'certificate/issue'), ['method' => 'cloudflare'])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', 'dns_api_token');

    $response = $this->actingAs($user)->postJson(domainUrl($server, $domain, 'certificate/issue'), [
        'method' => 'cloudflare',
        'dns_api_token' => 'cf-secret-token',
    ]);

    $response->assertOk()
        ->assertJsonPath('attributes.ssl_mode', 'letsencrypt')
        ->assertJsonPath('attributes.ssl_status', 'active')
        ->assertJsonPath('attributes.has_certificate', true)
        ->assertJsonPath('attributes.certificate.domains', ['app.example.com']);

    expect($state->record_name)->toBe('_acme-challenge.app.example.com')
        ->and($state->record_created)->toBeTrue()
        ->and($state->record_deleted)->toBeTrue()
        ->and($state->calls)->toContain('POST /client/v4/zones/zone1/dns_records')
        ->and($state->calls)->toContain('DELETE /client/v4/zones/zone1/dns_records/rec1');
});

test('records a failed issuance and returns an error the UI can show', function (): void {
    configureAcme();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $domain = CustomDomain::factory()->for($server)->create(['domain' => 'app.example.com']);

    Http::fake(function (Request $request) {
        $path = (string) parse_url($request->url(), PHP_URL_PATH);
        $headers = ['Replay-Nonce' => 'nonce-1'];

        return match ([$request->method(), $path]) {
            ['GET', '/directory'] => Http::response([
                'newNonce' => 'https://acme.test/new-nonce',
                'newAccount' => 'https://acme.test/new-account',
                'newOrder' => 'https://acme.test/new-order',
            ], 200, $headers),
            ['HEAD', '/new-nonce'] => Http::response('', 200, $headers),
            ['POST', '/new-account'] => Http::response(['status' => 'valid'], 201, $headers + ['Location' => 'https://acme.test/acct/1']),
            ['POST', '/new-order'] => Http::response([
                'type' => 'urn:ietf:params:acme:error:rateLimited',
                'detail' => 'Rate limit exceeded',
            ], 429, $headers),
            default => Http::response(['detail' => 'Unexpected request'], 500, $headers),
        };
    });

    $this->actingAs($user)->postJson(domainUrl($server, $domain, 'certificate/issue'), ['method' => 'http'])
        ->assertStatus(400)
        ->assertJsonPath('errors.0.detail', "Let's Encrypt request failed: Rate limit exceeded");

    $domain->refresh();
    expect($domain->ssl_status)->toBe('failed')
        ->and($domain->last_error)->toBe("Let's Encrypt request failed: Rate limit exceeded")
        ->and($domain->certificate)->toBeNull();
});

test('custom domains require settings.domains and cannot be accessed through another server', function (): void {
    /** @var Server $server */
    [$reader, $server] = $this->generateTestAccount([Permissions::FileRead->value]);
    $domain = CustomDomain::factory()->for($server)->create();

    $this->actingAs($reader)->getJson(domainUrl($server))->assertForbidden();
    $this->actingAs($reader)->postJson(domainUrl($server), ['domain' => 'app.example.com'])->assertForbidden();
    $this->actingAs($reader)->deleteJson(domainUrl($server, $domain))->assertForbidden();

    [$manager, $managerServer] = $this->generateTestAccount([Permissions::SettingsDomains->value]);
    $this->actingAs($manager)->getJson(domainUrl($managerServer))->assertOk();
    $this->actingAs($manager)->postJson(domainUrl($managerServer), ['domain' => 'app.example.com'])
        ->assertCreated()
        ->assertJsonPath('attributes.domain', 'app.example.com');

    [$owner, $ownerServer] = $this->generateTestAccount();
    $otherServer = $this->createServerModel();
    $otherDomain = CustomDomain::factory()->for($otherServer)->create();

    $this->actingAs($owner)->deleteJson(domainUrl($ownerServer, $otherDomain))->assertNotFound();
    $this->actingAs($owner)->getJson(domainUrl($ownerServer, $otherDomain, 'certificate'))->assertNotFound();
});

test('http-01 challenge files are served publicly', function (): void {
    $store = app(AcmeChallengeStore::class);
    $token = 'test-token-1234567890abcdef';
    $store->put($token, 'token-value.thumbprint');

    try {
        $response = $this->get('/.well-known/acme-challenge/'.$token);
        $response->assertOk()
            ->assertHeader('Content-Type', 'text/plain; charset=utf-8');
        expect($response->getContent())->toBe('token-value.thumbprint');

        $this->get('/.well-known/acme-challenge/unknown-token-1234567890')->assertNotFound();
    } finally {
        $store->delete($token);
    }
});
