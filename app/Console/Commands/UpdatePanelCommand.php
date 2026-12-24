<?php

declare(strict_types=1);

namespace Pterodactyl\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use InvalidArgumentException;
use Pterodactyl\Services\Update\PanelUpdateService;

#[Description('Updates this customized Pterodactyl Panel in place from GitHub, keeping the database, .env, storage and extensions.')]
#[Signature('p:update
        {--yes : Skip the confirmation prompt.}
        {--branch= : Branch to download from GitHub. Defaults to main or PTERODACTYL_UPDATE_BRANCH.}
        {--url= : Direct source archive URL (.tar.gz). Overrides --repo and --branch.}
        {--repo= : GitHub repository (owner/name). Defaults to the configured update repository.}
        {--skip-download : Do not download code; only clear caches, run migrations, seed built-in eggs and restart services.}
        {--skip-composer : Do not run composer install.}
        {--skip-seed : Do not update built-in eggs with EggSeeder.}
        {--no-restart : Do not reload PHP-FPM after the update.}
        {--user= : Web server user that will own the files.}
        {--group= : Web server group that will own the files.}
        {--no-chown : Do not change file ownership or storage permissions.}')]
class UpdatePanelCommand extends Command
{
    public function handle(PanelUpdateService $updater): int
    {
        $skipDownload = (bool) $this->option('skip-download');
        $url = $skipDownload ? null : $this->archiveUrl();

        if (! (bool) $this->option('yes') && $this->input->isInteractive()) {
            $this->info('Update source: '.($url ?? 'current files only'));
            $this->line('The database, .env, storage, extensions and existing files are preserved.');
            if (! $this->confirm('Update this Panel in place now?', true)) {
                $this->warn('Update cancelled.');

                return self::SUCCESS;
            }
        }

        $options = [
            'url' => $url,
            'skip_download' => $skipDownload,
            'skip_composer' => (bool) $this->option('skip-composer'),
            'skip_seed' => (bool) $this->option('skip-seed'),
            'no_restart' => (bool) $this->option('no-restart'),
            'no_chown' => (bool) $this->option('no-chown'),
            'user' => $this->stringOption('user'),
            'group' => $this->stringOption('group'),
        ];

        $updater->update(base_path(), $options, function (string $buffer): void {
            $this->output->write($buffer);
        });

        $this->newLine(2);
        $this->info('Panel has been successfully updated. Database migrations and built-in eggs are up to date.');
        $this->line('Newly added artisan commands are available now. If PHP-FPM was not reloaded automatically, reload it to clear OPcache.');

        return self::SUCCESS;
    }

    private function archiveUrl(): string
    {
        $url = $this->stringOption('url');
        if ($url !== null) {
            return $url;
        }

        $repo = $this->stringOption('repo') ?? $this->configString('pterodactyl.updates.repository', 'saolyhour404-dev/pterodactyl-panel-custom');
        if (preg_match('~^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$~', $repo) !== 1) {
            throw new InvalidArgumentException('--repo must be a GitHub repository such as owner/name.');
        }

        $branch = $this->stringOption('branch') ?? $this->configString('pterodactyl.updates.branch', 'main');
        if (preg_match('~^[A-Za-z0-9._/-]+$~', $branch) !== 1 || str_contains($branch, '..')) {
            throw new InvalidArgumentException('--branch may only contain letters, numbers, dots, underscores, hyphens and slashes.');
        }

        $encodedBranch = implode('/', array_map(static fn (string $segment): string => rawurlencode($segment), explode('/', $branch)));

        return "https://github.com/{$repo}/archive/refs/heads/{$encodedBranch}.tar.gz";
    }

    private function stringOption(string $name): ?string
    {
        $value = $this->option($name);

        return is_string($value) && mb_trim($value) !== '' ? mb_trim($value) : null;
    }

    private function configString(string $key, string $default): string
    {
        $value = config($key, $default);

        return mb_trim($value) !== '' ? mb_trim($value) : $default;
    }
}
