<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Api\Admin\Themes\BuiltinThemesTest;

use Illuminate\Support\Facades\File;
use Pterodactyl\Models\Extension;
use Pterodactyl\Models\ExtensionSetting;
use Pterodactyl\Services\Extensions\ExtensionCompatibility;
use Pterodactyl\Services\Extensions\ExtensionManifestValidator;
use Pterodactyl\Services\Extensions\ExtensionRepository;
use Pterodactyl\Services\Themes\BuiltinThemes;
use Pterodactyl\Services\Themes\ThemeRepository;
use Pterodactyl\Tests\Integration\Api\Admin\AdminApiIntegrationTestCase;

uses(AdminApiIntegrationTestCase::class);

beforeEach(function (): void {
    $this->baseDirectory = sys_get_temp_dir().DIRECTORY_SEPARATOR.'ptero-builtin-themes-'.uniqid();
    config([
        'extensions.enabled' => true,
        'extensions.directory' => $this->baseDirectory.'/extensions',
        'extensions.assets_directory' => $this->baseDirectory.'/assets',
        'extensions.builtin_themes_directory' => resource_path('themes'),
    ]);
    app(BuiltinThemes::class)->flush();
    app(ExtensionRepository::class)->flushDiscovery();
});

afterEach(function (): void {
    app(BuiltinThemes::class)->flush();
    app(ExtensionRepository::class)->flushDiscovery();
    File::deleteDirectory($this->baseDirectory);
});

/** @return array<string, array<string, mixed>> theme attributes keyed by id */
function listedThemes(array $data): array
{
    return array_column(array_column($data, 'attributes'), null, 'id');
}

test('lists the shipped themes beside classic, ready to activate', function (): void {
    $response = $this->getJson(route('api.admin.themes'))->assertOk()
        ->assertJsonPath('meta', ['active' => 'classic', 'preview' => null, 'safe_mode' => false]);
    $themes = listedThemes($response->json('data'));

    expect(array_keys($themes))->toBe(['classic', 'aurora', 'midnight', 'mono', 'ocean', 'paper', 'sunset']);
    expect($themes['aurora'])->toMatchArray([
        'name' => 'Aurora',
        'version' => '1.0.0',
        'description' => 'A luminous theme with soft gradients and a dark-first palette.',
        'author' => 'Pterodactyl community',
        'icon' => 'palette',
        'builtin' => false,
        'enabled' => true,
        'active' => false,
        'extends' => 'classic',
        'settings_count' => 10,
        'problem' => null,
    ]);
    expect($themes['midnight'])->toMatchArray([
        'name' => 'Midnight',
        'description' => 'An OLED-inspired dark theme with electric cyan accents and neon glow.',
        'enabled' => true,
        'extends' => 'classic',
        'settings_count' => 9,
        'problem' => null,
    ]);
    expect($themes['mono'])->toMatchArray([
        'name' => 'Mono',
        'description' => 'A high-contrast monochrome theme with sharp geometry and clear rules.',
        'enabled' => true,
        'extends' => 'classic',
        'settings_count' => 9,
        'problem' => null,
    ]);
    expect($themes['ocean'])->toMatchArray([
        'name' => 'Ocean',
        'description' => 'A calm coastal theme with cool sea-glass surfaces and soft tides.',
        'enabled' => true,
        'extends' => 'classic',
        'settings_count' => 9,
        'problem' => null,
    ]);
    expect($themes['paper'])->toMatchArray([
        'name' => 'Paper',
        'version' => '1.0.0',
        'description' => 'A light, typography-led theme for teams who prefer minimal chrome.',
        'author' => 'Pterodactyl community',
        'icon' => 'palette',
        'enabled' => true,
        'active' => false,
        'extends' => 'classic',
        'settings_count' => 10,
        'problem' => null,
    ]);
    expect($themes['sunset'])->toMatchArray([
        'name' => 'Sunset',
        'description' => 'A warm dusk theme with sunset gradients and radiant orange accents.',
        'enabled' => true,
        'extends' => 'classic',
        'settings_count' => 9,
        'problem' => null,
    ]);
});

