<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Database\BuiltinWebAppEggsTest;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Validator;
use Pterodactyl\Data\EggImportData;
use Pterodactyl\Http\Controllers\Api\Application\Sso\SsoController;
use Pterodactyl\Tests\TestCase;

uses(TestCase::class);

test('built-in web app eggs are valid importable definitions', function (string $file, string $name, string $image): void {
    $path = database_path('Seeders/eggs/web-apps/'.$file);

    expect($path)->toBeFile();

    $egg = EggImportData::fromJson(File::get($path));

    expect($egg->name)->toBe($name)
        ->and($egg->author)->toBe('saolyhour404-dev@users.noreply.github.com')
        ->and($egg->dockerImages)->toContain($image)
        ->and($egg->startup)->toBe('exec bash /home/container/.pterostack/start.sh')
        ->and($egg->configStop)->toBe('^SIGTERM')
        ->and(json_decode((string) $egg->configStartup, true))->toBe(['done' => '[PteroStack] READY'])
        ->and(json_decode((string) $egg->configFiles, true))->toBe([])
        ->and($egg->scriptEntry)->toBe('bash')
        ->and($egg->scriptInstall)->toStartWith("#!/bin/bash\n")
        ->and($egg->scriptContainer)->not->toBeEmpty()
        ->and($egg->variables)->not->toBeEmpty();
})->with([
    'mysql' => ['egg-mysql.json', 'MySQL (MariaDB 11.4)', 'ghcr.io/parkervcp/yolks:mariadb_11.4'],
    'redis' => ['egg-redis.json', 'Redis 7', 'ghcr.io/pterodactyl/yolks:redis_7'],
    'python' => ['egg-python-web-app.json', 'Python Web App', 'ghcr.io/pterodactyl/yolks:python_3.12'],
    'node' => ['egg-nodejs-web-app.json', 'Node.js Web App', 'ghcr.io/pterodactyl/yolks:nodejs_24'],
    'laravel' => ['egg-laravel-web-app.json', 'Laravel Web App', 'ghcr.io/pterodactyl/yolks:debian_bookworm'],
    'fullstack' => ['egg-fullstack-web-app.json', 'Full-Stack Web App (MySQL + Redis + Python/Laravel)', 'ghcr.io/parkervcp/yolks:mariadb_11.4'],
]);

test('the web app directory only contains the built-in web app egg definitions', function (): void {
    $files = collect(File::files(database_path('Seeders/eggs/web-apps')))
        ->map(fn ($file): string => $file->getFilename())
        ->sort()
        ->values()
        ->all();

    expect($files)->toBe([
        'egg-fullstack-web-app.json',
        'egg-laravel-web-app.json',
        'egg-mysql.json',
        'egg-nodejs-web-app.json',
        'egg-python-web-app.json',
        'egg-redis.json',
    ]);
});

test('every SSO egg alias points at a built-in web app egg name', function (): void {
    $names = collect(File::files(database_path('Seeders/eggs/web-apps')))
        ->map(fn ($file): string => EggImportData::fromJson(File::get($file->getPathname()))->name)
        ->all();

    foreach (SsoController::EGG_ALIASES as $target) {
        expect($names)->toContain($target);
    }
    foreach (['mysql', 'redis', 'python', 'node', 'laravel', 'fullstack'] as $alias) {
        expect(array_keys(SsoController::EGG_ALIASES))->toContain($alias);
    }
});

test('every web app egg default value passes its own validation rules', function (): void {
    foreach (File::files(database_path('Seeders/eggs/web-apps')) as $file) {
        $egg = EggImportData::fromJson(File::get($file->getPathname()));

        foreach ($egg->variables as $variable) {
            $validator = Validator::make(
                ['value' => $variable->defaultValue],
                ['value' => $variable->rules],
            );

            expect($validator->passes())->toBeTrue(
                "{$egg->name}: {$variable->environmentVariable} default '{$variable->defaultValue}' fails '{$variable->rules}': ".$validator->errors()->first('value'),
            );
        }
    }
});

test('the full stack egg defaults to routing Laravel and Python and supports the node stack', function (): void {
    $egg = EggImportData::fromJson(File::get(database_path('Seeders/eggs/web-apps/egg-fullstack-web-app.json')));

    $variables = collect($egg->variables)->keyBy(fn ($variable): string => $variable->environmentVariable);

    expect($variables['STACK']->defaultValue)->toBe('fullstack')
        ->and($variables['STACK']->rules)->toBe('required|in:fullstack,laravel,python,node')
        ->and($variables['MYSQL_DATABASE']->defaultValue)->toBe('app')
        ->and($variables['MYSQL_USER']->defaultValue)->toBe('app')
        ->and($variables['PYTHON_APP']->defaultValue)->toBe('main:app')
        ->and($variables['NODE_REPO']->defaultValue)->toBe('')
        ->and($variables['NODE_ENV']->defaultValue)->toBe('production')
        ->and($variables['AUTO_MIGRATE']->defaultValue)->toBe('1')
        ->and($egg->scriptInstall)->toContain('STACK="node"')
        ->and($egg->scriptInstall)->toContain('NODE_START_COMMAND');
});

test('the node web app egg installs npm dependencies, builds automatically, and starts on the allocation port', function (): void {
    $egg = EggImportData::fromJson(File::get(database_path('Seeders/eggs/web-apps/egg-nodejs-web-app.json')));

    $variables = collect($egg->variables)->keyBy(fn ($variable): string => $variable->environmentVariable);

    expect($variables['GIT_REPO']->defaultValue)->toBe('')
        ->and($variables['NODE_ENV']->defaultValue)->toBe('production')
        ->and($variables['START_COMMAND']->defaultValue)->toBe('')
        ->and($variables['BUILD_COMMAND']->defaultValue)->toBe('')
        ->and($variables['DB_HOST']->defaultValue)->toBe('127.0.0.1')
        ->and($variables['REDIS_HOST']->defaultValue)->toBe('127.0.0.1')
        ->and($egg->scriptInstall)->toContain('npm ci --include=dev')
        ->and($egg->scriptInstall)->toContain('npm run build')
        ->and($egg->scriptInstall)->toContain('Starter Node.js app')
        ->and($egg->scriptInstall)->toContain('PORT="${SERVER_PORT:-3000}"')
        ->and($egg->scriptInstall)->toContain('[PteroStack] READY');
});
