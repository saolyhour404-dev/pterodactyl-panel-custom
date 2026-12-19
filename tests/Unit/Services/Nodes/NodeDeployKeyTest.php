<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Services\Nodes\NodeDeployKeyTest;

use InvalidArgumentException;
use Pterodactyl\Services\Nodes\NodeDeployKey;
use Pterodactyl\Tests\TestCase;

uses(TestCase::class);

test('node deploy key round trips the panel url and api key', function () {
    $deployKey = NodeDeployKey::encode('https://panel.example.com/', 'ptla_1234567890abcdef');

    expect($deployKey)->toStartWith(NodeDeployKey::PREFIX)
        ->and($deployKey)->not->toContain('=')
        ->and($deployKey)->not->toContain('/')
        ->and($deployKey)->not->toContain('+')
        ->and(NodeDeployKey::decode($deployKey))->toBe([
            'panel_url' => 'https://panel.example.com',
            'api_key' => 'ptla_1234567890abcdef',
        ]);
});

test('node deploy key rejects malformed tokens', function (string $token) {
    expect(fn (): array => NodeDeployKey::decode($token))->toThrow(InvalidArgumentException::class);
})->with([
    'plain api key' => ['ptla_1234567890abcdef'],
    'empty payload' => ['ptdeploy_'],
    'invalid base64' => ['ptdeploy_***'],
]);

test('node deploy command does not require a panel url flag', function () {
    $command = NodeDeployKey::command('ptdeploy_example');

    expect($command)->toContain('--api-key ptdeploy_example')
        ->and($command)->not->toContain('--panel-url')
        ->and(NodeDeployKey::command('ptdeploy_example', true))->toEndWith(' --allow-insecure');
});
