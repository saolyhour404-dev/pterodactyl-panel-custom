# Deploying web apps, APIs, and static sites with Pterodactyl

This Panel ships ten built-in **Web Apps** eggs so you can deploy databases, full web applications, APIs, and static sites from Pterodactyl, not just game servers. They are seeded automatically on a fresh installation (`php artisan migrate --seed`) and appear in **Admin → Eggs** with the **Web Apps** tag.

| Egg | What it runs | Docker image | Installer image |
| --- | --- | --- | --- |
| `MySQL (MariaDB 11.4)` | MySQL-compatible database server (MariaDB 11.4 LTS) | `ghcr.io/parkervcp/yolks:mariadb_11.4` | `mariadb:11.4` |
| `Redis 7` | Persistent Redis 7 cache / queue / key-value server | `ghcr.io/pterodactyl/yolks:redis_7` | `redis:7-bookworm` |
| `Python Web App` | Python 3.12 + FastAPI/Uvicorn (or your own Git project, Django/Flask via `START_COMMAND`) | `ghcr.io/pterodactyl/yolks:python_3.12` | `python:3.12-slim-bookworm` |
| `Node.js Web App` | Node.js 24 + Express/Next/Fastify/NestJS starter (or your own Git project) | `ghcr.io/pterodactyl/yolks:nodejs_24` | `node:24-bookworm-slim` |
| `Laravel Web App` | Laravel served by FrankenPHP (PHP 8.6 with pdo_mysql, redis, intl, gd, zip, opcache) with a bundled MariaDB 11.4 server; DB and user are created automatically on start | `ghcr.io/parkervcp/yolks:mariadb_11.4` | `mariadb:11.4` |
| `PHP Web App` | Generic PHP 8 served by FrankenPHP + Composer: plain PHP, PHP APIs, WordPress, Symfony, CodeIgniter, and other Composer projects | `ghcr.io/pterodactyl/yolks:debian_bookworm` | `ghcr.io/pterodactyl/installers:debian_bookworm` |
| `Static Web App` | Static HTML/CSS/JS, SPA, and docs sites served by Caddy/FrankenPHP with optional Node.js 24 install/build pipeline and SPA fallback | `ghcr.io/pterodactyl/yolks:nodejs_24` | `node:24-bookworm-slim` |
| `Go Web App` | Go 1.27 `net/http` web app / API runtime with automatic rebuild on source changes | `ghcr.io/pterodactyl/yolks:debian_bookworm` | `ghcr.io/pterodactyl/installers:debian_bookworm` |
| `Java Web App` | Java 21 (JDK) web app / API runtime: plain Java, Maven, and Gradle wrapper projects | `ghcr.io/pterodactyl/yolks:java_21` | `maven:3.9-eclipse-temurin-21` |
| `Full-Stack Web App (MySQL + Redis + Python/Laravel)` | MySQL + Redis + Python backend + Laravel (or a Node.js app with `STACK=node`) in one server, one public port | `ghcr.io/parkervcp/yolks:mariadb_11.4` | `mariadb:11.4` |

> **TL;DR – zero-configuration full stack:** create a server with the **Full-Stack Web App (MySQL + Redis + Python/Laravel)** egg, give it at least **2 GB RAM** and **5 GB disk** (1 GB RAM also works for testing), allocate a port, and start it. You get a working Laravel site on `http://<node-ip>:<port>/` and a FastAPI backend on `http://<node-ip>:<port>/api/health` (also reachable at `/py/`) with MySQL and Redis already wired in.

> **Interactive console commands:** every runtime egg (Python, Node.js, Laravel, PHP, Static, Go, Java, and the Full-Stack Web App) runs an interactive console shell inside `/home/container` while the server stays online. Type commands such as `ls`, `npm install puppeteer`, `python -m pip install ...`, `composer require ...`, or `php artisan ...` in the server console and press Enter; output appears in the console and changes persist in the server volume. In PHP/Laravel eggs the `php` and `composer` commands are shimmed to the bundled FrankenPHP runtime.

## Seeding / updating the eggs

* **New Panel installs** created by `install.sh` / `install-ubuntu.sh` or a manual `php artisan migrate --seed` import the web app eggs automatically.
* **Existing Panels** can import or update them at any time as root:

  ```bash
  cd /var/www/pterodactyl
  sudo -u www-data php8.3 artisan db:seed --class=EggSeeder --force
  ```

  Re-seeding updates the egg definitions (startup scripts and variables) while keeping the tags administrators changed. Existing servers keep running until they are restarted or reinstalled.
* You can also upload the JSON files from `database/Seeders/eggs/web-apps/` in **Admin → Eggs → Import**.

### Node tags

Every web app egg carries the built-in **Web Apps** (`web-app`) tag.

