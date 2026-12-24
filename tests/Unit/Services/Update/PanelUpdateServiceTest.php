<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Services\Update\PanelUpdateServiceTest;

use Illuminate\Process\Exceptions\ProcessFailedException;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Pterodactyl\Services\Update\PanelUpdateService;
use Pterodactyl\Tests\TestCase;
use RuntimeException;

uses(TestCase::class);

function makeUpdateBasePath(): string
{
    $path = mb_rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.'panel-update-test-'.bin2hex(random_bytes(6));
    File::ensureDirectoryExists($path.'/bootstrap/cache');
    File::ensureDirectoryExists($path.'/storage/logs');
    File::ensureDirectoryExists($path.'/extensions');
    File::put($path.'/artisan', "old artisan\n");
    File::put($path.'/composer.json', '{}');
    File::put($path.'/composer.lock', '{}');
    File::put($path.'/.env', "APP_KEY=keep-me\nDB_PASSWORD=secret\n");
    File::put($path.'/bootstrap/cache/config.php', "<?php return [];\n");
    File::put($path.'/storage/logs/keep.log', "keep\n");
    File::put($path.'/extensions/keep.txt', "keep\n");
    File::put($path.'/custom-user-file.txt', "keep\n");

    return $path;
}

test('downloads an update, replaces runtime files, preserves data and runs migrations and seeds', function (): void {
    $base = makeUpdateBasePath();

    try {
        Process::fake(function (PendingProcess $process) {
            $command = $process->command;

            if ($command[0] === 'curl') {
                $index = array_search('--output', $command, true);
                $archive = is_int($index) ? ($command[$index + 1] ?? null) : null;
                if (is_string($archive)) {
                    File::put($archive, 'fake-archive');
                }

                return Process::result();
            }

            if ($command[0] === 'tar') {
                $index = array_search('--directory', $command, true);
                $directory = is_int($index) ? ($command[$index + 1] ?? null) : null;
                if (is_string($directory)) {
                    $root = $directory.'/pterodactyl-panel-custom-main';
                    foreach (['app/NewFeature', 'bootstrap/cache', 'config', 'database', 'packages', 'public/assets', 'resources', 'routes'] as $dir) {
                        File::ensureDirectoryExists($root.'/'.$dir);
                    }
                    File::put($root.'/artisan', "#!/usr/bin/env php\n");
                    File::put($root.'/composer.json', '{}');
                    File::put($root.'/composer.lock', '{}');
                    File::put($root.'/.env.example', "APP_ENV=production\n");
                    File::put($root.'/update-panel.sh', "#!/usr/bin/env bash\n");
                    File::put($root.'/public/assets/manifest.json', '{}');
                    File::put($root.'/app/NewFeature/ExampleCommand.php', "<?php // new\n");
                    File::put($root.'/config/new-feature.php', "<?php return [];\n");
                    File::put($root.'/resources/new-file.txt', "new\n");
                    File::put($root.'/public/new-asset.js', "new\n");
                }

                return Process::result();
            }

            return Process::result();
        });

        $output = [];
        $service = new PanelUpdateService;
        $service->update($base, [
            'url' => 'https://example.test/panel.tar.gz',
            'skip_composer' => true,
            'no_chown' => true,
            'no_restart' => true,
        ], function (string $line) use (&$output): void {
            $output[] = $line;
        });

        expect(File::get($base.'/app/NewFeature/ExampleCommand.php'))->toBe("<?php // new\n")
            ->and(File::get($base.'/config/new-feature.php'))->toContain('return []')
            ->and(File::get($base.'/resources/new-file.txt'))->toBe("new\n")
            ->and(File::get($base.'/public/new-asset.js'))->toBe("new\n")
            ->and(File::get($base.'/.env'))->toBe("APP_KEY=keep-me\nDB_PASSWORD=secret\n")
            ->and(File::get($base.'/storage/logs/keep.log'))->toBe("keep\n")
            ->and(File::get($base.'/extensions/keep.txt'))->toBe("keep\n")
            ->and(File::get($base.'/custom-user-file.txt'))->toBe("keep\n")
            ->and(File::exists($base.'/bootstrap/cache/config.php'))->toBeFalse();

        Process::assertRan(fn (PendingProcess $process): bool => $process->command[0] === 'curl'
            && end($process->command) === 'https://example.test/panel.tar.gz');
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'down', '--no-interaction']);
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'migrate', '--no-interaction', '--force']);
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'db:seed', '--no-interaction', '--class=EggSeeder', '--force']);
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'queue:restart', '--no-interaction']);
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'up', '--no-interaction']);
        Process::assertNotRan(fn (PendingProcess $process): bool => $process->command[0] === 'composer');
        expect(implode('', $output))->toContain('$update> '.PHP_BINARY.' artisan migrate');
    } finally {
        File::deleteDirectory($base);
    }
});

