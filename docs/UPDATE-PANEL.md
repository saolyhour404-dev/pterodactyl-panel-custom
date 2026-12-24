# Updating an existing Panel installation

When new features, fixes, migrations, built-in eggs, compiled frontend assets, or artisan commands are pushed to this repository's `main` branch, update an existing Panel in place. The update is **not** a reinstall: the database, `.env`, `storage/`, `extensions/`, user files and configuration are preserved.

## One-command update

Run on the Panel server as root:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/update-panel.sh | sudo bash -s -- --yes
```

Fresh installs also place this script at `/var/www/pterodactyl/update-panel.sh`, so after an update you can also run:

```bash
sudo bash /var/www/pterodactyl/update-panel.sh --yes
```

The script:

1. Downloads the latest source archive from GitHub (`main` by default).
2. Enables maintenance mode.
3. Replaces only application code and compiled assets: `app/`, `bootstrap/`, `config/`, `database/`, `packages/`, `public/`, `resources/`, `routes/`, `artisan`, `composer.json`, and `composer.lock`. `.env`, `storage/`, `extensions/`, the database and other user files are untouched.
4. Installs PHP dependencies with Composer.
5. Runs new database migrations (`php artisan migrate --force`).
6. Updates the built-in web app/game eggs (`php artisan db:seed --class=EggSeeder --force`).
7. Clears caches, restarts the queue worker, reloads PHP-FPM/NGINX, fixes file ownership, and disables maintenance mode.

If an update step fails, the Panel stays in maintenance mode so it cannot serve a half-updated application. After fixing the error, bring it back with:

```bash
cd /var/www/pterodactyl
sudo -u www-data php artisan up
```

## Artisan update command

After the first update, the same process is available as an artisan command from the installation directory:

```bash
cd /var/www/pterodactyl
sudo php artisan p:update --yes
```

As the web server user (no ownership or PHP-FPM reload permissions):

```bash
sudo -u www-data php artisan p:update --yes --no-chown --no-restart
```

`p:update` downloads `https://github.com/saolyhour404-dev/pterodactyl-panel-custom/archive/refs/heads/main.tar.gz` by default. Newly added artisan commands from the updated code are discovered automatically and are immediately available after the update (try `php artisan list`).

## Options

Both `update-panel.sh` and `php artisan p:update` accept the following options:

| Shell option | Artisan option | Description |
| --- | --- | --- |
| `--install-dir PATH` | — | Panel directory (shell default `/var/www/pterodactyl`). |
| `--repo OWNER/NAME` | `--repo=OWNER/NAME` | GitHub repository to update from. Default `saolyhour404-dev/pterodactyl-panel-custom`. |
| `--branch BRANCH` | `--branch=BRANCH` | Branch to download. Default `main`. |
| `--url URL` | `--url=URL` | Download a specific `.tar.gz` source archive, overriding `--repo`/`--branch`. |
| `--yes` / `-y` | `--yes` | Skip the confirmation prompt (recommended for automation and piped commands). |
| `--php PATH` | — | PHP 8.3+ binary (auto-detects `php8.3`, `php8.4`, `php`). |
| `--user USER` / `--group GROUP` | `--user=USER` / `--group=GROUP` | Ownership used for the Panel files. Defaults to the existing owner of `public/`. |
| `--skip-composer` | `--skip-composer` | Do not run `composer install`. |
| `--skip-seed` | `--skip-seed` | Do not run the built-in egg seeder. |
| `--no-restart` | `--no-restart` | Do not restart the queue worker or reload PHP-FPM/NGINX. |
| `--no-chown` | `--no-chown` | Do not change file ownership or storage permissions. |
| `--skip-download` | `--skip-download` | (Artisan only) Do not download code; only run migrations, egg seeding, cache clearing and restarts. |
| `-h`, `--help` | — | Show help. |

Shell flags that take values also accept `--option=value`.

## Configuration

Defaults can be changed in `.env`:

| Variable | Default | Description |
| --- | --- | --- |
| `PTERODACTYL_UPDATE_REPOSITORY` | `saolyhour404-dev/pterodactyl-panel-custom` | GitHub repository (`owner/name`) used by `p:update` and `update-panel.sh`. |
| `PTERODACTYL_UPDATE_BRANCH` | `main` | Branch downloaded when `--branch` / `--url` is not given. |

## Notes

* Run the included database migrations automatically; do not run `reinstall-panel.sh` to update — that removes the installation and its data.
* The updater does not download Wings or touch game server nodes. Update nodes separately if needed (see `docs/INSTALL-NODE.md`).
* The existing `php artisan p:upgrade` command is the upstream Pterodactyl release upgrader. Use `p:update` (or `update-panel.sh`) to receive this repository's custom features such as Custom Domains and the web app eggs.
* If Composer is not installed, `update-panel.sh` downloads a temporary `composer-stable.phar`; `p:update --skip-composer` can be used when dependencies have not changed and Composer is unavailable.
