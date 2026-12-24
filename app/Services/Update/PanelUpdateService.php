<?php

declare(strict_types=1);

namespace Pterodactyl\Services\Update;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Updates an installed Panel in place from a GitHub source archive.
 *
 * Only application files are replaced. The .env file, storage directory, extensions,
 * database, and everything else installed by the operator are preserved.
 */
final class PanelUpdateService
{
    /**
     * Application directories copied from the update archive.
     *
     * @var list<string>
     */
    public const array RUNTIME_DIRECTORIES = [
        'app',
        'bootstrap',
        'config',
        'database',
        'packages',
        'public',
        'resources',
        'routes',
    ];

    /**
     * Application files copied from the update archive.
     *
     * @var list<string>
     */
    public const array RUNTIME_FILES = [
        'artisan',
        'composer.json',
        'composer.lock',
        '.env.example',
        'update-panel.sh',
    ];

    /**
     * @param  array<string, mixed>  $options
     * @param  (callable(string): void)|null  $output
     */
    public function update(string $basePath, array $options = [], ?callable $output = null): void
    {
        $notify = $output ?? static function (string $line): void {};
        $skipDownload = ($options['skip_download'] ?? false) === true;
        $url = $skipDownload ? null : ($options['url'] ?? null);
        $tempDirectory = null;
        $inMaintenance = false;

        try {
            $sourceDirectory = null;
            if (is_string($url) && mb_trim($url) !== '') {
                $tempDirectory = mb_rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.'pterodactyl-update-'.Str::uuid();
                File::ensureDirectoryExists($tempDirectory, 0700);
                $archive = $tempDirectory.DIRECTORY_SEPARATOR.'panel.tar.gz';

                $this->run($basePath, ['curl', '--fail', '--location', '--output', $archive, mb_trim($url)], 600, $output);
                $this->run($basePath, ['tar', '-xzf', $archive, '--directory', $tempDirectory], 600, $output);
                $sourceDirectory = $this->sourceRoot($tempDirectory);
                $this->validateSource($sourceDirectory);
            }

            $this->artisan($basePath, 'down', [], $output);
            $inMaintenance = true;

            if ($sourceDirectory !== null) {
                $this->copyRuntimeFiles($sourceDirectory, $basePath);
            }

            $this->clearBootstrapCache($basePath);
            $this->artisan($basePath, 'optimize:clear', [], $output);

            if (($options['skip_composer'] ?? false) !== true) {
                $this->run($basePath, [
                    ...$this->composerCommand(),
                    'install',
                    '--no-dev',
                    '--optimize-autoloader',
                    '--no-interaction',
                    '--prefer-dist',
                    '--no-progress',
                ], 600, $output);
            }

            $this->artisan($basePath, 'migrate', ['--force'], $output);

            if (($options['skip_seed'] ?? false) !== true) {
                $this->artisan($basePath, 'db:seed', ['--class=EggSeeder', '--force'], $output);
            }

            $this->artisan($basePath, 'optimize:clear', [], $output);
            $this->artisan($basePath, 'queue:restart', [], $output);

            if (($options['no_restart'] ?? false) !== true) {
                $this->reloadWebServices($basePath);
            }

            if (($options['no_chown'] ?? false) !== true) {
                $this->applyOwnership($basePath, $options, $output);
            }

            $this->artisan($basePath, 'up', [], $output);
            $inMaintenance = false;
        } finally {
            if ($tempDirectory !== null && is_dir($tempDirectory)) {
                try {
                    File::deleteDirectory($tempDirectory);
                } catch (Throwable) {
                    // Best-effort cleanup of the temporary archive directory.
                }
            }

            if ($inMaintenance) {
                $notify('The Panel remains in maintenance mode. Fix the error above and run: php artisan up'.PHP_EOL);
            }
        }
    }

    private function sourceRoot(string $directory): string
    {
        foreach (File::directories($directory) as $child) {
            if (! is_string($child)) {
                continue;
            }

            if (is_file($child.DIRECTORY_SEPARATOR.'artisan')) {
                return $child;
            }
        }

        return $directory;
    }

    private function validateSource(string $source): void
    {
        $required = ['artisan', 'composer.json', 'composer.lock', 'app', 'public/assets/manifest.json'];

        foreach ($required as $entry) {
            if (! file_exists($source.DIRECTORY_SEPARATOR.$entry)) {
                throw new RuntimeException("The update archive is missing required file: {$entry}.");
            }
        }
    }

    private function copyRuntimeFiles(string $source, string $basePath): void
    {
        foreach (self::RUNTIME_DIRECTORIES as $directory) {
            $from = $source.DIRECTORY_SEPARATOR.$directory;
            if (! is_dir($from)) {
                throw new RuntimeException("The update archive is missing required directory: {$directory}.");
            }

            if (! File::copyDirectory($from, $basePath.DIRECTORY_SEPARATOR.$directory)) {
                throw new RuntimeException("Could not copy the {$directory} directory into {$basePath}.");
            }
        }

        foreach (self::RUNTIME_FILES as $file) {
            $from = $source.DIRECTORY_SEPARATOR.$file;
            if (! is_file($from)) {
                if ($file === '.env.example') {
                    continue;
                }

                throw new RuntimeException("The update archive is missing required file: {$file}.");
            }

            if (! File::copy($from, $basePath.DIRECTORY_SEPARATOR.$file)) {
                throw new RuntimeException("Could not copy {$file} into {$basePath}.");
            }
        }

        foreach (['artisan', 'update-panel.sh'] as $executable) {
            $path = $basePath.DIRECTORY_SEPARATOR.$executable;
            if (is_file($path)) {
                @chmod($path, 0755);
            }
        }
    }