test('skip-download only runs migrations and cache maintenance', function (): void {
    $base = makeUpdateBasePath();

    try {
        Process::fake();

        $service = new PanelUpdateService;
        $service->update($base, [
            'skip_download' => true,
            'skip_composer' => true,
            'skip_seed' => true,
            'no_chown' => true,
            'no_restart' => true,
        ]);

        expect(File::get($base.'/artisan'))->toBe("old artisan\n")
            ->and(File::exists($base.'/bootstrap/cache/config.php'))->toBeFalse();

        Process::assertNotRan(fn (PendingProcess $process): bool => in_array($process->command[0], ['curl', 'tar', 'composer'], true));
        Process::assertNotRan(fn (PendingProcess $process): bool => $process->command[2] === 'db:seed');
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'migrate', '--no-interaction', '--force']);
        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'up', '--no-interaction']);
    } finally {
        File::deleteDirectory($base);
    }
});

test('keeps maintenance mode and reports it when a step fails', function (): void {
    $base = makeUpdateBasePath();

    try {
        Process::fake(function (PendingProcess $process) {
            if (($process->command[2] ?? null) === 'migrate') {
                return Process::result(errorOutput: 'Migration failed', exitCode: 1);
            }

            return Process::result();
        });

        $output = [];
        $service = new PanelUpdateService;
        $capture = function (string $line) use (&$output): void {
            $output[] = $line;
        };

        expect(fn () => $service->update($base, [
            'skip_download' => true,
            'skip_composer' => true,
            'no_chown' => true,
            'no_restart' => true,
        ], $capture))->toThrow(ProcessFailedException::class);

        Process::assertRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'down', '--no-interaction']);
        Process::assertNotRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'up', '--no-interaction']);
        expect(implode('', $output))->toContain('The Panel remains in maintenance mode.');
    } finally {
        File::deleteDirectory($base);
    }
});

test('rejects an archive that is not a Panel source before maintenance mode', function (): void {
    $base = makeUpdateBasePath();

    try {
        Process::fake(function (PendingProcess $process) {
            $command = $process->command;

            if ($command[0] === 'curl') {
                $index = array_search('--output', $command, true);
                $archive = is_int($index) ? ($command[$index + 1] ?? null) : null;
                if (is_string($archive)) {
                    File::put($archive, 'fake-archive');
                }
            }

            if ($command[0] === 'tar') {
                $index = array_search('--directory', $command, true);
                $directory = is_int($index) ? ($command[$index + 1] ?? null) : null;
                if (is_string($directory)) {
                    File::ensureDirectoryExists($directory.'/broken');
                    File::put($directory.'/broken/artisan', "<?php\n");
                }
            }

            return Process::result();
        });

        $service = new PanelUpdateService;

        expect(fn () => $service->update($base, [
            'url' => 'https://example.test/broken.tar.gz',
            'skip_composer' => true,
            'no_chown' => true,
            'no_restart' => true,
        ]))->toThrow(RuntimeException::class, 'missing required file: composer.json');

        Process::assertNotRan(fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'down', '--no-interaction']);
    } finally {
        File::deleteDirectory($base);
    }
});
