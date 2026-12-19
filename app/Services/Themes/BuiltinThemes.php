<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Themes;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Pterodactyl\Exceptions\Extensions\InvalidExtensionException;
use Pterodactyl\Services\Extensions\ExtensionManifest;
use Pterodactyl\Services\Extensions\ExtensionManifestValidator;

/**
 * The themes shipped with the panel beside classic, read from their extension.json
 * manifests. They are always available and need no install or enable record.
 */
class BuiltinThemes
{
    /** @var Collection<string, ExtensionManifest>|null */
    private ?Collection $manifests = null;

    private ?string $loadedDirectory = null;

    public function __construct(private readonly ExtensionManifestValidator $validator) {}

    public function directory(): string
    {
        return mb_rtrim(config()->string('extensions.builtin_themes_directory', resource_path('themes')), '/\\');
    }

    /** @return Collection<string, ExtensionManifest> */
    public function all(): Collection
    {
        $directory = $this->directory();
        if ($this->manifests instanceof Collection && $this->loadedDirectory === $directory) {
            return $this->manifests;
        }

        $manifests = [];
        foreach (glob($directory.'/*/'.ExtensionManifest::FILENAME) ?: [] as $file) {
            $themeDirectory = dirname($file);

            try {
                $manifest = $this->validator->fromDirectory($themeDirectory);
                if ($manifest->id !== basename($themeDirectory)) {
                    throw new InvalidExtensionException(sprintf('Built-in theme directory "%s" must match its manifest id "%s".', basename($themeDirectory), $manifest->id));
                }

                throw_unless($manifest->isTheme(), InvalidExtensionException::class, sprintf('Built-in "%s" is not a theme.', $manifest->id));

                $manifests[$manifest->id] = $manifest;
            } catch (InvalidExtensionException $exception) {
                Log::warning('[themes] Skipping built-in theme', ['directory' => $themeDirectory, 'exception' => $exception]);
            }
        }

        ksort($manifests);
        $this->loadedDirectory = $directory;

        return $this->manifests = collect($manifests);
    }

    public function get(string $id): ?ExtensionManifest
    {
        return $this->all()->get($id);
    }

    public function has(string $id): bool
    {
        return $this->all()->has($id);
    }

    public function flush(): void
    {
        $this->manifests = null;
        $this->loadedDirectory = null;
    }
}
