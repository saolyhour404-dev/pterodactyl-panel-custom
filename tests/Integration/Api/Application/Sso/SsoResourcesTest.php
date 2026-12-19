<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Api\Application\Sso\SsoResourcesTest;

use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Location;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Server;
use Pterodactyl\Tests\Integration\Api\Application\ApplicationApiIntegrationTestCase;
use Pterodactyl\Tests\Support\Fakes\FakeDaemonServer;

uses(ApplicationApiIntegrationTestCase::class);

test('sso resources list the built-in web app eggs and their aliases', function (): void {
    $response = $this->getJson('/api/application/sso/resources')->assertOk();

    $response->assertJsonPath('object', 'sso_resources')
        ->assertJsonPath('attributes.egg_aliases.mysql', 'MySQL (MariaDB 11.4)')
        ->assertJsonPath('attributes.egg_aliases.redis', 'Redis 7')
        ->assertJsonPath('attributes.egg_aliases.python', 'Python Web App')
        ->assertJsonPath('attributes.egg_aliases.node', 'Node.js Web App')
        ->assertJsonPath('attributes.egg_aliases.laravel', 'Laravel Web App')
        ->assertJsonPath('attributes.egg_aliases.php', 'PHP Web App')
        ->assertJsonPath('attributes.egg_aliases.static', 'Static Web App')
        ->assertJsonPath('attributes.egg_aliases.go', 'Go Web App')
        ->assertJsonPath('attributes.egg_aliases.java', 'Java Web App')
        ->assertJsonPath('attributes.egg_aliases.api', 'Python Web App')
        ->assertJsonPath('attributes.egg_aliases.fullstack', 'Full-Stack Web App (MySQL + Redis + Python/Laravel)');

    $webEggs = collect($response->json('attributes.eggs'))
        ->filter(fn (array $egg): bool => in_array('web-app', $egg['tags'], true))
        ->keyBy('name');

    expect($webEggs->keys()->sort()->values()->all())->toBe([
        'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'Go Web App',
        'Java Web App',
        'Laravel Web App',
        'MySQL (MariaDB 11.4)',
        'Node.js Web App',
        'PHP Web App',
        'Python Web App',
        'Redis 7',
        'Static Web App',
    ]);

    expect($webEggs['Full-Stack Web App (MySQL + Redis + Python/Laravel)']['default_image'])
        ->toBe('ghcr.io/parkervcp/yolks:mariadb_11.4')
        ->and($webEggs['Node.js Web App']['default_image'])
        ->toBe('ghcr.io/pterodactyl/yolks:nodejs_24')
        ->and($webEggs['PHP Web App']['default_image'])
        ->toBe('ghcr.io/pterodactyl/yolks:debian_bookworm')
        ->and($webEggs['Static Web App']['default_image'])
        ->toBe('ghcr.io/pterodactyl/yolks:nodejs_24')
        ->and($webEggs['Go Web App']['default_image'])
        ->toBe('ghcr.io/pterodactyl/yolks:debian_bookworm')
        ->and($webEggs['Java Web App']['default_image'])
        ->toBe('ghcr.io/pterodactyl/yolks:java_21');
});

test('sso deliver resolves the fullstack alias and provisions the all-in-one web app egg', function (): void {
    $daemon = new FakeDaemonServer;
    $node = Node::factory()->for(Location::factory())->create([
        'public' => true,
        'maintenance_mode' => false,
        'memory' => 4096,
        'memory_overallocate' => 0,
        'disk' => 20480,
        'disk_overallocate' => 0,
    ]);
    Allocation::factory()->for($node)->create();

    $response = $this->postJson('/api/application/sso/deliver', [
        'email' => 'webapp-customer@example.com',
        'name' => 'Customer Web App',
        'ram' => 2048,
        'cpu' => 150,
        'ssd' => 5120,
        'egg' => 'fullstack',
        'external_id' => 'web-order-1001',
        'start_on_completion' => true,
        'environment' => [
            'MYSQL_DATABASE' => 'customer_app',
            'MYSQL_USER' => 'customer_app',
            'APP_NAME' => 'Customer Web App',
            'PYTHON_REPO' => 'https://github.com/example/backend',
        ],
    ])->assertCreated();

    $response->assertJsonPath('object', 'sso_delivery')
        ->assertJsonPath('attributes.created', true)
        ->assertJsonPath('attributes.server.name', 'Customer Web App')
        ->assertJsonPath('attributes.server.egg.name', 'Full-Stack Web App (MySQL + Redis + Python/Laravel)')
        ->assertJsonPath('attributes.server.limits.memory', 2048)
        ->assertJsonPath('attributes.server.limits.disk', 5120);

    $server = Server::query()->where('external_id', 'web-order-1001')->sole();
    $environment = $server->egg->variables()->pluck('default_value', 'env_variable')->all();
    $overrides = $server->serverVariables()->with('variable')->get()
        ->mapWithKeys(fn ($variable): array => [$variable->variable->env_variable => $variable->variable_value])
        ->all();

    expect($server->egg->name)->toBe('Full-Stack Web App (MySQL + Redis + Python/Laravel)')
        ->and($environment['STACK'])->toBe('fullstack')
        ->and($overrides['STACK'])->toBe('fullstack')
        ->and($overrides['MYSQL_DATABASE'])->toBe('customer_app')
        ->and($overrides['MYSQL_USER'])->toBe('customer_app')
        ->and($overrides['APP_NAME'])->toBe('Customer Web App')
        ->and($overrides['PYTHON_REPO'])->toBe('https://github.com/example/backend')
        ->and($overrides['MYSQL_PASSWORD'])->toBe('')
        ->and($overrides['AUTO_MIGRATE'])->toBe('1');

    $daemon->assertCreatedWith(true);

    // Retrying with the same external_id is idempotent and returns the existing server.
    $this->postJson('/api/application/sso/deliver', [
        'email' => 'webapp-customer@example.com',
        'ram' => 2048,
        'ssd' => 5120,
        'egg' => 'fullstack',
        'external_id' => 'web-order-1001',
    ])->assertOk()->assertJsonPath('attributes.created', false)->assertJsonPath('attributes.server.id', $server->id);

    expect(Server::query()->where('external_id', 'web-order-1001')->count())->toBe(1);
});

test('sso deliver rejects an unknown egg alias with 422', function (): void {
    $this->postJson('/api/application/sso/deliver', [
        'email' => 'webapp-customer@example.com',
        'ram' => 1024,
        'ssd' => 2048,
        'egg' => 'not-an-egg-alias',
    ])->assertUnprocessable()->assertJsonPath('errors.0.meta.source_field', 'egg');

    expect(Server::query()->count())->toBe(0);
});
