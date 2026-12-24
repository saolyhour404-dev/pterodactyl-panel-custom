<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Services\Domains\CustomDomainServiceTest;

use Illuminate\Validation\ValidationException;
use Pterodactyl\Services\Domains\CustomDomainService;
use Pterodactyl\Tests\TestCase;

uses(TestCase::class);

test('normalizes domain input', function (string $input, string $expected): void {
    $service = app(CustomDomainService::class);

    expect($service->normalizeDomain($input))->toBe($expected);
})->with([
    'plain' => ['app.example.com', 'app.example.com'],
    'uppercase and scheme' => ['https://App.Example.com/path?x=1', 'app.example.com'],
    'http scheme and port' => ['http://App.Example.com:8080', 'app.example.com'],
    'trailing dot and slash' => ['Example.COM./', 'example.com'],
    'idn' => ['bücher.example', 'xn--bcher-kva.example'],
]);

test('rejects invalid domains', function (string $input): void {
    $service = app(CustomDomainService::class);

    expect(fn () => $service->normalizeDomain($input))->toThrow(ValidationException::class);
})->with([
    'empty' => [''],
    'single label' => ['localhost'],
    'wildcard' => ['*.example.com'],
    'ip address' => ['203.0.113.10'],
    'leading hyphen' => ['-bad.example.com'],
    'underscore' => ['bad_domain.example.com'],
    'numeric tld' => ['example.123'],
    'too long label' => [str_repeat('a', 64).'.example.com'],
]);