* A node with **no egg tags** accepts every egg, including the web app eggs (this is the default for nodes created by the node installer).
* A node that already has game tags (for example `minecraft`) only accepts web app eggs after you add **Web Apps** to that node in **Admin → Nodes → Tags**. Make sure the node also has the CPU/RAM/disk you want to give web apps.

## Option A — one-click Full-Stack Web App (recommended)

The full-stack egg runs MySQL, Redis, the Python backend, and Laravel inside a single Pterodactyl container. Only the web entrypoint is exposed on the server's primary allocation; MySQL, Redis, and the Python backend listen on private internal ports on `127.0.0.1`. With `STACK=node` it instead runs a Node.js 24 web app directly on the public port alongside the private MySQL and Redis services (the egg keeps its existing name so re-seeding upgrades it in place).

### Settings

| Variable | Default | Description |
| --- | --- | --- |
| `STACK` | `fullstack` | `fullstack` = Laravel + Python API + MySQL + Redis. `laravel` = Laravel + MySQL + Redis only. `python` = Python backend on the public port + MySQL + Redis only. `node` = Node.js 24 web app on the public port + MySQL + Redis only. |
| `LARAVEL_REPO` / `LARAVEL_BRANCH` | empty | Optional Git repository for the Laravel project. Leave blank to create a fresh Laravel app with Composer during installation. |
| `PYTHON_REPO` / `PYTHON_BRANCH` | empty | Optional Git repository cloned into `/backend`. Leave blank for the starter FastAPI backend. |
| `PYTHON_APP` | `main:app` | Uvicorn import path, relative to `/backend`. |
| `PYTHON_WORKERS` | `1` | Number of uvicorn workers. |
| `PYTHON_START_COMMAND` | empty | Custom backend command run from `/backend`. Defaults to `python -m uvicorn $PYTHON_APP --host ... --port ...`. |
| `NODE_REPO` / `NODE_BRANCH` | empty | Optional Git repository cloned into `/home/container` when `STACK=node`. Leave blank for the starter Express app. |
| `NODE_START_COMMAND` | empty | Custom command run from `/home/container` when `STACK=node`. Defaults to `npm start` or an auto-detected entry file. |
| `NODE_INSTALL_COMMAND` | empty | Custom dependency install command for `STACK=node`. Defaults to `npm ci` (with a lockfile) or `npm install`. |
| `NODE_BUILD_COMMAND` | empty | Custom build command for `STACK=node`. Defaults to `npm run build` when a build script exists; set `none` to skip building. |
| `NODE_ENV` | `production` | `NODE_ENV` exposed to the Node.js app when `STACK=node`. |
| `MYSQL_DATABASE` / `MYSQL_USER` | `app` | Database and user created in the bundled MariaDB server. |
| `MYSQL_PASSWORD` | empty | Leave blank to auto-generate a strong password at install. Setting it and restarting updates the database user password and Laravel `.env`. |
| `REDIS_PASSWORD` | empty | Leave blank to auto-generate. Setting it and restarting updates Redis and Laravel `.env`. |
| `APP_NAME`, `APP_ENV`, `APP_DEBUG`, `APP_URL` | `Full-Stack App`, `production`, `false`, empty | Written to Laravel's `.env` on every start. `APP_URL` falls back to `http://localhost:<server-port>`. |
| `APP_KEY` | empty (hidden) | Leave blank to auto-generate and persist a Laravel `APP_KEY`. |
| `AUTO_MIGRATE` | `1` | Run `php artisan migrate --force` on start. Non-fatal warnings are printed if the database is unavailable. |
| `AUTO_UPDATE` | `0` | Pull `LARAVEL_REPO` and `PYTHON_REPO` with `git pull --ff-only` on start. |

### Routing

| Stack | Public port (`SERVER_PORT`) | Internal services (`127.0.0.1`) |
| --- | --- | --- |
| `fullstack` | FrankenPHP serves Laravel; `/api`, `/api/*`, `/py`, and `/py/*` are reverse-proxied to Python | MySQL `13306`, Redis `16379`, Python `18001` (ports shift by one if they collide with `SERVER_PORT`) |
| `laravel` | FrankenPHP serves Laravel | MySQL `13306`, Redis `16379` |
| `python` | Uvicorn serves the Python backend directly | MySQL `13306`, Redis `16379` |
| `node` | Node.js 24 runs the app directly on the public port (`npm start`, detected entry file, or `NODE_START_COMMAND`) | MySQL `13306`, Redis `16379` |

