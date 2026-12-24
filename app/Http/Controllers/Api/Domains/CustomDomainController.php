<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Domains;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\Domains\ImportCustomDomainCertificateRequest;
use Pterodactyl\Http\Requests\Api\Domains\IssueCustomDomainCertificateRequest;
use Pterodactyl\Http\Requests\Api\Domains\ManageCustomDomainRequest;
use Pterodactyl\Http\Requests\Api\Domains\StoreCustomDomainRequest;
use Pterodactyl\Http\Requests\Api\Domains\ViewCustomDomainRequest;
use Pterodactyl\Models\CustomDomain;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Domains\CustomDomainService;

class CustomDomainController extends ClientApiController
{
    public function index(ViewCustomDomainRequest $request, Server $server): JsonResponse
    {
        $server->loadMissing(['node', 'allocation']);
        $domains = $server->customDomains()->with('allocation')->orderBy('id')->get();

        return new JsonResponse([
            'object' => 'list',
            'data' => $domains->map(fn (CustomDomain $domain): array => $this->domainPayload($domain, $server))->values()->all(),
        ]);
    }

    public function store(StoreCustomDomainRequest $request, CustomDomainService $service, Server $server): JsonResponse
    {
        $domain = $service->create($server, $request->user(), $request->validated());
        $server->loadMissing(['node', 'allocation']);

        return new JsonResponse($this->domainPayload($domain, $server), Response::HTTP_CREATED);
    }

    public function delete(ManageCustomDomainRequest $request, CustomDomainService $service, Server $server, CustomDomain $customDomain): JsonResponse
    {
        $service->delete($customDomain);

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    public function importCertificate(
        ImportCustomDomainCertificateRequest $request,
        CustomDomainService $service,
        Server $server,
        CustomDomain $customDomain,
    ): JsonResponse {
        $validated = $request->validated();
        $certificate = $validated['certificate'] ?? null;
        $privateKey = $validated['private_key'] ?? null;

        $domain = $service->importCertificate(
            $customDomain,
            is_string($certificate) ? $certificate : '',
            is_string($privateKey) ? $privateKey : '',
        );
        $server->loadMissing(['node', 'allocation']);

        return new JsonResponse($this->domainPayload($domain, $server));
    }

    public function issueCertificate(
        IssueCustomDomainCertificateRequest $request,
        CustomDomainService $service,
        Server $server,
        CustomDomain $customDomain,
    ): JsonResponse {
        $validated = $request->validated();
        $method = is_string($validated['method'] ?? null) ? $validated['method'] : 'http';
        $token = is_string($validated['dns_api_token'] ?? null) ? $validated['dns_api_token'] : null;

        $domain = $service->issueCertificate($customDomain, $method, $token);
        $server->loadMissing(['node', 'allocation']);

        return new JsonResponse($this->domainPayload($domain, $server));
    }

    public function removeCertificate(
        ManageCustomDomainRequest $request,
        CustomDomainService $service,
        Server $server,
        CustomDomain $customDomain,
    ): JsonResponse {
        $domain = $service->removeCertificate($customDomain);
        $server->loadMissing(['node', 'allocation']);

        return new JsonResponse($this->domainPayload($domain, $server));
    }

    public function certificate(
        ManageCustomDomainRequest $request,
        CustomDomainService $service,
        Server $server,
        CustomDomain $customDomain,
    ): JsonResponse {
        $bundle = $service->certificateBundle($customDomain);

        return new JsonResponse([
            'object' => 'custom_domain_certificate',
            'attributes' => [
                'certificate' => $bundle['certificate'],
                'private_key' => $bundle['private_key'],
            ],
        ], Response::HTTP_OK, ['Cache-Control' => 'no-store, private']);
    }

    /**
     * @return array<string, mixed>
     */
    private function domainPayload(CustomDomain $domain, Server $server): array
    {
        $certificate = null;
        if ($domain->hasCertificate()) {
            $certificate = [
                'issuer' => $domain->issuer,
                'subject' => $domain->subject,
                'domains' => $domain->domains ?? [],
                'fingerprint' => $domain->fingerprint,
                'issued_at' => $domain->certificate_issued_at?->toAtomString(),
                'expires_at' => $domain->certificate_expires_at?->toAtomString(),
                'expired' => $domain->isCertificateExpired(),
            ];
        }

        return [
            'object' => CustomDomain::RESOURCE_NAME,
            'attributes' => [
                'id' => $domain->id,
                'domain' => $domain->domain,
                'allocation_id' => $domain->allocation_id ?? $server->allocation_id,
                'ssl_mode' => $domain->ssl_mode,
                'ssl_status' => $domain->ssl_status,
                'has_certificate' => $domain->hasCertificate(),
                'certificate' => $certificate,
                'target' => $this->targetPayload($domain, $server),
                'last_error' => $domain->last_error,
                'created_at' => $domain->created_at?->toAtomString(),
                'updated_at' => $domain->updated_at?->toAtomString(),
            ],
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function targetPayload(CustomDomain $domain, Server $server): ?array
    {
        $allocation = $domain->allocation ?? $server->allocation;
        if ($allocation === null) {
            return null;
        }

        $node = $server->node;
        $nodeHost = $node->fqdn;
        $ip = $allocation->ip_alias ?: $allocation->ip;
        $nodeIsDomain = $nodeHost !== '' && filter_var($nodeHost, FILTER_VALIDATE_IP) === false;
        $host = $nodeIsDomain ? $nodeHost : ($ip !== '' ? $ip : $nodeHost);

        $dns = null;
        if ($host !== '') {
            $dns = [
                'type' => $nodeIsDomain ? 'CNAME' : 'A',
                'name' => $domain->domain,
                'value' => $host,
            ];
        }

        return [
            'allocation_id' => $allocation->id,
            'host' => $nodeHost,
            'ip' => $ip,
            'port' => $allocation->port,
            'scheme' => $node->scheme,
            'address' => $host !== '' ? sprintf('%s:%d', $host, $allocation->port) : null,
            'dns' => $dns,
        ];
    }
}