test('activates and renders a shipped theme with its settings, stylesheet and attributes', function (): void {
    $this->postJson(route('api.admin.themes.activate', ['theme' => 'aurora']))->assertOk()
        ->assertJsonPath('attributes.active', true);
    $this->assertDatabaseHas('settings', ['key' => ThemeRepository::SETTING, 'value' => 'aurora']);

    $response = $this->get('/auth/login')->assertOk()
        ->assertSee(
            'class="dark" data-theme="aurora" data-aurora-surface="glass" data-aurora-compact="false" data-card-layout="showcase" data-card-surface="glass" data-card-banner="true" data-card-details="all" data-dashboard-summary="true" >',
            false
        )
        ->assertSee(
            '<style id="theme-settings">:root:root{--aurora-accent:#8b5cf6;--radius:0.875rem;--card-radius:1.25rem;}</style>',
            false
        )
        ->assertSee('<link rel="stylesheet" href="/themes/aurora/theme.css?v=1.0.0">', false);

    preg_match('/window\.SiteConfiguration = (.+?);\s*<\/script>/s', (string) $response->getContent(), $matches);
    $theme = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR)['theme'];
    expect($theme)->toMatchArray([
        'id' => 'aurora',
        'scheme' => 'dark',
        'schemes' => ['dark', 'light'],
        'chain' => [['id' => 'aurora', 'version' => '1.0.0', 'entry' => null, 'development' => null]],
    ]);
    expect($theme['settings'])->toMatchArray([
        'accent' => '#8b5cf6',
        'surface' => 'glass',
        'compact' => false,
        'radius' => 0.875,
        'card_layout' => 'showcase',
        'card_surface' => 'glass',
        'card_banner' => true,
        'card_details' => 'all',
        'card_radius' => 1.25,
        'dashboard_summary' => true,
    ]);

    $this->get('/themes/aurora/theme.css?v=1.0.0')
        ->assertOk()
        ->assertHeader('Content-Type', 'text/css; charset=UTF-8')
        ->assertSee('--aurora-accent', false)
        ->assertSee("[data-aurora-surface='glass']", false)
        ->assertSee("[data-card-layout='compact']", false)
        ->assertSee("[data-card-banner='false']", false);
});

test('activates every color-shifted and monochrome theme', function (string $id, string $scheme): void {
    $this->postJson(route('api.admin.themes.activate', ['theme' => $id]))->assertOk()
        ->assertJsonPath('attributes.active', true);
    $this->get('/auth/login')->assertOk()
        ->assertSee("class=\"{$scheme}\" data-theme=\"{$id}\"", false)
        ->assertSee("/themes/{$id}/theme.css?v=1.0.0", false);
    $this->get("/themes/{$id}/theme.css?v=1.0.0")->assertOk()
        ->assertHeader('Content-Type', 'text/css; charset=UTF-8')
        ->assertSee('[data-card-root]', false);
})->with([
    'midnight' => ['midnight', 'dark'],
    'mono' => ['mono', 'light'],
    'ocean' => ['ocean', 'light'],
    'sunset' => ['sunset', 'dark'],
]);

test('customizes dashboard game cards from theme settings', function (): void {
    $route = route('api.admin.themes.settings.update', ['theme' => 'aurora']);
    $saved = $this->patchJson($route, ['settings' => [
        'card_layout' => 'compact',
        'card_surface' => 'gradient',
        'card_banner' => false,
        'card_details' => 'minimal',
        'card_radius' => 0.5,
        'dashboard_summary' => false,
    ]])->assertOk()->json();
    $values = array_column(array_column($saved['data'], 'attributes'), 'value', 'key');

    expect($values)->toMatchArray([
        'card_layout' => 'compact',
        'card_surface' => 'gradient',
        'card_banner' => false,
        'card_details' => 'minimal',
        'card_radius' => 0.5,
        'dashboard_summary' => false,
    ]);

    $this->postJson(route('api.admin.themes.activate', ['theme' => 'aurora']))->assertOk();
    $this->get('/auth/login')->assertOk()
        ->assertSee(
            'data-card-layout="compact" data-card-surface="gradient" data-card-banner="false" data-card-details="minimal" data-dashboard-summary="false"',
            false
        )
        ->assertSee('--card-radius:0.5rem;', false);

    $this->patchJson($route, ['settings' => ['card_layout' => 'split']])->assertOk();
    $this->patchJson($route, ['settings' => ['card_layout' => 'mosaic']])->assertUnprocessable();
    $this->patchJson($route, ['settings' => ['card_surface' => 'chrome']])->assertUnprocessable();
    $this->patchJson($route, ['settings' => ['card_details' => 'everything']])->assertUnprocessable();
    $this->patchJson($route, ['settings' => ['card_radius' => 9]])->assertUnprocessable();
});

