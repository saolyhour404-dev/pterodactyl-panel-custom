# Ubuntu one-command installation from GitHub

Repository: [saolyhour404-dev/pterodactyl-panel-custom](https://github.com/saolyhour404-dev/pterodactyl-panel-custom)

The root `install.sh` bootstrap downloads the latest installer release asset and its SHA-256 checksum from GitHub, verifies the checksum, then runs the self-extracting installer. The release contains this customized Panel — banner image settings, automatic egg banner fallback, the admin Console tab, and compiled frontend assets — so nothing needs to be cloned or built on the Ubuntu server.

## One command

On a fresh Ubuntu server with `sudo`, run this single command — no arguments are needed:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash
```

This single command:

1. Fetches `install.sh` from the repository’s `main` branch.
2. Downloads `pterodactyl-installer-ubuntu.sh` and its `.sha256` file from the latest installer release.
3. Verifies the download before running it.
4. Runs the installer, which automatically detects the server’s public IPv4 address as the default Panel URL (HTTP), prompts in the terminal for an optional custom Panel domain/URL (press Enter to keep the default), installs and configures all requirements and the customized Panel, prompts for the root administrator email and password, creates a default location and node deployment API key, and prints a ready-to-run one-command installer for new node VPS servers.

The one-liner requires the repository and installer release to be publicly accessible. If you rename the repository, update the raw URL and the `PANEL_REPO` default in `install.sh` (or set `PTERODACTYL_PANEL_REPO`), or simply download the release asset manually as described below.

## Requirements

- A **fresh Ubuntu server**: 22.04, 24.04, or 26.04 LTS, with `root`/`sudo` access, a terminal, and systemd.
- Internet access to GitHub, Ubuntu repositories, getcomposer.org, and (when HTTPS is requested) Let's Encrypt.
- For automatic HTTPS with a custom domain: a **public hostname** (for example `panel.example.com`) whose DNS A/AAAA record already points to the server. Ports **80 and 443** must be reachable from the internet before you run the installer.
- The default install directory is `/var/www/pterodactyl`. The installer refuses to continue if it already contains files; it is a fresh-install installer, not an upgrade tool.
- This installs the **Panel only**. Install **Wings** separately on each game-server node afterward.

If a firewall is enabled, allow HTTP/HTTPS. For example, on a server using UFW:

```bash
sudo ufw allow 'Nginx Full'
```

## Install over HTTP using the auto-detected server IP

With no arguments, the installer automatically detects the server's public IPv4 address and serves the Panel at `http://<detected-ip>`. You do not need to pass `--panel-url` or `--email`. You can still specify the IP explicitly if you prefer:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --panel-url http://203.0.113.10
```

Use your server's IP address in place of `203.0.113.10`. `--panel-url http://...` automatically disables HTTPS. You can also use a hostname with `--skip-ssl` if you have not set up DNS yet.

## Custom panel URL and automatic certificate

With no flags, the installer shows a **Panel domain or URL** prompt after printing the detected public IPv4 default, for example:

```text
Panel domain or URL [http://203.0.113.10] (or type panel.example.com / https://cloud.example.com):
```

- Press **Enter** to keep the detected public IPv4 default (HTTP).
- Enter a bare hostname such as `panel.example.com` or `cloud.example.com` to use it with automatic Let's Encrypt HTTPS.
- Enter `http://panel.example.com` or `https://panel.example.com` to choose the scheme explicitly.

You can still skip the prompt entirely with `--panel-url` (or `--domain` for a bare hostname):

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --panel-url https://panel.example.com --email you@example.com
```

Set the DNS A/AAAA record for the hostname to this server before running the command, and make sure ports 80 and 443 are reachable. If a certificate cannot be issued, the installer restores the HTTP NGINX config and tells you at the end.

## Administrator email and password (terminal prompt)

If you omit `--admin-email` or `--admin-password`, the installer asks for them on your terminal before the installation starts. This works with the zero-argument GitHub one-liner: the prompts read from the controlling terminal, not from the piped script. The only earlier question is the optional custom Panel domain/URL prompt (and it is skipped when `--panel-url` or `--domain` is supplied) — the rest of the setup runs automatically.

- **Admin-Email `[default]`** — type the email address you want for the root administrator and press Enter (`Admin-Email:` prompt). For an auto-detected IP there is no default, so a valid email address is required. When `--email` was supplied, or with a hostname domain, press Enter to accept the shown default (`--email`, or `admin@<domain>`).
- **Admin-Password** — type a password of at least 8 characters twice, pressing Enter after each prompt (input is hidden), or press Enter on the blank `Admin-Password` prompt to generate a random password automatically. Nothing is echoed to the screen while you type the password.

The certificate contact is `--email` when supplied, otherwise the administrator email entered at the prompt.

Pass `--non-interactive` to skip both prompts. In that mode, as when no terminal is available, the administrator email defaults as described above (so pass `--admin-email` when using an IP address) and the password is generated automatically.

You can also set the administrator login without prompts:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- \
  --panel-url https://panel.example.com \
  --email you@example.com \
  --admin-email admin@example.com \
  --admin-password 'choose-a-long-password' \
  --admin-username paneladmin
```

`--admin-password` must be at least 8 characters. Passwords supplied on the command line may be visible to other local users through process listings; using the terminal prompt or letting the installer generate the password is safer. To use the same email for the administrator login and Let's Encrypt, omit `--admin-email`: press Enter at the terminal prompt to accept the `--email` default, or run with `--non-interactive`.

To view the underlying installer options:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --help
```

At the end, the installer prints the complete details: Panel URL and HTTPS status, certificate email, administrator email/username/password, database host/name/user/password, Redis address, SMTP mail summary, node deployment API key, SSO delivery API key and endpoints, install directory, PHP version, queue worker, scheduler, and the credentials file path. It also prints a ready-to-run one-command node installer (see [INSTALL-NODE.md](INSTALL-NODE.md)) that registers a new node in this Panel and sets up Wings on a new Ubuntu/Debian VPS. The same credentials and keys are saved to `/root/pterodactyl-install-credentials.txt` with mode `600`.

For selling-website server delivery see [SSO-DELIVERY.md](SSO-DELIVERY.md). For Gmail/custom SMTP setup see [MAIL-CONFIGURATION.md](MAIL-CONFIGURATION.md). To remove or reinstall the Panel see the root `remove-panel.sh` and `reinstall-panel.sh` scripts (commands in the main README).

## What the installer does

1. Adds the PHP 8.3 repository when Ubuntu 22.04 or 26.04 needs it.
2. Installs PHP 8.3 with the required extensions, MariaDB, Redis, NGINX, Certbot, Cron, and Composer 2.
3. Creates the Panel database and a dedicated database user with generated credentials.
4. Copies the bundled Panel source (including `public/assets`) to `/var/www/pterodactyl`.
5. Writes a production `.env` using MariaDB and Redis, installs PHP dependencies with Composer, generates `APP_KEY`, runs `migrate --seed --force` (which also seeds the built-in Web Apps eggs: MySQL/MariaDB 11.4, Redis 7, Python Web App, Node.js Web App, Laravel Web App, PHP Web App, Static Web App, Go Web App, Java Web App, and Full-Stack Web App - see [WEB-APP-DEPLOYMENT.md](WEB-APP-DEPLOYMENT.md)), and creates the first root administrator from the email and password entered at the terminal (or the supplied flags/defaults).
6. Creates a default location, a node deployment Application API key (nodes, allocations, and locations read/write) used by the one-command node installer, and an SSO delivery API key used by the `/api/application/sso` selling-website endpoints.
7. Configures NGINX for the supplied panel URL and, for a hostname unless `--skip-ssl`/`http://` is used, requests a Let's Encrypt certificate and redirects HTTP to HTTPS.
8. Installs `pteroq.service` for the queue worker and `/etc/cron.d/pterodactyl` for the scheduler.
9. Writes the generated credentials and node deployment key to `/root/pterodactyl-install-credentials.txt` (`chmod 600`) and prints all administrator, database, and node deployment details once.

The administrator password and database password are generated with OpenSSL when omitted (including when you leave the password prompt blank). The initial admin username defaults to `admin`. To choose an administrator email use the terminal prompt or `--admin-email`; it also becomes the Let's Encrypt contact when `--email` is not passed. To set the password use the terminal prompt or `--admin-password`; without either, a generated password is printed in the final summary.

## Manual download from GitHub Release

If you prefer to download the installer yourself, open the [latest installer release](https://github.com/saolyhour404-dev/pterodactyl-panel-custom/releases/latest), download `pterodactyl-installer-ubuntu.sh` and `pterodactyl-installer-ubuntu.sh.sha256` into the same directory, then verify and run:

```bash
sha256sum -c pterodactyl-installer-ubuntu.sh.sha256
sudo bash pterodactyl-installer-ubuntu.sh
```

With no flags it auto-detects the server's public IPv4 over HTTP and prompts for the administrator email and password. Add `--panel-url https://panel.example.com --email you@example.com` for a custom domain with automatic HTTPS, or use `--panel-url http://...` / `--skip-ssl` for HTTP.

## After installation

- Open the URL printed at the end of the installer and sign in with the root administrator credentials.
- Save the generated password and then delete `/root/pterodactyl-install-credentials.txt`.
- Back up `APP_KEY` from `/var/www/pterodactyl/.env` separately from the database. Losing it makes encrypted panel data unrecoverable.
- Mail uses `MAIL_MAILER=smtp` by default so **Admin → Settings → Mail** is editable. For Gmail, use `smtp.gmail.com`, port `587`, TLS, your Gmail address, and a 16-character Google App Password; details and CLI/`.env` options are in [MAIL-CONFIGURATION.md](MAIL-CONFIGURATION.md). You can also pass `--mail-host`, `--mail-port`, `--mail-encryption`, `--mail-username`, `--mail-password`, `--mail-from-address`, and `--mail-from-name` during installation.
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
