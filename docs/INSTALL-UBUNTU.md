# Ubuntu one-command installation from GitHub

Repository: [saolyhour404-dev/pterodactyl-panel-custom](https://github.com/saolyhour404-dev/pterodactyl-panel-custom)

The root `install.sh` bootstrap downloads the latest installer release asset and its SHA-256 checksum from GitHub, verifies the checksum, then runs the self-extracting installer. The release contains this customized Panel — banner image settings, automatic egg banner fallback, the admin Console tab, and compiled frontend assets — so nothing needs to be cloned or built on the Ubuntu server.

## One command

On a fresh Ubuntu server with `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --domain panel.example.com --email you@example.com
```

This single command:

1. Fetches `install.sh` from the repository’s `main` branch.
2. Downloads `pterodactyl-installer-ubuntu.sh` and its `.sha256` file from the latest installer release.
3. Verifies the download before running it.
4. Runs the installer with your arguments to install the customized Panel.

The one-liner requires the repository and installer release to be publicly accessible. If you rename the repository, update the raw URL and the `PANEL_REPO` default in `install.sh` (or set `PTERODACTYL_PANEL_REPO`), or simply download the release asset manually as described below.

## Requirements

- A **fresh Ubuntu server**: 22.04, 24.04, or 26.04 LTS, with `root`/`sudo` access and systemd.
- For automatic HTTPS: a **public hostname** (for example `panel.example.com`) whose DNS A/AAAA record already points to the server. Ports **80 and 443** must be reachable from the internet before you run the installer.
- For an IP-only/HTTP install: use `--skip-ssl` and include `--admin-email`.
- The default install directory is `/var/www/pterodactyl`. The installer refuses to continue if it already contains files; it is a fresh-install installer, not an upgrade tool.
- Internet access to GitHub, Ubuntu repositories, getcomposer.org, and Let's Encrypt (when HTTPS is requested).
- This installs the **Panel only**. Install **Wings** separately on each game-server node afterward.

If a firewall is enabled, allow HTTP/HTTPS. For example, on a server using UFW:

```bash
sudo ufw allow 'Nginx Full'
```

## Install over HTTP (for example, using a server IP)

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --domain 203.0.113.10 --skip-ssl --admin-email you@example.com
```

Use your server's IP address in place of `203.0.113.10`. You can also use a hostname with `--skip-ssl` if you have not set up DNS yet.

## Choose a separate administrator email or password

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- \
  --domain panel.example.com \
  --email you@example.com \
  --admin-email admin@example.com \
  --admin-password 'choose-a-long-password' \
  --admin-username paneladmin
```

With `--admin-password`, choose a value of at least 8 characters. Passwords supplied on the command line may be visible to other local users through process listings; when possible, let the installer generate the password and read it from the root-only credentials file.

To view the underlying installer options:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --help
```

`--email` is used for Let's Encrypt and becomes the initial administrator email when `--admin-email` is not supplied. Provide the real hostname in `--domain`; it must be reachable and not contain `http://`. Run with `--skip-ssl` if a domain certificate cannot be issued yet.

## What the installer does

1. Adds the PHP 8.3 repository when Ubuntu 22.04 or 26.04 needs it.
2. Installs PHP 8.3 with the required extensions, MariaDB, Redis, NGINX, Certbot, Cron, and Composer 2.
3. Creates the Panel database and a dedicated database user with generated credentials.
4. Copies the bundled Panel source (including `public/assets`) to `/var/www/pterodactyl`.
5. Writes a production `.env` using MariaDB and Redis, installs PHP dependencies with Composer, generates `APP_KEY`, runs `migrate --seed --force`, and creates the first root administrator.
6. Configures NGINX and, unless `--skip-ssl` is passed, requests a Let's Encrypt certificate and redirects HTTP to HTTPS.
7. Installs `pteroq.service` for the queue worker and `/etc/cron.d/pterodactyl` for the scheduler.
8. Writes the generated credentials to `/root/pterodactyl-install-credentials.txt` (`chmod 600`) and prints them once.

The administrator password and database password are generated with OpenSSL when omitted. The initial admin username defaults to `admin` and the initial admin email defaults to `--email` (or `admin@<domain>` for a hostname when `--email` was not supplied).

## Manual download from GitHub Release

If you prefer to download the installer yourself, open the [latest installer release](https://github.com/saolyhour404-dev/pterodactyl-panel-custom/releases/latest), download `pterodactyl-installer-ubuntu.sh` and `pterodactyl-installer-ubuntu.sh.sha256` into the same directory, then verify and run:

```bash
sha256sum -c pterodactyl-installer-ubuntu.sh.sha256
sudo bash pterodactyl-installer-ubuntu.sh --domain panel.example.com --email you@example.com
```

Add `--skip-ssl --admin-email you@example.com` for an HTTP-only install.

## After installation

- Open the URL printed at the end of the installer and sign in with the root administrator credentials.
- Save the generated password and then delete `/root/pterodactyl-install-credentials.txt`.
- Back up `APP_KEY` from `/var/www/pterodactyl/.env` separately from the database. Losing it makes encrypted panel data unrecoverable.
- Mail defaults to the `log` mailer in the installer-generated `.env`. Configure SMTP in the admin settings (the settings editor is enabled) or in `.env`.
- To use customized egg banners, open **Admin → Eggs → Configuration → Default Banner Image URL** and enter a direct `http(s)` image URL. Override one server at **Admin → Servers → Details → Dashboard Banner Image URL**.
- Open **Admin → Servers → Console** to view recent console output and send commands to a running server.

## If HTTPS fails

Let's Encrypt requires a working DNS record and reachable ports 80/443. If certificate issuance fails, the installer restores the HTTP-only NGINX configuration and continues; the summary shows an `http://` URL.

After fixing DNS/firewall, you can request a certificate with:

```bash
sudo certbot --nginx --redirect -d panel.example.com -m you@example.com --agree-tos --non-interactive
```

Then change `APP_URL` in `/var/www/pterodactyl/.env` to `https://panel.example.com` and clear cached configuration:

```bash
sudo -u www-data php8.3 /var/www/pterodactyl/artisan config:clear
```

## Publishing a new installer release

Installer releases use tags that start with `installer-v`, for example:

```bash
git tag installer-v2.0.0-custom.2
git push origin installer-v2.0.0-custom.2
```

Pushing the tag runs the **Ubuntu installer release** GitHub Actions workflow. It installs the frontend dependencies, runs `npm run build`, runs `node scripts/build-ubuntu-installer.mjs`, uploads the workflow artifact, and publishes `pterodactyl-installer-ubuntu.sh` plus its `.sha256` checksum on the GitHub release. The root `install.sh` bootstrap always downloads the latest published release asset.

For a local test build:

```bash
npm ci
npm run build
node scripts/build-ubuntu-installer.mjs
```

This creates the git-ignored `dist/pterodactyl-installer-ubuntu.sh` and its checksum. The build script deliberately leaves `node_modules`, `vendor`, tests, documentation, and local `.env` files out of the source archive. PHP dependencies are installed by Composer on the Ubuntu server.

## Validation

The installer script passed a Bash syntax check, and its embedded archive was verified by extracting it in a clean temporary directory and checking the required runtime files. The GitHub installer workflow builds the same script from the committed sources. A complete end-to-end installation against a fresh remote Ubuntu server has not been performed from this development environment.