    private function clearBootstrapCache(string $basePath): void
    {
        $cacheDirectory = $basePath.DIRECTORY_SEPARATOR.'bootstrap'.DIRECTORY_SEPARATOR.'cache';
        if (! is_dir($cacheDirectory)) {
            return;
        }

        foreach (File::files($cacheDirectory) as $file) {
            if ($file->getExtension() === 'php') {
                File::delete($file->getPathname());
            }
        }
    }

    /**
     * @return list<string>
     */
    private function composerCommand(): array
    {
        if (is_executable('/usr/local/bin/composer')) {
            return ['/usr/local/bin/composer'];
        }

        if (is_file('/usr/local/bin/composer')) {
            return [PHP_BINARY, '/usr/local/bin/composer'];
        }

        return ['composer'];
    }

    /**
     * @param  list<string>  $arguments
     * @param  (callable(string): void)|null  $output
     */
    private function artisan(string $basePath, string $command, array $arguments = [], ?callable $output = null): void
    {
        $this->run($basePath, [PHP_BINARY, 'artisan', $command, '--no-interaction', ...$arguments], 600, $output);
    }

    /**
     * @param  list<string>  $command
     * @param  (callable(string): void)|null  $output
     */
    private function run(string $basePath, array $command, int $timeout, ?callable $output = null): void
    {
        if ($output !== null) {
            $output('$update> '.implode(' ', $command).PHP_EOL);
        }

        $result = Process::path($basePath)
            ->timeout($timeout)
            ->run($command, function (string $type, string $buffer) use ($output): void {
                if ($output !== null && $buffer !== '') {
                    $output($buffer);
                }
            });

        $result->throw();
    }

    private function reloadWebServices(string $basePath): void
    {
        if (! $this->isRoot()) {
            return;
        }

        $systemctl = is_executable('/usr/bin/systemctl') ? '/usr/bin/systemctl' : (is_executable('/bin/systemctl') ? '/bin/systemctl' : null);
        if ($systemctl === null) {
            return;
        }

        foreach (['php8.3-fpm.service', 'php8.4-fpm.service', 'php-fpm.service'] as $service) {
            $status = Process::path($basePath)->timeout(15)->run([$systemctl, 'is-active', '--quiet', $service]);
            if ($status->successful()) {
                Process::path($basePath)->timeout(30)->run([$systemctl, 'reload', $service]);
            }
        }
    }

    /**
     * @param  array<string, mixed>  $options
     * @param  (callable(string): void)|null  $output
     */
    private function applyOwnership(string $basePath, array $options, ?callable $output): void
    {
        if (! $this->isRoot()) {
            if ($output !== null) {
                $output('$update> Skipped file ownership changes (run as root or pass --no-chown).'.PHP_EOL);
            }

            return;
        }

        $user = is_string($options['user'] ?? null) && $options['user'] !== ''
            ? $options['user']
            : $this->detectOwner($basePath.DIRECTORY_SEPARATOR.'public', 'user');
        $group = is_string($options['group'] ?? null) && $options['group'] !== ''
            ? $options['group']
            : $this->detectOwner($basePath.DIRECTORY_SEPARATOR.'public', 'group');

        $this->run($basePath, ['chown', '-R', "{$user}:{$group}", $basePath], 120, $output);
        $this->run($basePath, ['find', $basePath.DIRECTORY_SEPARATOR.'storage', $basePath.DIRECTORY_SEPARATOR.'bootstrap/cache', '-type', 'd', '-exec', 'chmod', '775', '{}', '+'], 120, $output);
        $this->run($basePath, ['find', $basePath.DIRECTORY_SEPARATOR.'storage', $basePath.DIRECTORY_SEPARATOR.'bootstrap/cache', '-type', 'f', '-exec', 'chmod', '664', '{}', '+'], 120, $output);

        if (is_file($basePath.DIRECTORY_SEPARATOR.'.env')) {
            $this->run($basePath, ['chmod', '640', $basePath.DIRECTORY_SEPARATOR.'.env'], 30, $output);
        }
    }

    private function detectOwner(string $path, string $type): string
    {
        $id = $type === 'user' ? @fileowner($path) : @filegroup($path);
        if ($id === false) {
            return 'www-data';
        }

        $info = $type === 'user' ? posix_getpwuid($id) : posix_getgrgid($id);
        if (! is_array($info)) {
            return 'www-data';
        }

        return $info['name'] !== '' ? $info['name'] : 'www-data';
    }

    private function isRoot(): bool
    {
        return function_exists('posix_geteuid') && posix_geteuid() === 0;
    }
}
