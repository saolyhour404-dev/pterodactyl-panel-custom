<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Database\EggSeederTest;

use Database\Seeders\EggSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Pterodactyl\Contracts\Eggs\UpdatesEggsFromImports;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Tag;
use Pterodactyl\Tests\Integration\IntegrationTestCase;

uses(IntegrationTestCase::class, DatabaseTransactions::class);

/** @return list<string> */
function slugs(string $egg): array
{
    return Egg::query()->where('name', $egg)->sole()->tags()->pluck('tags.slug')->sort()->values()->all();
}

test('created eggs carry the built-in tags of their directory', function (): void {
    DB::table('taggables')->delete();
    Tag::query()->whereIn('slug', ['minecraft', 'srcds', 'garrysmod', 'voice', 'rust', 'web-app'])->delete();
    Egg::query()->delete();

    $this->seed(EggSeeder::class);

    expect(slugs('Paper'))->toBe(['minecraft'])
        ->and(slugs('Garrys Mod'))->toBe(['garrysmod', 'srcds'])
        ->and(slugs('Insurgency'))->toBe(['srcds'])
        ->and(slugs('Teamspeak3 Server'))->toBe(['voice'])
        ->and(slugs('Rust'))->toBe(['rust'])
        ->and(slugs('MySQL (MariaDB 11.4)'))->toBe(['web-app'])
        ->and(slugs('Redis 7'))->toBe(['web-app'])
        ->and(slugs('Python Web App'))->toBe(['web-app'])
        ->and(slugs('Laravel Web App'))->toBe(['web-app'])
        ->and(slugs('Node.js Web App'))->toBe(['web-app'])
        ->and(slugs('PHP Web App'))->toBe(['web-app'])
        ->and(slugs('Static Web App'))->toBe(['web-app'])
        ->and(slugs('Go Web App'))->toBe(['web-app'])
        ->and(slugs('Java Web App'))->toBe(['web-app'])
        ->and(slugs('Full-Stack Web App (MySQL + Redis + Python/Laravel)'))->toBe(['web-app'])
        ->and(Tag::query()->where('slug', 'srcds')->sole()->name)->toBe('Source Engine')
        ->and(Tag::query()->where('slug', 'web-app')->sole()->name)->toBe('Web Apps');
});

test('reseeding leaves the tags of existing eggs alone, even when an egg file replaces them', function (): void {
    $paper = Egg::query()->where('name', 'Paper')->sole();
    $paper->tags()->sync(Tag::factory()->create(['slug' => 'admin-added']));
    Egg::query()->where('name', 'Rust')->sole()->tags()->detach();

    $this->app->extend(UpdatesEggsFromImports::class, fn (UpdatesEggsFromImports $updater): UpdatesEggsFromImports => new readonly class($updater) implements UpdatesEggsFromImports
    {
        public function __construct(private UpdatesEggsFromImports $updater) {}

        public function update(Egg $egg, UploadedFile $file): Egg
        {
            $egg = $this->updater->update($egg, $file);
            $egg->tags()->sync(Tag::findOrCreateFromSlugs(['from-file']));

            return $egg;
        }
    });

    $this->seed(EggSeeder::class);

    expect(slugs('Paper'))->toBe(['admin-added'])
        ->and(slugs('Rust'))->toBe([])
        ->and(slugs('Insurgency'))->toBe(['srcds']);
});