test('saves settings for a shipped theme and renders them', function (): void {
    $route = route('api.admin.themes.settings.update', ['theme' => 'paper']);
    $saved = $this->patchJson($route, ['settings' => [
        'accent' => '#B91C1C',
        'headings' => 'sans',
        'density' => 'compact',
        'width' => 'wide',
    ]])->assertOk()->json();
    $values = array_column(array_column($saved['data'], 'attributes'), 'value', 'key');

    expect($values)->toMatchArray([
        'accent' => '#b91c1c',
        'headings' => 'sans',
        'density' => 'compact',
        'width' => 'wide',
    ]);
    expect(json_decode((string) ExtensionSetting::query()->where(['extension' => 'paper', 'key' => 'theme.headings'])->value('value'), true))->toBe('sans');

    $this->postJson(route('api.admin.themes.activate', ['theme' => 'paper']))->assertOk();
    $this->get('/auth/login')->assertOk()
        ->assertSee(
            'class="light" data-theme="paper" data-paper-headings="sans" data-paper-density="compact" data-paper-width="wide" data-card-layout="showcase" data-card-surface="theme" data-card-banner="true" data-card-details="all" data-dashboard-summary="true" >',
            false
        )
        ->assertSee('<style id="theme-settings">:root:root{--paper-accent:#b91c1c;--card-radius:0.75rem;}</style>', false)
        ->assertSee('<link rel="stylesheet" href="/themes/paper/theme.css?v=1.0.0">', false);

    $this->patchJson($route, ['settings' => ['headings' => 'comic']])->assertUnprocessable();
    $this->patchJson($route, ['settings' => ['accent' => 'crimson']])->assertUnprocessable();
});

test('previews a shipped theme and works while extensions are turned off', function (): void {
    $this->withCredentials()->withCookie(config()->string('session.cookie'), str_repeat('a', 40));
    config(['extensions.enabled' => false]);

    $this->postJson(route('api.admin.themes.preview', ['theme' => 'paper']))->assertOk()
        ->assertJsonPath('attributes.previewing', true);
    expect(session('theme.preview'))->toBe('paper');

    $this->get('/auth/login')->assertOk()
        ->assertSee('data-theme="paper"', false)
        ->assertSee('/themes/paper/theme.css?v=1.0.0', false);

    $this->postJson(route('api.admin.themes.activate', ['theme' => 'aurora']))->assertOk()
        ->assertJsonPath('attributes.active', true);
    $this->deleteJson(route('api.admin.themes.preview.stop'))->assertNoContent();
});

test('children of a shipped theme can depend on it', function (): void {
    $directory = $this->baseDirectory.'/extensions/aurora-sunset';
    File::ensureDirectoryExists($directory.'/dist');
    File::put($directory.'/extension.json', json_encode([
        'id' => 'aurora-sunset',
        'type' => 'theme',
        'name' => 'Aurora Sunset',
        'version' => '1.0.0',
        'theme' => ['extends' => 'aurora', 'stylesheet' => 'dist/theme.css'],
    ], JSON_THROW_ON_ERROR));
    File::put($directory.'/dist/theme.css', ':root{}');
    $child = (new ExtensionManifestValidator)->fromDirectory($directory);
    Extension::query()->create(['identifier' => 'aurora-sunset', 'version' => '1.0.0', 'enabled' => true]);
    app(ExtensionRepository::class)->flushDiscovery();

    expect(app(ExtensionCompatibility::class)->resolve(collect(['aurora-sunset' => $child]))['errors'])->toBe([]);
    expect(array_map(fn ($theme): string => $theme->id, app(ThemeRepository::class)->chain('aurora-sunset')))
        ->toBe(['aurora', 'aurora-sunset']);
});
