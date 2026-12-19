<?php

declare(strict_types=1);

namespace Pterodactyl\Actions\Files;

use Illuminate\Support\Str;
use Pterodactyl\Contracts\Files\DecompressesFiles;
use Pterodactyl\Facades\Activity;
use Pterodactyl\Facades\Daemon;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\Daemon\FilesClient;
use Pterodactyl\Services\Files\ZipArchiveNormalizer;
use Throwable;

final readonly class DecompressFile implements DecompressesFiles
{
    private const string NORMALIZED_ARCHIVE_PREFIX = '.pterodactyl-normalized-';

    public function __construct(private ZipArchiveNormalizer $normalizer) {}

    public function decompress(Server $server, ?string $root, string $file): void
    {
        set_time_limit(300);
        $files = Daemon::server($server)->files();
        $normalized = $this->normalizeArchive($files, $root, $file);

        if ($normalized === null) {
            $files->decompressFile($root, $file);
        } else {
            [$name, $contents] = $normalized;
            $files->putContent($this->archivePath($root, $name), $contents);

            try {
                $files->decompressFile($root, $name);
            } finally {
                try {
                    $files->deleteFiles($root, [$name]);
                } catch (Throwable) {
                    // Best-effort cleanup; a leftover temporary archive is harmless.
                }
            }
        }

        Activity::event('server:file.decompress')->subject($server)->property(['directory' => $root, 'files' => $file])->log();
    }

    /**
     * @return array{string, string}|null
     */
    private function normalizeArchive(FilesClient $files, ?string $root, string $file): ?array
    {
        if (mb_strtolower(pathinfo($file, PATHINFO_EXTENSION)) !== 'zip') {
            return null;
        }

        try {
            $contents = $files->getContent($this->archivePath($root, $file));
            if (! str_starts_with($contents, 'PK')) {
                return null;
            }

            $normalized = $this->normalizer->normalize($contents);
            if ($normalized === null) {
                return null;
            }

            $name = self::NORMALIZED_ARCHIVE_PREFIX.Str::lower(Str::random(16)).'.zip';

            return [$name, $normalized];
        } catch (Throwable) {
            // Fall back to Wings' normal extraction if the archive cannot be inspected.
            return null;
        }
    }

    private function archivePath(?string $root, string $file): string
    {
        $directory = mb_trim((string) $root, '/');
        $file = mb_ltrim($file, '/');

        return '/'.($directory === '' ? '' : $directory.'/').$file;
    }
}
