<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Domains;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use RuntimeException;

/**
 * Creates and removes the DNS TXT records needed for ACME DNS-01 validation.
 */
final class CloudflareDnsClient
{
    private const string BASE_URL = 'https://api.cloudflare.com/client/v4';

    private const string DOH_URL = 'https://cloudflare-dns.com/dns-query';

    /**
     * @return array{zone_id: string, record_id: string}
     */
    public function createTxtRecord(string $token, string $domain, string $value): array
    {
        $zoneId = $this->findZoneId($token, $domain);
        $name = '_acme-challenge.'.$domain;

        $response = Http::withToken($token)
            ->acceptJson()
            ->timeout(15)
            ->post(self::BASE_URL.'/zones/'.$zoneId.'/dns_records', [
                'type' => 'TXT',
                'name' => $name,
                'content' => $value,
                'ttl' => 120,
                'comment' => 'Pterodactyl ACME validation',
            ]);

        $data = $this->decode($response);
        $result = $data['result'] ?? null;
        $recordId = is_array($result) ? ($result['id'] ?? null) : null;
        if (! $response->successful() || ($data['success'] ?? false) !== true || ! is_string($recordId) || $recordId === '') {
            throw new RuntimeException('Cloudflare could not create the DNS validation record: '.$this->errorMessage($response, $data));
        }

        return ['zone_id' => $zoneId, 'record_id' => $recordId];
    }

    public function deleteTxtRecord(string $token, string $zoneId, string $recordId): void
    {
        $response = Http::withToken($token)
            ->acceptJson()
            ->timeout(15)
            ->delete(self::BASE_URL.'/zones/'.$zoneId.'/dns_records/'.$recordId);

        if (! $response->successful()) {
            $data = $this->decode($response);

            throw new RuntimeException('Cloudflare could not delete the DNS validation record: '.$this->errorMessage($response, $data));
        }
    }

    public function waitForTxtRecord(string $domain, string $value): void
    {
        $name = '_acme-challenge.'.$domain;
        $timeoutMs = max(0, (int) config('pterodactyl.custom_domains.dns.timeout', 60) * 1000);
        $intervalMs = max(1, (int) config('pterodactyl.custom_domains.dns.poll_interval_ms', 2000));
        $attempts = $timeoutMs === 0 ? 1 : max(1, (int) ceil($timeoutMs / $intervalMs));

        for ($attempt = 0; $attempt < $attempts; $attempt++) {
            $response = Http::withHeaders(['Accept' => 'application/dns-json'])
                ->timeout(10)
                ->get(self::DOH_URL, ['name' => $name, 'type' => 'TXT']);

            if ($response->successful()) {
                $answers = $response->json('Answer');
                if (is_array($answers)) {
                    foreach ($answers as $answer) {
                        $record = is_array($answer) ? ($answer['data'] ?? null) : null;
                        if (is_string($record) && str_contains($record, $value)) {
                            return;
                        }
                    }
                }
            }

            if ($attempt < $attempts - 1) {
                Sleep::for($intervalMs)->milliseconds();
            }
        }

        throw new RuntimeException("The DNS TXT record for {$name} did not propagate in time. Check the domain's DNS settings and try again.");
    }

    private function findZoneId(string $token, string $domain): string
    {
        $candidate = $domain;
        $lastError = null;

        while (str_contains($candidate, '.')) {
            $response = Http::withToken($token)
                ->acceptJson()
                ->timeout(15)
                ->get(self::BASE_URL.'/zones', ['name' => $candidate, 'per_page' => 1]);

            $data = $this->decode($response);
            if (in_array($response->status(), [401, 403], true)) {
                throw new RuntimeException('Cloudflare rejected the API token: '.$this->errorMessage($response, $data));
            }

            if ($response->successful() && ($data['success'] ?? false) === true) {
                $results = $data['result'] ?? null;
                $first = is_array($results) ? ($results[0] ?? null) : null;
                $zoneId = is_array($first) ? ($first['id'] ?? null) : null;
                if (is_string($zoneId) && $zoneId !== '') {
                    return $zoneId;
                }
            } else {
                $lastError = $this->errorMessage($response, $data);
            }

            $position = mb_strpos($candidate, '.');
            if ($position === false) {
                break;
            }
            $candidate = mb_substr($candidate, $position + 1);
        }

        throw new RuntimeException('No Cloudflare zone was found for this domain.'.($lastError !== null ? ' '.$lastError : ''));
    }

    /**
     * @return array<string, mixed>
     */
    private function decode(Response $response): array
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
     * @param  array<string, mixed>  $data
     */
    private function errorMessage(Response $response, array $data): string
    {
        $errors = $data['errors'] ?? null;
        if (is_array($errors)) {
            foreach ($errors as $error) {
                $message = is_array($error) ? ($error['message'] ?? null) : null;
                if (is_string($message) && $message !== '') {
                    return $message;
                }
            }
        }

        return 'HTTP '.$response->status();
    }
}
