<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Files;

use RuntimeException;
use ZipArchive;

/**
 * Rewrites zip archives that use Windows backslash separators so Linux
 * extractors create real directories instead of flat backslash-named files.
 */
final class ZipArchiveNormalizer
{
    /**
     * Return the rewritten archive bytes, or null when the archive does not need
     * normalization (or cannot be safely rewritten).
     */
    public function normalize(string $contents): ?string
    {
        $sourcePath = tempnam(sys_get_temp_dir(), 'ptero-zip-source-');
        $targetPath = tempnam(sys_get_temp_dir(), 'ptero-zip-target-');

        if ($sourcePath === false || $targetPath === false) {
            if ($sourcePath !== false) {
                @unlink($sourcePath);
            }

            if ($targetPath !== false) {
                @unlink($targetPath);
            }

            return null;
        }

        @unlink($targetPath);

        try {
            if (file_put_contents($sourcePath, $contents) === false) {
                return null;
            }

            $source = new ZipArchive;
            if ($source->open($sourcePath) !== true) {
                return null;
            }

            try {
                if (! $this->containsBackslashPath($source)) {
                    return null;
                }

                $target = new ZipArchive;
                if ($target->open($targetPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                    return null;
                }

                try {
                    $count = $this->copyEntries($source, $target);
                } finally {
                    $target->close();
                }

                if ($count === 0) {
                    return null;
                }
            } finally {
                $source->close();
            }

            $normalized = file_get_contents($targetPath);

            return $normalized === false ? null : $normalized;
        } catch (RuntimeException) {
            return null;
        } finally {
            if (is_file($sourcePath)) {
                @unlink($sourcePath);
            }

            if (is_file($targetPath)) {
                @unlink($targetPath);
            }
        }
    }

    private function containsBackslashPath(ZipArchive $source): bool
    {
        for ($index = 0; $index < $source->numFiles; $index++) {
            $name = $source->getNameIndex($index);
            if (is_string($name) && str_contains($name, '\\')) {
                return true;
            }
        }

        return false;
    }

    private function copyEntries(ZipArchive $source, ZipArchive $target): int
    {
        $count = 0;

        for ($index = 0; $index < $source->numFiles; $index++) {
            $name = $source->getNameIndex($index);
            if (! is_string($name) || $name === '') {
                continue;
            }

            $entry = $this->safeEntryName($name);
            if ($entry === null) {
                continue;
            }

            [$targetName, $isDirectory] = $entry;

            if ($isDirectory) {
                if (! $target->addEmptyDir($targetName)) {
                    throw new RuntimeException('Could not add a directory to the normalized archive.');
                }

                $count++;

                continue;
            }

            $entryContents = $source->getFromIndex($index);
            if ($entryContents === false) {
                continue;
            }

            if (! $target->addFromString($targetName, $entryContents)) {
                throw new RuntimeException('Could not add a file to the normalized archive.');
            }

            $count++;

            $opsys = 0;
            $attributes = 0;
            if ($source->getExternalAttributesIndex($index, $opsys, $attributes)
                && is_int($opsys)
                && is_int($attributes)) {
                $target->setExternalAttributesName($targetName, $opsys, $attributes);
            }
        }

        return $count;
    }

    /**
     * @return array{string, bool}|null
     */
    private function safeEntryName(string $name): ?array
    {
        $normalized = str_replace('\\', '/', $name);
        if ($normalized === ''
            || str_contains($normalized, "\0")
            || str_starts_with($normalized, '/')
            || preg_match('~^[A-Za-z]:~', $normalized) === 1) {
            return null;
        }

        $isDirectory = str_ends_with($normalized, '/');
        $trimmed = mb_rtrim($normalized, '/');
        if ($trimmed === '') {
            return null;
        }

        $segments = explode('/', $trimmed);
        foreach ($segments as $segment) {
            if ($segment === '' || $segment === '.' || $segment === '..') {
                return null;
            }
        }

        return [implode('/', $segments), $isDirectory];
    }
}
