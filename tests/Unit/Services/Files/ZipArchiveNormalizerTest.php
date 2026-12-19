<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Unit\Services\Files\ZipArchiveNormalizerTest;

use Pterodactyl\Services\Files\ZipArchiveNormalizer;
use Pterodactyl\Tests\TestCase;
use ZipArchive;

uses(TestCase::class);

/**
 * @param  array<string, string>  $entries
 */
function normalizerZip(array $entries): string
{
    $path = tempnam(sys_get_temp_dir(), 'normalizer-zip-');
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
    foreach ($entries as $name => $contents) {
        if (str_ends_with($name, '\\')) {
            $zip->addEmptyDir(mb_substr($name, 0, -1));

            continue;
        }

        $zip->addFromString($name, $contents);
    }
    $zip->close();
    $bytes = (string) file_get_contents($path);
    @unlink($path);

    return $bytes;
}

/**
 * @return array<string, string>
 */
function normalizerEntries(string $bytes): array
{
    $path = tempnam(sys_get_temp_dir(), 'normalizer-out-');
    file_put_contents($path, $bytes);
    $zip = new ZipArchive;
    $zip->open($path);
    $entries = [];
    for ($index = 0; $index < $zip->numFiles; $index++) {
        $name = (string) $zip->getNameIndex($index);
        $entries[$name] = (string) $zip->getFromIndex($index);
    }
    $zip->close();
    @unlink($path);

    return $entries;
}

test('it rewrites windows backslash separators into real directories', function (): void {
    $bytes = normalizerZip([
        '_next\\static\\chunks\\app.js' => 'console.log(1);',
        '_next\\data\\config.json' => '{}',
        '_next\\cache\\' => '',
    ]);

    $normalized = (new ZipArchiveNormalizer)->normalize($bytes);
    expect($normalized)->not->toBeNull();

    $entries = normalizerEntries((string) $normalized);
    ksort($entries);
    expect($entries)->toBe([
        '_next/cache/' => '',
        '_next/data/config.json' => '{}',
        '_next/static/chunks/app.js' => 'console.log(1);',
    ]);
});

test('it drops unsafe entries while normalizing', function (): void {
    $bytes = normalizerZip([
        'assets\\app.js' => 'ok',
        '..\\outside.txt' => 'no',
        '\\absolute.txt' => 'no',
    ]);

    $normalized = (new ZipArchiveNormalizer)->normalize($bytes);
    expect($normalized)->not->toBeNull();

    expect(normalizerEntries((string) $normalized))->toBe(['assets/app.js' => 'ok']);
});

test('it leaves archives that already use forward slashes unchanged', function (): void {
    $bytes = normalizerZip(['_next/static/chunks/app.js' => 'console.log(1);', '_next/cache/' => '']);

    expect((new ZipArchiveNormalizer)->normalize($bytes))->toBeNull();
});

test('it returns null for data that is not a zip archive', function (): void {
    expect((new ZipArchiveNormalizer)->normalize('not a zip archive'))->toBeNull();
});
