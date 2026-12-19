<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Nodes;

use InvalidArgumentException;

/**
 * Self-contained node deployment key used by install-node.sh.
 *
 * The token embeds the Panel URL alongside the regular Application API key so a
 * node VPS can be installed with only --api-key (no --panel-url flag required).
 */
final class NodeDeployKey
{
    public const string PREFIX = 'ptdeploy_';

    public const string INSTALLER_URL = 'https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh';

    public static function encode(string $panelUrl, string $apiKey): string
    {
        $panelUrl = mb_rtrim(mb_trim($panelUrl), '/');
        $apiKey = mb_trim($apiKey);

        if ($panelUrl === '' || $apiKey === '') {
            throw new InvalidArgumentException('Both the Panel URL and API key are required to build a node deploy key.');
        }

        $payload = base64_encode($panelUrl."\n".$apiKey);

        return self::PREFIX.mb_rtrim(strtr($payload, '+/', '-_'), '=');
    }

    /**
     * @return array{panel_url: string, api_key: string}
     */
    public static function decode(string $token): array
    {
        if (! str_starts_with($token, self::PREFIX)) {
            throw new InvalidArgumentException('The node deploy key is missing its deploy prefix.');
        }

        $encoded = strtr(mb_substr($token, mb_strlen(self::PREFIX)), '-_', '+/');
        $remainder = mb_strlen($encoded) % 4;

        if ($remainder !== 0) {
            $encoded .= str_repeat('=', 4 - $remainder);
        }

        $decoded = base64_decode($encoded, true);

        if ($decoded === false || ! str_contains($decoded, "\n")) {
            throw new InvalidArgumentException('The node deploy key payload is invalid.');
        }

        [$panelUrl, $apiKey] = explode("\n", $decoded, 2);

        if ($panelUrl === '' || $apiKey === '') {
            throw new InvalidArgumentException('The node deploy key payload is incomplete.');
        }

        return [
            'panel_url' => $panelUrl,
            'api_key' => $apiKey,
        ];
    }

    public static function command(string $deployKey, bool $allowInsecure = false): string
    {
        $command = sprintf(
            'curl -fsSL %s | sudo bash -s -- --api-key %s',
            self::INSTALLER_URL,
            $deployKey,
        );

        return $allowInsecure ? $command.' --allow-insecure' : $command;
    }
}