* `/api/*` is forwarded to Python **with the path unchanged** (so the starter backend's `/api/health`, `/api/db-check`, `/api/cache-check`, and `/docs` are available at `/api/...` and also at `/py/api/...`).
* `/py/*` strips the `/py` prefix before forwarding to Python, so `/py/docs` reaches FastAPI's `/docs` and `/py/` reaches the backend root.
* Everything else is handled by Laravel from `/public`.
* **Important:** in `fullstack` mode every `/api/*` request belongs to the Python backend. Laravel routes under `/api/*` are shadowed by the proxy. Put Python routes under `/api/*` (or `/py/*`), keep Laravel routes elsewhere, or choose `STACK=laravel` if you only need Laravel's API.
* A server installed with `STACK=laravel` does not download Python, one installed with `STACK=python` does not download FrankenPHP/Laravel, and one installed with `STACK=node` downloads only Node.js 24 (plus MySQL and Redis) instead of PHP or Python. Switching to a stack whose runtime was not installed prints a clear error on start; reinstall the server (or reinstall with the new `STACK`) to add the missing runtime.
* The `node` stack runs the starter Express app from `/home/container` (or clones `NODE_REPO` there), installs npm dependencies with `npm ci`/`npm install`, runs the `build` script automatically when present, and exposes `DB_HOST`/`DB_PORT`/`DB_DATABASE`/`DB_USERNAME`/`DB_PASSWORD`, `REDIS_HOST`/`REDIS_PORT`/`REDIS_PASSWORD`, `PORT`, `SERVER_PORT`, and `NODE_ENV` to the app. The starter exposes `/`, `/api/health`, `/api/info`, `/api/db-check`, and `/api/cache-check`.

### First start

1. Create the server in **Admin → Servers → Create Server** and choose the **Full-Stack Web App** egg (or use `/api/application/sso/deliver` with `"egg": "fullstack"`).
2. Give it at least **2048 MB RAM** and **5120 MB disk** for a comfortable full stack; **1024 MB RAM / 4096 MB disk** works for a light test.
3. Make sure the node can reach `ghcr.io`, `github.com`, `download.redis.io`, `getcomposer.org`, and Packagist during installation (the installer downloads FrankenPHP, Composer, Python, Redis source, Laravel packages, and PyPI packages).
4. Start the server and watch the console. A successful boot prints `[PteroStack] READY` after MariaDB, Redis, Python, and FrankenPHP are all listening.
5. Open `http://<node-ip>:<allocation-port>/` for Laravel and `.../api/health` for the Python backend.

The installer takes roughly 2–4 minutes on a typical VPS; most of that is compiling Redis, creating the Laravel project, and downloading PHP/Python packages. Reinstalling from the Panel repeats the installation from the egg script.

### Credentials and files

Auto-generated credentials are stored in the server's file manager at:

```
/home/container/.pterostack/secrets.env
```

It contains `SAVED_DB_NAME`, `SAVED_DB_USER`, `SAVED_DB_PASSWORD`, `SAVED_REDIS_PASSWORD`, and `SAVED_APP_KEY`. The first start also writes the MySQL and Redis connection values into `/home/container/.env` for Laravel, and exports `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, and `REDIS_PASSWORD` to the Python backend. Laravel can use Redis with the bundled `phpredis` extension (no extra Composer package needed).

| Path | Contents |
| --- | --- |
| `/home/container` | Laravel project (`artisan`, `public/`, `.env`, `composer.json`) |
| `/home/container/backend` | Python backend (`main.py`, `requirements.txt`, `.pylib/`) |
| `/home/container/php.ini` | PHP limits/OPcache settings read by FrankenPHP |
| `/home/container/.pterostack/start.sh` | Runtime supervisor that starts and stops all services |
| `/home/container/.pterostack/bin` | FrankenPHP, Composer, `redis-server`, `redis-cli` |
| `/home/container/.pterostack/python` | Standalone Python 3.12 runtime |
| `/home/container/.pterostack/data/mysql` | MariaDB data directory |
| `/home/container/.pterostack/data/redis` | Redis AOF/RDB data directory |

Backups of the server volume include the databases, Redis data, application files, and `.pterostack`. To change code, edit files in the Panel file manager or set `LARAVEL_REPO` / `PYTHON_REPO` and reinstall. If you change `backend/requirements.txt`, restart the server; the start script detects the change and runs pip automatically.

### Stopping

Each start script runs `exec bash /home/container/.pterostack/start.sh` and traps `SIGTERM`/`SIGINT`, so the Panel's Stop/Restart actions shut down FrankenPHP, Python, Redis, and MariaDB cleanly before the container exits. Do not use Kill unless Stop hangs.

## Option B — separate eggs (database/cache servers + app servers)

Use this when you want to scale or share MySQL and Redis between multiple application servers.

### 1. Deploy a MySQL server

Create a server with the **MySQL (MariaDB 11.4)** egg. It listens on the node IP and the server's primary allocation port.

* `MYSQL_DATABASE` (default `app`) — database created on start.
* `MYSQL_USER` (default `app`) — user with full privileges on that database.
* `MYSQL_PASSWORD` — leave blank to auto-generate. If generated, read `SAVED_DB_PASSWORD` from `/home/container/.pterostack/secrets.env` in the server's file manager. Setting a value in the startup variables and restarting updates the password.

Connection details for other servers:

```
Host:     <node IP or hostname>
Port:     <MySQL server's allocation port>
Database: app (or MYSQL_DATABASE)
User:     app (or MYSQL_USER)
Password: MYSQL_PASSWORD (or SAVED_DB_PASSWORD in .pterostack/secrets.env)
```

The database is bound to `0.0.0.0:<allocation-port>` with a generated user password. The MariaDB `root` account is restricted to the local socket inside the container and is not exposed.

### 2. Deploy a Redis server

Create a server with the **Redis 7** egg. It listens on the node IP and the server's primary allocation port.

* `REDIS_PASSWORD` — leave blank to auto-generate. When generated, read `SAVED_REDIS_PASSWORD` from `/home/container/.pterostack/secrets.env`, or set the variable explicitly and restart.
* `REDIS_MAXMEMORY_MB` — optional; `0` (default) uses 80% of the server's memory limit.

Persistence (AOF + RDB snapshots) is stored in `/home/container/.redis`. Use `Host = <node IP>`, `Port = <Redis allocation port>`, and the password from above.

### 3. Deploy a Python Web App

Create a server with the **Python Web App** egg. Leave `GIT_REPO` blank to create a starter FastAPI app, or provide a repository URL and optional branch.

* The app is served on the primary allocation port with `python -m uvicorn $APP_MODULE --host 0.0.0.0 --port $SERVER_PORT`. Set `APP_MODULE` (default `main:app`) or `START_COMMAND` to use Gunicorn/Django/Flask instead.
* `requirements.txt` (or `REQUIREMENTS_FILE`) is installed into `.pylib` during installation and again on start whenever the file changes.
* Point `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` at your MySQL server and `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` at your Redis server. The starter app exposes `/api/health`, `/api/info`, `/api/db-check` (MySQL check), `/api/cache-check` (Redis check), and `/docs`.
* Set `AUTO_UPDATE=1` to run `git pull --ff-only` on start.

### 4. Deploy a Laravel Web App

Create a server with the **Laravel Web App** egg. Leave `GIT_REPO` blank for a fresh Composer-created Laravel project, or point it at an existing Laravel repository.

* The project is served from `/public` by FrankenPHP on the primary allocation port. PHP 8.6 and common Laravel extensions (pdo_mysql, mysqli, redis, intl, gd, zip, mbstring, curl, openssl, opcache, etc.) are bundled in the downloaded FrankenPHP binary; Composer is downloaded too.
* **Built-in MySQL (default):** `USE_BUILTIN_MYSQL=1` starts a bundled MariaDB 11.4 server inside the container on `127.0.0.1:13306` (auto-adjusted if the allocation port is `13306`). On every start it automatically creates `DB_DATABASE` (default `laravel`) and the `DB_USERNAME`/`DB_PASSWORD` user (a random password is generated at install when `DB_PASSWORD` is blank and saved in `.pterostack/secrets.env`), then points Laravel's `.env` at it. No separate MySQL server is required.
* **External MySQL:** set `USE_BUILTIN_MYSQL=0` and fill `DB_HOST`, `DB_PORT` (the external MySQL server's allocation port), `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD`. The bundled database is skipped in this mode.
* Optional external Redis: set `USE_REDIS=1` and fill in `REDIS_HOST`, `REDIS_PORT` (the Redis server's allocation port), and `REDIS_PASSWORD`; the built-in MariaDB and Laravel still work without Redis.
* `APP_NAME`, `APP_ENV`, `APP_DEBUG`, `APP_URL`, and the database/Redis values are written to `.env` on every start. `APP_KEY` is auto-generated at installation and persisted in `.pterostack/secrets.env`.
* `AUTO_MIGRATE=1` runs `php artisan migrate --force` on start (warnings are non-fatal); `AUTO_UPDATE=1` pulls your Git repository first.
* If your repository expects build steps (for example `npm ci && npm run build`), use the **Node.js Web App** egg or commit the built assets; this egg intentionally does not require Node.js on the node.
* Existing crashes with `start.sh: No such file or directory` mean the egg install script was skipped or did not finish. After updating to this Panel version, open the server in **Admin → Servers → Manage**, set **Docker Image** on the **Startup** tab to `MariaDB 11.4 + FrankenPHP` (`ghcr.io/parkervcp/yolks:mariadb_11.4`), and click **Reinstall Server** (or **Settings → Reinstall Server** in the server area) with **Skip Egg Install Script** disabled so `.pterostack/start.sh` and the bundled MariaDB data directory are created. Existing servers keep their previously selected Docker image after the egg is re-seeded, so the image must be updated explicitly (or recreate the server).

### 5. Deploy a Node.js Web App

Create a server with the **Node.js Web App** egg (Docker image `ghcr.io/pterodactyl/yolks:nodejs_24`, Node.js 24 with npm and git). Leave `GIT_REPO` blank to create a starter Express app, or point it at an existing Node.js project URL with an optional `GIT_BRANCH`.

* The project lives in `/home/container`. On install and on every start, the start script compares the hash of `package.json`, `package-lock.json`, and `npm-shrinkwrap.json` against `.pterostack/node-deps.sha256`. When they change it runs `npm ci` (when a lockfile exists) or `npm install`, including dev dependencies; set `INSTALL_COMMAND` to replace that command.
* After installing dependencies it runs `npm run build` automatically when `package.json` defines a `build` script. Set `BUILD_COMMAND` to a custom build command, or `BUILD_COMMAND=none` to skip building. The build step must not need to stay running in the background.
* The app listens on the primary allocation port. `START_COMMAND` defaults to `npm start` when `package.json` has a `start` script, otherwise `node <main>` from `package.json`, otherwise the first existing entry file among `server.js`, `index.js`, `app.js`, `main.js`, `src/index.js`, `src/server.js`, `dist/server.js`, and `dist/index.js`. Set `START_COMMAND` for Next.js (`next start -p $PORT`), custom servers, or monorepos.
* Exported environment: `PORT` and `SERVER_PORT` (the allocation port), `HOST` (defaults to `0.0.0.0`), `NODE_ENV`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_NAME`, `DB_USERNAME`, `DB_USER`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, and `REDIS_PASSWORD`. Point the `DB_*` and `REDIS_*` values at your MySQL and Redis servers from steps 1 and 2, or use the all-in-one Full-Stack Web App egg with `STACK=node`.
* The starter app exposes `/` (HTML), `/api/health`, `/api/info`, `/api/db-check` (MySQL check), and `/api/cache-check` (Redis check). Copy these files to a real project or replace them with your repository.
* If your project uses pnpm, Yarn, or a custom build pipeline, provide `INSTALL_COMMAND`/`BUILD_COMMAND`/`START_COMMAND` commands; the Node.js 24 image includes `corepack`, so for example `INSTALL_COMMAND="corepack pnpm install --prod=false"` and `START_COMMAND="corepack pnpm start"` work without relying on shims that disappear between container restarts.
* Set `AUTO_UPDATE=1` to run `git pull --ff-only` on start. For automatic deployment from GitHub pushes directly into this server's files, see [GITHUB-DEPLOYMENT.md](GITHUB-DEPLOYMENT.md).

### 6. Deploy a PHP Web App (plain PHP, WordPress, Symfony, APIs)

Create a server with the **PHP Web App** egg. Leave `GIT_REPO` blank to create a starter PHP app, or point it at an existing PHP repository and optional `GIT_BRANCH`.

* The app is served by FrankenPHP on the primary allocation port with PHP 8, Composer, and common extensions bundled (pdo_mysql, mysqli, redis, intl, gd, zip, mbstring, curl, openssl, opcache). `WEB_ROOT` selects the document root relative to `/home/container`; leave it blank to auto-detect `public/`, `www/`, `htdocs/`, `public_html/`, or `web/` when they contain `index.php` (otherwise the project root is served). For WordPress put the files in the root (or set `WEB_ROOT`) and configure the database in `wp-config.php` using the `DB_*` values.
* `composer.json` dependencies are installed during installation and again on start whenever `composer.json`/`composer.lock` changes. Set `COMPOSER_INSTALL_COMMAND` to replace the automatic Composer install command. `--no-scripts` is used for safety; run any custom Composer scripts from the console if your project needs them.
* `PHP_MEMORY_LIMIT` (default `256M`), `PHP_UPLOAD_MAX_FILESIZE` (default `100M`), and `PHP_POST_MAX_SIZE` (default `100M`) are written to `/home/container/php.ini` on every start. `APP_NAME`, `APP_ENV`, `APP_DEBUG`, `APP_URL`, `PORT`, `SERVER_PORT`, `DB_*`, and `REDIS_*` are exported to the app.
* The starter app exposes `/` (HTML), `/api/health`, `/api/info`, `/api/db-check` (MySQL check), and `/api/cache-check` (Redis check). Use `APP_URL`, `DB_*`, and `REDIS_*` with your separate MySQL/Redis servers, or with the Full-Stack egg.
* The console shell provides `php` and `composer` shims backed by the bundled FrankenPHP/Composer binaries, so commands like `php -v`, `composer require ...`, and `php artisan ...` work from the Panel console.

### 7. Deploy a Static Web App (HTML, SPA, docs)

Create a server with the **Static Web App** egg. Leave `GIT_REPO` blank to create a starter landing page, or point it at an existing static site repository and optional `GIT_BRANCH`.

* Static files are served by Caddy (via FrankenPHP) on the primary allocation port with gzip/zstd compression. `WEB_ROOT` chooses the folder to serve relative to `/home/container`; leave it blank to auto-detect `dist/`, `build/`, `out/`, `public/`, `_site/`, or `site/` when they contain `index.html` (otherwise the project root is served).
* `SPA_FALLBACK=1` (default) rewrites unknown paths to `/index.html` so React/Vue/Svelte SPA routers work. Set `SPA_FALLBACK=0` for multi-page sites and normal 404 handling.
* Optional Node.js 24 build pipeline: when `package.json` exists, dependencies are installed during installation and again on start whenever `package.json` or lockfiles change (`npm ci` when a lockfile exists, otherwise `npm install`, including dev dependencies), then `npm run build` runs automatically if `package.json` defines a `build` script. Use `INSTALL_COMMAND`/`BUILD_COMMAND` to customize or `BUILD_COMMAND=none` to skip building. This works for Vite, React, Vue, Astro, Create React App, Next.js static exports, and similar tools; commit prebuilt files or build them with the pipeline.
* `NODE_ENV`, `PORT`, `SERVER_PORT`, and `HOST` are exported to the build/runtime. No database or Redis server is required for static sites.

### 8. Deploy a Go Web App / API

Create a server with the **Go Web App** egg. Leave `GIT_REPO` blank to create a starter `net/http` app, or point it at an existing Go repository and optional `GIT_BRANCH`.

* The installer downloads the Go toolchain (`GO_VERSION`, default `1.27.5`) into `/home/container/.pterostack/go` and compiles the project with `go build -trimpath -ldflags="-s -w" -o .pterostack/app/server .`. Set `BUILD_COMMAND` if your main package is not at the repository root (for example `go build -o .pterostack/app/server ./cmd/server`) or if you need custom flags.
* On every start the script hashes Go sources, `go.mod`/`go.sum`/`go.work` files, and build settings; if anything changed since the last build it rebuilds automatically (with module cache stored in `.pterostack/cache/go-mod`). Set `START_COMMAND` to run something else instead of the compiled `.pterostack/app/server` binary.
* Exported environment: `PORT` and `SERVER_PORT` (allocation port), `HOST`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_NAME`, `DB_USERNAME`, `DB_USER`, `DB_PASSWORD`, `REDIS_HOST`, `REDIS_PORT`, and `REDIS_PASSWORD`.
* The starter app exposes `/` (HTML), `/api/health`, and `/api/info`. Go modules are downloaded from `proxy.golang.org` during builds, so the node needs outbound HTTPS access when you add dependencies.

### 9. Deploy a Java Web App / API (plain Java, Maven, Gradle)

Create a server with the **Java Web App** egg (JDK 21). Leave `GIT_REPO` blank to create a starter JDK `com.sun.net.httpserver` app, or point it at an existing Java repository and optional `GIT_BRANCH`.

* The installer copies Maven into `.pterostack/maven` and supports three build styles automatically: a `pom.xml` Maven project (or committed `./mvnw` wrapper), a Gradle project with the Gradle wrapper (`./gradlew`), or plain Java sources compiled with `javac`/`jar`. Output is written to `.pterostack/app/server.jar`. Set `BUILD_COMMAND` to replace the automatic build (write your jar to `.pterostack/app/server.jar`, or point `APP_JAR`/`START_COMMAND` at it).
* On every start the script hashes Java/Kotlin sources, `pom.xml`, Gradle files, and build settings; if anything changed it rebuilds automatically. Maven dependencies are cached in `.pterostack/m2`.
* Variables: `START_COMMAND` (replace `java -jar`), `APP_JAR` (path to the jar to run, default `.pterostack/app/server.jar`), `MAIN_CLASS` (for plain Java sources), and `JAVA_OPTS` (extra JVM flags such as `-Xms128m -Xmx512m`). `DB_*`, `REDIS_*`, `PORT`, `SERVER_PORT`, and `HOST` are exported to the app.
* The starter app exposes `/` (HTML), `/api/health`, and `/api/info`. Spring Boot and other executable-jar frameworks work by deploying their repository and letting Maven/Gradle build the fat jar.

## Deploying through the SSO delivery API

The SSO endpoints in [SSO-DELIVERY.md](SSO-DELIVERY.md) accept the built-in web app egg aliases in addition to an egg ID, UUID, or exact name:

| Alias | Egg |
| --- | --- |
| `mysql`, `mariadb`, `database` | `MySQL (MariaDB 11.4)` |
| `redis` | `Redis 7` |
| `python`, `python-web`, `python-web-app`, `api`, `python-api` | `Python Web App` |
| `node`, `nodejs`, `node-web`, `node-web-app`, `nodejs-web-app` | `Node.js Web App` |
| `laravel`, `laravel-web`, `laravel-web-app` | `Laravel Web App` |
| `php`, `php-web`, `php-web-app`, `wordpress`, `symfony` | `PHP Web App` |
| `static`, `static-web`, `static-web-app`, `static-site`, `html`, `site`, `spa` | `Static Web App` |
| `go`, `golang`, `go-web`, `go-web-app`, `golang-web-app`, `go-api` | `Go Web App` |
| `java`, `java-web`, `java-web-app`, `spring`, `spring-boot` | `Java Web App` |
| `fullstack`, `full-stack`, `full-stack-web-app`, `fullstack-web-app`, `webapp`, `web-app`, `web` | `Full-Stack Web App (MySQL + Redis + Python/Laravel)` |

`GET /api/application/sso/resources` includes an `egg_aliases` map (alias → egg name) alongside the `eggs` list.

Example — deliver a full-stack web app server from your selling website:

```bash
curl -sS -X POST https://panel.example.com/api/application/sso/deliver \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer@example.com",
    "name": "Customer Web App",
    "ram": 2048,
    "cpu": 200,
    "ssd": 5120,
    "egg": "fullstack",
    "external_id": "web-order-1001",
    "start_on_completion": true,
    "environment": {
      "STACK": "fullstack",
      "MYSQL_DATABASE": "customer_app",
      "MYSQL_USER": "customer_app",
      "LARAVEL_REPO": "https://github.com/example/laravel-app",
      "PYTHON_REPO": "https://github.com/example/python-backend",
      "APP_URL": "https://customer.example.com"
    }
  }'
