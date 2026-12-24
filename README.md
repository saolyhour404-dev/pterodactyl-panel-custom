<p align="center">
  <a href="https://pterodactyl.io">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg">
      <img alt="Pterodactyl" src=".github/assets/logo-light.svg" height="72">
    </picture>
  </a>
</p>

![GitHub Workflow Status](https://img.shields.io/github/actions/workflow/status/pterodactyl/panel/ci.yaml?label=Tests&style=for-the-badge&branch=2.0-develop)
![Discord](https://img.shields.io/discord/122900397965705216?label=Discord&logo=Discord&logoColor=white&style=for-the-badge)
![GitHub Releases](https://img.shields.io/github/downloads/pterodactyl/panel/latest/total?style=for-the-badge)
![GitHub contributors](https://img.shields.io/github/contributors/pterodactyl/panel?style=for-the-badge)

# Pterodactyl Panel

Pterodactyl® is a free, open-source game server management panel built with PHP, React, and Go. Designed with security
in mind, Pterodactyl runs all game servers in isolated Docker containers while exposing a beautiful and intuitive
UI to end users.

Stop settling for less. Make game servers a first class citizen on your platform.

[![Watch: Introducing Pterodactyl v2](.github/assets/v2-video.jpg)](https://www.youtube.com/watch?v=1ER4kv0jVEU)

## What's new in v2

This branch (`2.0-develop`) is where Pterodactyl v2 is being built. It is under active development; the current
stable release line lives on [`1.0-develop`](https://github.com/pterodactyl/panel/tree/1.0-develop).

* **Extension SDK** — extend the panel through a versioned API instead of editing core files, so your changes
  survive updates. Example extensions live in [pterodactyl/extensions](https://github.com/pterodactyl/extensions).
* **Fully modernized tech stack** — Vite, React 19, TanStack Router and Query, Tailwind 4 and Laravel 13.
* **Brand new admin area** — the admin and client areas are now a single React application with one design.
* **One-click egg importer** — browse the egg catalog and import directly from the panel.
* **Theming with design tokens** — restyle the panel without rebuilding it.
* **Still 100% free and open source** — MIT licensed, as always.

## Documentation

* [Panel Documentation](https://docs.pterodactyl.io/v2/panel/getting-started)
* [Wings Documentation](https://docs.pterodactyl.io/v2/wings/installing)
* Or, get additional help [via Discord](https://discord.gg/pterodactyl)

## Ubuntu one-command installation

This customized build can be installed on a fresh Ubuntu server with one command (no arguments needed):

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash
```

The command downloads the latest installer release, verifies its SHA-256 checksum, then automatically installs and
configures PHP, MariaDB, Redis, NGINX, the compiled Panel frontend, banner settings, and admin console. With no
arguments it detects the server's public IPv4 address as the default Panel URL and serves the Panel there over HTTP.
During installation, the terminal prompts for an optional custom Panel domain/URL (press Enter to keep the detected
default, or enter a domain such as `panel.example.com` / `cloud.example.com` / `https://panel.example.com` for automatic
Let's Encrypt HTTPS), then for the administrator email and password (type the password twice, or leave it blank to
auto-generate one). The final summary prints the administrator and database credentials, a generated node deployment
API key, and a ready-to-run one-command node installer.

You can also pass a custom domain/URL directly:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --panel-url https://panel.example.com --email you@example.com
```

You can pre-set the admin login with `--admin-email` / `--admin-password`, or use `--non-interactive` to skip the
prompts. See the [Ubuntu installation guide](docs/INSTALL-UBUNTU.md) for requirements, HTTPS/IP options, and
post-install steps.

## One-command node (new VPS) installation

The Panel installation creates a default location, a node deployment API key, and prints a complete one-command
installer for each new Ubuntu/Debian VPS. The generated node deploy key (`ptdeploy_...`) already contains the Panel URL,
so the command only needs `--api-key` — no `--panel-url` flag:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_your_deploy_key
```

A plain Application API key with nodes, allocations, and locations read/write permissions also works when combined with
`--panel-url https://panel.example.com`.

This single command registers a new node in the Panel, installs Docker and Wings, creates the node configuration,
adds default allocations (`25565-25600`), and starts `wings.service`. Defaults are auto-detected: public IPv4 (HTTP),
first/default location, RAM/disk limits, ports `25565-25600`. When run in a terminal, it prompts for the node domain or
IP — press Enter to keep the detected public IPv4 default (HTTP), or type e.g. `node.example.com` for automatic Let's
Encrypt HTTPS. You can also pass the domain in the same one command:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_your_deploy_key --domain node.example.com
```

Point `node.example.com` DNS at the new VPS first and allow port 80 for certificate issuance. `--fqdn` is an alias for
`--domain`, and `--non-interactive` skips the prompt. See the [node installation guide](docs/INSTALL-NODE.md) for options
and requirements.

In the Panel, **Admin → Nodes → Deploy new node** generates a node deployment API key and a ready one-command installer
that only needs `--api-key` (the Panel URL is embedded in the generated `ptdeploy_...` deploy key, so there is no
`--panel-url` flag). Run it on a new VPS to create and set up another node (VPS 2, etc.) without typing the Panel URL —
it prompts for a node domain or IP, or press Enter to use the detected public IPv4 over HTTP.

Existing Panel nodes can also use **Admin → Nodes → Configuration → Generate Token**: the generated command now installs
Docker + Wings on a fresh VPS and configures that exact node in one command.

## Web app hosting: Python, Node.js, Laravel, PHP, Static sites, Go, Java, and more

This build ships ten built-in **Web Apps** eggs, seeded automatically on fresh installations (and available with `php artisan db:seed --class=EggSeeder --force` on existing Panels):

- **MySQL (MariaDB 11.4)** — standalone MySQL-compatible database server.
- **Redis 7** — standalone persistent Redis cache, queue, and key-value server.
- **Python Web App** — Python 3.12 + FastAPI/Uvicorn runtime (or deploy your own Git project; Django/Flask via `START_COMMAND`).
- **Node.js Web App** — Node.js 24 + Express/Next.js/Fastify/NestJS runtime with automatic `npm install`/`npm run build` and a starter Express app (or deploy your own Git project).
- **Laravel Web App** — Laravel served by FrankenPHP with a bundled MariaDB 11.4 MySQL server that automatically creates the database and user (or connect an external MySQL server with `USE_BUILTIN_MYSQL=0`).
- **PHP Web App** — generic PHP 8 + FrankenPHP + Composer runtime for plain PHP apps, PHP APIs, WordPress, Symfony, CodeIgniter, and other Composer projects.
- **Static Web App** — HTML/CSS/JS, SPA, and docs hosting with Caddy/FrankenPHP, automatic `WEB_ROOT` detection, SPA fallback, and an optional Node.js 24 install/build pipeline.
- **Go Web App** — Go 1.27 web app / API runtime that builds from source and rebuilds automatically when Go files change.
- **Java Web App** — Java 21 web app / API runtime supporting plain Java, Maven, and Gradle wrapper projects.
- **Full-Stack Web App (MySQL + Redis + Python/Laravel)** — one-click all-in-one server with MySQL, Redis, a Python/FastAPI backend, and a Laravel web app on a single allocation port. Use `STACK=node` to run a Node.js 24 web app with the same built-in MySQL and Redis instead.

All runtime eggs also provide an interactive console shell so you can run commands like `ls`, `npm install puppeteer`, `composer require ...`, or `php artisan ...` directly from the server console. Create a server with the **Full-Stack Web App** egg, allocate a port, start it, and open `http://<node-ip>:<port>/` for Laravel or `/api/health` for the Python backend (or set `STACK=node` for a Node.js app). The SSO delivery API accepts `egg` aliases for every built-in web app, including `"fullstack"`/`"web"`, `"laravel"`, `"python"`, `"api"`, `"node"`, `"php"`, `"static"`, `"go"`, `"java"`, `"mysql"`, and `"redis"`. See [docs/WEB-APP-DEPLOYMENT.md](docs/WEB-APP-DEPLOYMENT.md) for variables, credentials, routing, separate-egg setups, and troubleshooting.

## GitHub push-to-deploy

Each server's **GitHub** page (**Server → GitHub**) connects one or more GitHub repositories to a server folder. On every push to the configured branch the Panel downloads the commit archive and copies its files into the server through Wings; you can also trigger **Deploy now** manually. Connecting a repository with a GitHub token creates the repository webhook automatically (otherwise the page shows the payload URL and secret to add it manually), and recent deployments, failures, and webhook status are shown in the page. See [docs/GITHUB-DEPLOYMENT.md](docs/GITHUB-DEPLOYMENT.md) for token permissions, manual webhook setup, protected files, and troubleshooting.

## Custom domains and SSL certificates

Each server's **Custom Domains** page (**Server → Custom Domains**) lets you add your own domain, see the DNS record and allocation to point it at, and secure it with a free **Let's Encrypt** certificate (HTTP-01 or Cloudflare DNS-01 validation) or by importing an existing certificate and private key. Certificates and keys are stored encrypted, and the page shows issuer, covered names, fingerprint and expiry with the option to copy the stored PEM files. See [docs/CUSTOM-DOMAINS.md](docs/CUSTOM-DOMAINS.md) for DNS setup, validation methods, API endpoints, permissions, and configuration.

## SSO server delivery API (selling website integration)

For a selling/billing website, the Panel includes SSO delivery endpoints under `/api/application/sso`:

- `GET /api/application/sso/resources` — list available RAM/disk per node, locations, and eggs.
- `POST /api/application/sso/deliver` — send customer email, `ram`, `cpu`, `ssd`/disk, and `egg`; the Panel automatically
  finds/creates the user, selects a viable node with enough available RAM/disk and egg compatibility, creates the server
  with a free allocation, and returns the server details plus a single-use SSO login URL for the customer.
- `POST /api/application/sso/login` — create an SSO login link for an existing customer/server.

The installer prints an **SSO delivery API key** and endpoint URLs in its final summary. See
[docs/SSO-DELIVERY.md](docs/SSO-DELIVERY.md) for request/response examples and integration details.

## Custom mail / SMTP (Gmail) configuration

`MAIL_MAILER=smtp` is enabled by default so **Admin → Settings → Mail** is editable, and the installer accepts
`--mail-host`, `--mail-port`, `--mail-encryption`, `--mail-username`, `--mail-password`, `--mail-from-address`, and
`--mail-from-name` flags. When the admin email is a `@gmail.com` address those defaults point at `smtp.gmail.com:587`
with TLS; add your 16-character Google App Password in the admin Mail page or via flags. See
[docs/MAIL-CONFIGURATION.md](docs/MAIL-CONFIGURATION.md) for Gmail steps, `php artisan p:environment:mail`, and
troubleshooting.

## Update the Panel in place (keeps database and files)

When new features, fixes, migrations, built-in eggs, compiled frontend assets or artisan commands are added to `main`, update an existing installation without deleting anything:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/update-panel.sh | sudo bash -s -- --yes
```

Or run the built-in artisan command from the Panel directory as root:

```bash
cd /var/www/pterodactyl
sudo php artisan p:update --yes
```

The updater downloads the latest source, puts the Panel in maintenance mode, replaces application files/commands, runs `composer install`, applies new database migrations, reseeds built-in eggs, clears caches, restarts the queue worker/PHP-FPM and brings the Panel back online. The database data, `.env`, `storage/`, `extensions/` and user files are preserved. Options include `--branch`, `--repo`, `--url`, `--skip-composer`, `--skip-seed`, `--no-restart` and `--no-chown`; see [docs/UPDATE-PANEL.md](docs/UPDATE-PANEL.md) for details and troubleshooting.

## Delete / reinstall the Panel

One-command removal (stops/removes Panel services, NGINX site, database, Redis cache, files, and credentials):

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/remove-panel.sh | sudo bash -s -- --yes
```

One-command reinstall (removes the existing Panel and runs the installer again):

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/reinstall-panel.sh | sudo bash -s -- --yes --panel-url https://panel.example.com
```

Both are destructive and permanently delete the existing Panel database/files. Remove extra system packages too by
passing `--purge` to `remove-panel.sh` (optional).

## Sponsors

I would like to extend my sincere thanks to the following sponsors for helping fund Pterodactyl's development.
[Interested in becoming a sponsor?](https://github.com/sponsors/pterodactyl)

| Company                                                                           | About                                                                                                                                                                                                                                           |
|-----------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| [**Buildurly**](https://buildurly.com/)                                           | Buildurly is a hardware procurement company. They deliver tailored, enterprise-grade hardware solutions designed around your unique needs. From sourcing to delivery, Buildurly's white-glove service ensures a seamless, worry-free, professional experience.                                                                                                                                          |
| [**Hosturly**](https://hosturly.com/)                                             | Hosturly is an enterprise hosting provider. They provide cost-effective, high-performance, and reliable services, including VPS, Web, Dedicated, and Colocation.                                                                                |
| [**indifferent broccoli**](https://indifferentbroccoli.com/)                      | indifferent broccoli is a game server hosting and rental company. With them, you get top-notch computer power for your gaming sessions. They destroy lag, latency, and complexity--letting you focus on the fun stuff.                         |
| [**Infraly, LLC**](https://infraly.co/)                                           | Infraly is an infrastructure company powering the next generation of online services. Through their brands, Infraly delivers cutting-edge solutions across multiple markets. Their vertically integrated approach provides unmatched performance, scalability, and reliability, giving our customers full control.                                                                                     |
| [**MineStrator**](https://minestrator.com/)                                       | MineStrator is a game server hosting provider. Looking for the most high-end French hosting company for your Minecraft server? More than 24,000 members on our Discord trust us. Give us a try!                                                |
| [**Physgun**](https://physgun.com/)                                               | Physgun is a game server hosting provider. Most providers rent rack space and rebrand a panel. At Physgun, they engineer the performance, write the features, and staff the support. Physgun truly is game hosting perfected!                   |
| [**WISP**](https://wisp.gg/)                                                      | WISP is an industry-leading SaaS platform for game server management, designed for hosting companies, gaming organizations, and enthusiasts. WISP combines modern, intuitive interfaces with powerful tools, making server deployment and administration seamless, scalable, and efficient.                                                                                                                 |


### Supported Games

Pterodactyl supports a wide variety of games by utilizing Docker containers to isolate each instance. This gives
you the power to run game servers without bloating machines with a host of additional dependencies.

Some of our core supported games include:

* Minecraft — including Paper, Sponge, Bungeecord, Waterfall, and more
* Rust
* Terraria
* Teamspeak
* Mumble
* Team Fortress 2
* Counter Strike: Global Offensive
* Garry's Mod
* ARK: Survival Evolved

In addition to our standard nest of supported games, our community is constantly pushing the limits of this software
and there are plenty more games available provided by the community. Some of these games include:

* Factorio
* San Andreas: MP
* Pocketmine MP
* Squad
* Xonotic
* Starmade
* Discord ATLBot, and most other Node.js/Python discord bots
* [and many more...](https://eggs.pterodactyl.io)

## License

Pterodactyl® Copyright © 2015 - 2022 Dane Everitt and contributors.

Code released under the [MIT License](./LICENSE.md).
