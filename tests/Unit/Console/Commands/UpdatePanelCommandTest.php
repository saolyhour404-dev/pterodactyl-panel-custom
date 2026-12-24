<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Console\Commands\UpdatePanelCommandTest;

use Illuminate\Process\Exceptions\ProcessFailedException;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Process;
use InvalidArgumentException;
use Pterodactyl\Tests\TestCase;

uses(TestCase::class);

test('p:update runs migrations, seeds eggs, clears caches and comes back online with --skip-download', function (): void {
    Process::fake();

    expect(Artisan::call('p:update', [
        '--yes' => true,
        '--skip-download' => true,
        '--skip-composer' => true,
        '--no-chown' => true,
        '--no-restart' => true,
    ]))->toBe(0);

    Process::assertNotRan(fn (PendingProcess $process): bool => in_array($process->command[0], ['curl', 'tar', 'composer'], true));
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'down', '--no-interaction']);
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'migrate', '--no-interaction', '--force']);
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'db:seed', '--no-interaction', '--class=EggSeeder', '--force']);
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'optimize:clear', '--no-interaction']);
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'queue:restart', '--no-interaction']);
    Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'up', '--no-interaction']);

    expect(Artisan::output())->toContain('Panel has been successfully updated.');
});

test('p:update downloads the configured repository branch by default', function (): void {
    config()->set('pterodactyl.updates.repository', 'saolyhour404-dev/pterodactyl-panel-custom');
    config()->set('pterodactyl.updates.branch', 'main');
    Process::fake(fn (PendingProcess $process) => Process::result(errorOutput: 'network failed', exitCode: 1));

    expect(fn () => Artisan::call('p:update', [
        '--yes' => true,
        '--skip-composer' => true,
        '--no-chown' => true,
        '--no-restart' => true,
    ]))->toThrow(ProcessFailedException::class);

    Process::assertRan(fn (PendingProcess $process): bool => $process->command[0] === 'curl'
        && end($process->command) === 'https://github.com/saolyhour404-dev/pterodactyl-panel-custom/archive/refs/heads/main.tar.gz');
    Process::assertNotRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'down', '--no-interaction']);
});

test('p:update supports a custom repository and branch', function (): void {
    Process::fake(fn (PendingProcess $process) => Process::result(errorOutput: 'network failed', exitCode: 1));

    expect(fn () => Artisan::call('p:update', [
        '--yes' => true,
        '--repo' => 'custom/panel',
        '--branch' => 'release/test',
        '--skip-composer' => true,
        '--no-chown' => true,
        '--no-restart' => true,
    ]))->toThrow(ProcessFailedException::class);

    Process::assertRan(fn (PendingProcess $process): bool => $process->command[0] === 'curl'
        && end($process->command) === 'https://github.com/custom/panel/archive/refs/heads/release/test.tar.gz');
});

test('p:update rejects invalid repository and branch values before running anything', function (array $options, string $message): void {
    Process::fake();

    expect(fn () => Artisan::call('p:update', [
        '--yes' => true,
        '--skip-composer' => true,
        '--no-chown' => true,
        '--no-restart' => true,
        ...$options,
    ]))->toThrow(InvalidArgumentException::class, $message);

    Process::assertNothingRan();
})->with([
    'invalid repo' => [['--repo' => 'not a repo'], '--repo must be a GitHub repository'],
    'invalid branch' => [['--branch' => '../main'], '--branch may only contain'],
]);

test('p:update accepts a direct archive URL', function (): void {
    Process::fake(fn (PendingProcess $process) => Process::result(errorOutput: 'network failed', exitCode: 1));

    expect(fn () => Artisan::call('p:update', [
        '--yes' => true,
        '--url' => 'https://example.test/panel-main.tar.gz',
        '--repo' => 'ignored/repository',
        '--skip-composer' => true,
        '--no-chown' => true,
        '--no-restart' => true,
    ]))->toThrow(ProcessFailedException::class);

    Process::assertRan(fn (PendingProcess $process): bool => $process->command[0] === 'curl'
        && end($process->command) === 'https://example.test/panel-main.tar.gz');
});