```

The response's `attributes.server.allocation.address` and `attributes.sso_url` let you show the customer their app URL and sign them into the Panel. `external_id` keeps retries idempotent.

Examples for the other runtime categories:

```bash
# Static website / SPA (no database required)
curl -sS -X POST https://panel.example.com/api/application/sso/deliver \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@example.com","ram":512,"ssd":2048,"egg":"static","start_on_completion":true,"environment":{"GIT_REPO":"https://github.com/example/site","SPA_FALLBACK":"1"}}'

# PHP app / WordPress / Symfony / PHP API
curl -sS -X POST https://panel.example.com/api/application/sso/deliver \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@example.com","ram":1024,"ssd":4096,"egg":"php","start_on_completion":true,"environment":{"GIT_REPO":"https://github.com/example/php-app","WEB_ROOT":"public"}}'

# Go or Java API (use egg "go" / "java" / "spring")
curl -sS -X POST https://panel.example.com/api/application/sso/deliver \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json" \
  -H "Content-Type: application/json" \
  -d '{"email":"customer@example.com","ram":1024,"ssd":4096,"egg":"go","start_on_completion":true,"environment":{"GIT_REPO":"https://github.com/example/go-api"}}'
```

The `environment` object works the same way for every egg (`egg` alias `api` maps to the Python FastAPI API runtime, and `web`/`webapp` map to the all-in-one Full-Stack Web App).

Deploying separate servers (for example selling a MySQL add-on and a Laravel or Node.js app) works the same way: call `/sso/deliver` once per server with `"egg": "mysql"`, `"egg": "redis"`, `"egg": "laravel"`, `"egg": "python"`, `"egg": "node"`, `"egg": "php"`, `"egg": "static"`, `"egg": "go"`, or `"egg": "java"`, then pass the database/cache allocation details to the app server's `environment` (using the generated DB/Redis password from `.pterostack/secrets.env`, or set explicit passwords with `MYSQL_PASSWORD` / `REDIS_PASSWORD` up front so your billing system knows them). For example, `{"egg": "node", "environment": {"GIT_REPO": "https://github.com/example/node-app", "BUILD_COMMAND": "npm run build", "START_COMMAND": "npm start"}}` provisions a Node.js 24 app server.

## Troubleshooting

* **Installation fails downloading binaries:** The node must have outbound HTTPS/DNS access to GitHub (`github.com`, `objects.githubusercontent.com`, `raw.githubusercontent.com`), `download.redis.io`, `getcomposer.org`, Packagist (`repo.packagist.org`), and PyPI (`pypi.org`, `files.pythonhosted.org`). Check the server's install log in **Admin → Servers → server → Install Log**.
* **`bash: /home/container/.pterostack/start.sh: No such file or directory` (exit code 127):** The server was started before the egg install script ran, or the installation failed/was skipped. Update/reseed the Panel (`php artisan db:seed --class=EggSeeder --force`), open the server in **Admin → Servers → Manage**, set the **Docker Image** to `MariaDB 11.4 + FrankenPHP` (`ghcr.io/parkervcp/yolks:mariadb_11.4`), leave **Skip Egg Install Script** disabled, and click **Reinstall Server**. The installer creates `.pterostack/start.sh` and the bundled MariaDB runtime, and an early placeholder is written first so an interrupted install produces a clear error instead of exit code 127. Existing servers keep their old image after re-seeding, so update it manually or recreate the server.
* **Server starts but the page returns 500:** Open `/home/container/storage/logs/laravel.log` (or `journalctl -u wings` if a process exits). Check that `.env` is readable and `storage/` plus `bootstrap/cache/` are writable. In separate-egg mode confirm `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` match the MySQL server's allocation and credentials, and that the node firewall allows the app server to reach the MySQL/Redis allocation ports.
* **`/api/*` returns Laravel output instead of the Python backend:** Check `STACK=fullstack` and inspect `.pterostack/Caddyfile` / the console; the start script rewrites the Caddyfile on boot. Remember that `/api/*` always goes to Python in fullstack mode.
* **Python import error after changing `requirements.txt`:** Restart the server so the start script reinstalls `.pylib`, then check the console output. For a custom project set `PYTHON_APP` to your actual ASGI import path (for example `app.main:app`).
* **Node.js app exits or does not open the port:** Check the console for `npm ci`/`npm install` or build errors and confirm your app listens on `process.env.PORT` (or `SERVER_PORT`) on `0.0.0.0`, not only on `127.0.0.1` or a hard-coded port. If `npm start` does not exist, set `START_COMMAND` (for example `node dist/server.js` or `next start -p $PORT`). If the automatic build script is not meant for production, set `BUILD_COMMAND=none`. Native npm modules are compiled during install because build tools are installed in the installer container.
* **Port already in use / invalid STACK / missing password:** The start scripts validate `STACK`, database/user names, and secrets and print a clear `[PteroStack] ERROR:` line before exiting. Reinstall the server if `.pterostack/secrets.env` was deleted.
* **RAM usage is too high on a 1 GB server:** Lower Redis memory usage via `REDIS_MAXMEMORY_MB`, reduce `PYTHON_WORKERS` to 1, and keep `APP_DEBUG=false`. For production use at least 2 GB RAM.
* **Updating runtime versions:** The egg installer pins FrankenPHP `v1.14.2`, Redis `7.4.5`, Python `3.12.16` (python-build-standalone `20261215`), Node.js `24.24.0` (for the `node` stack runtime), Go `1.27.5` (override with `GO_VERSION` before installing the Go egg), Java 21, and Composer stable. Re-seeding an updated egg replaces the installer script for future installs/reinstalls.
* **PHP / Laravel console has no `php` command?** The PHP and Laravel eggs create `php`/`composer` shims in `.pterostack/bin` and add them to `PATH` on start; restart the server after re-seeding the eggs so the start script installs the shims. If you changed files from the console or GitHub deployment and the site still shows old code, restart the server (PHP and Composer dependencies are re-checked on start).
* **Go / Java build fails:** Check the console build output. For Go make sure `BUILD_COMMAND` points at your main package (the default builds `.`); for Java Maven projects commit `./mvnw` or use the automatic `.pterostack/maven`, and for Gradle projects commit the `./gradlew` wrapper. Plain Java sources are compiled with `javac` and need a main class (set `MAIN_CLASS` if auto-detection does not find it).

## Security notes

* In the full-stack egg, MySQL (trusted `127.0.0.1` only), Redis (`127.0.0.1` only), and the Python backend (`127.0.0.1` only) are not reachable directly from the internet; only the web entrypoint on the allocation port is public. In `STACK=node` mode the Node.js app is the public entrypoint on the allocation port and MySQL/Redis stay bound to `127.0.0.1`.
* Standalone MySQL and Redis eggs intentionally listen on the allocation port so other Pterodactyl servers can connect. They require a password for application users/clients. Treat the generated passwords as secrets and rotate them by changing `MYSQL_PASSWORD` / `REDIS_PASSWORD` and restarting.
* In `fullstack` mode, `/api/health`, `/api/info`, `/api/db-check`, and `/api/cache-check` from the starter backend are publicly reachable (without credentials) for smoke testing. Remove or protect them before serving real customer traffic.
* `APP_DEBUG=false` is the default. Do not enable debug mode on a public server.
