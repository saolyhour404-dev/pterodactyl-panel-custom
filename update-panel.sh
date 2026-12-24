#!/usr/bin/env bash
# One-command in-place update for this customized Pterodactyl Panel.
# Downloads the latest source from GitHub, updates application files and commands,
# runs new database migrations, updates built-in eggs, clears caches and restarts services.
# The database, .env, storage, extensions and user files are preserved.
set -Eeuo pipefail

REPO_DEFAULT='saolyhour404-dev/pterodactyl-panel-custom'
BRANCH_DEFAULT='main'
INSTALL_DIR='/var/www/pterodactyl'
ASSUME_YES=0
UPDATE_REPO=''
UPDATE_BRANCH=''
ARCHIVE_URL=''
SKIP_COMPOSER=0
SKIP_SEED=0
NO_RESTART=0
NO_CHOWN=0
WEB_USER=''
WEB_GROUP=''
PHP_BIN=''
TMP_DIR=''
WENT_DOWN=0
COMPLETED=0

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mWarning:\033[0m %s\n' "$*" >&2; }
die() { trap - ERR; printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

cleanup() {
    local status=$?
    if [[ -n "${TMP_DIR:-}" && -d "$TMP_DIR" ]]; then
        rm -rf -- "$TMP_DIR" || true
    fi
    if [[ "${WENT_DOWN:-0}" -eq 1 && "${COMPLETED:-0}" -ne 1 ]]; then
        warn "The Panel remains in maintenance mode. Fix the error above and run: cd $INSTALL_DIR && php artisan up"
    fi
    return "$status"
}
trap cleanup EXIT
trap 'printf "\n\033[1;31mError:\033[0m command failed at line %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

ensure_foreground_tty() {
    local current_group='' foreground_group=''

    current_group=$(ps -o pgid= -p "$$" 2>/dev/null | tr -d '[:space:]' || true)
    foreground_group=$(ps -o tpgid= -p "$$" 2>/dev/null | tr -d '[:space:]' || true)

    [[ -n "$current_group" && -n "$foreground_group" && "$current_group" != "$foreground_group" ]] || return 0

    if command -v python3 >/dev/null 2>&1; then
        python3 -c 'import os, signal, sys
try:
    fd = os.open("/dev/tty", os.O_RDWR)
    signal.signal(signal.SIGTTOU, signal.SIG_IGN)
    os.tcsetpgrp(fd, int(sys.argv[1]))
    os.close(fd)
except Exception:
    pass' "$current_group" 2>/dev/null || true
    elif command -v perl >/dev/null 2>&1; then
        perl -MPOSIX -e '
            my ($pgrp) = @ARGV;
            open(my $tty, "+<", "/dev/tty") or exit 0;
            $SIG{TTOU} = "IGNORE";
            POSIX::tcsetpgrp($tty, $pgrp);
        ' "$current_group" 2>/dev/null || true
    fi
}

usage() {
    cat <<'EOF'
Usage:
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/update-panel.sh | sudo bash -s -- --yes

Updates an existing installation in place from GitHub main. Application code, new
artisan commands, database migrations, built-in eggs and compiled frontend assets are
updated. The database data, .env, storage, extensions and existing user files are kept.

Options:
  --yes, -y                Skip the confirmation prompt (recommended when piped).
  --install-dir PATH       Panel install directory. Default: /var/www/pterodactyl.
  --repo OWNER/NAME        GitHub repository to update from.
                           Default: saolyhour404-dev/pterodactyl-panel-custom.
  --branch BRANCH          Branch to download. Default: main.
  --url URL                Direct .tar.gz source archive URL (overrides --repo/--branch).
  --php PATH               PHP 8.3+ binary. Auto-detects php8.3/php8.4/php.
  --user USER              Web server user for file ownership. Default: detected owner.
  --group GROUP            Web server group for file ownership. Default: detected group.
  --skip-composer          Do not run composer install.
  --skip-seed              Do not update built-in eggs with EggSeeder.
  --no-restart             Do not restart the queue worker or reload PHP-FPM/NGINX.
  --no-chown               Do not change file ownership or storage permissions.
  -h, --help               Show this help and exit.

Tip: after the first update you can also run the built-in command as root:
  cd /var/www/pterodactyl && php artisan p:update --yes
EOF
}

while [[ $# -gt 0 ]]; do
    arg=$1
    shift

    case "$arg" in
        -h|--help)
            usage
            exit 0
            ;;
        --yes|-y)
            ASSUME_YES=1
            ;;
        --skip-composer)
            SKIP_COMPOSER=1
            ;;
        --skip-seed)
            SKIP_SEED=1
            ;;
        --no-restart)
            NO_RESTART=1
            ;;
        --no-chown)
            NO_CHOWN=1
            ;;
        --install-dir|--repo|--branch|--url|--php|--user|--group)
            [[ $# -gt 0 ]] || die "Option $arg requires a value."
            value=$1
            shift
            case "$arg" in
                --install-dir) INSTALL_DIR=$value ;;
                --repo) UPDATE_REPO=$value ;;
                --branch) UPDATE_BRANCH=$value ;;
                --url) ARCHIVE_URL=$value ;;
                --php) PHP_BIN=$value ;;
                --user) WEB_USER=$value ;;
                --group) WEB_GROUP=$value ;;
            esac
            ;;
        --install-dir=*|--repo=*|--branch=*|--url=*|--php=*|--user=*|--group=*)
            opt=${arg%%=*}
            value=${arg#*=}
            case "$opt" in
                --install-dir) INSTALL_DIR=$value ;;
                --repo) UPDATE_REPO=$value ;;
                --branch) UPDATE_BRANCH=$value ;;
                --url) ARCHIVE_URL=$value ;;
                --php) PHP_BIN=$value ;;
                --user) WEB_USER=$value ;;
                --group) WEB_GROUP=$value ;;
            esac
            ;;
        *)
            die "Unknown argument: $arg. Run with --help for usage."
            ;;
    esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run this script as root: sudo bash update-panel.sh --yes"
fi

if [[ ! "$INSTALL_DIR" =~ ^/[A-Za-z0-9._/-]+$ || "$INSTALL_DIR" == *'/../'* || "$INSTALL_DIR" == *'/..' ]]; then
    die "Invalid --install-dir '$INSTALL_DIR'."
fi

while [[ "$INSTALL_DIR" == */ && "$INSTALL_DIR" != '/' ]]; do
    INSTALL_DIR=${INSTALL_DIR%/}
done

[[ "$INSTALL_DIR" != '/' && -n "$INSTALL_DIR" ]] || die "The install directory cannot be the filesystem root."

[[ -f "$INSTALL_DIR/artisan" && -f "$INSTALL_DIR/composer.json" && -f "$INSTALL_DIR/.env" ]] \
    || die "No existing Pterodactyl Panel installation was found at $INSTALL_DIR. Use install.sh for a new install."

command -v curl >/dev/null 2>&1 || die 'curl is required. Install it first: sudo apt-get update && sudo apt-get install -y curl'
command -v tar >/dev/null 2>&1 || die 'tar is required.'

if [[ -z "$PHP_BIN" ]]; then
    if [[ -n "${PHP_BINARY:-}" ]]; then
        PHP_BIN=$PHP_BINARY
    elif command -v php8.3 >/dev/null 2>&1; then
        PHP_BIN=$(command -v php8.3)
    elif command -v php8.4 >/dev/null 2>&1; then
        PHP_BIN=$(command -v php8.4)
    elif command -v php >/dev/null 2>&1; then
        PHP_BIN=$(command -v php)
    else
        die 'PHP 8.3+ is required. Install php8.3-cli and php8.3-fpm first.'
    fi
fi

[[ -x "$PHP_BIN" ]] || die "PHP binary '$PHP_BIN' is not executable."
"$PHP_BIN" -r 'exit(version_compare(PHP_VERSION, "8.3.0", ">=") ? 0 : 1);' \
    || die "PHP 8.3 or newer is required (found $("$PHP_BIN" -r 'echo PHP_VERSION;'))."

if [[ -z "$ARCHIVE_URL" ]]; then
    UPDATE_REPO=${UPDATE_REPO:-${PTERODACTYL_UPDATE_REPOSITORY:-$REPO_DEFAULT}}
    UPDATE_BRANCH=${UPDATE_BRANCH:-${PTERODACTYL_UPDATE_BRANCH:-$BRANCH_DEFAULT}}

    [[ "$UPDATE_REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] \
        || die "Invalid --repo '$UPDATE_REPO'. Use a GitHub repository such as owner/name."
    [[ "$UPDATE_BRANCH" =~ ^[A-Za-z0-9._/-]+$ && "$UPDATE_BRANCH" != *'..'* ]] \
        || die "Invalid --branch '$UPDATE_BRANCH'. Use letters, numbers, dots, underscores, hyphens and slashes only."

    ARCHIVE_URL="https://github.com/${UPDATE_REPO}/archive/refs/heads/${UPDATE_BRANCH}.tar.gz"
elif [[ ! "$ARCHIVE_URL" =~ ^https?://[^[:space:]]+$ ]]; then
    die "Invalid --url '$ARCHIVE_URL'. Use an http:// or https:// URL."
fi

if [[ "$ASSUME_YES" -ne 1 ]]; then
    if ! { true < /dev/tty > /dev/tty; } 2>/dev/null; then
        die "No terminal is available for confirmation. Re-run with --yes to update the Panel."
    fi

    ensure_foreground_tty
    stty sane < /dev/tty 2>/dev/null || true
    stty icrnl echo icanon < /dev/tty 2>/dev/null || true
    printf '\nUpdate the Panel at %s from:\n  %s\n' "$INSTALL_DIR" "$ARCHIVE_URL" > /dev/tty
    printf 'The database data, .env, storage, extensions and user files are preserved.\nType UPDATE to continue: ' > /dev/tty
    IFS= read -r confirm_answer < /dev/tty || confirm_answer=''
    printf '\n' > /dev/tty

    if [[ "$confirm_answer" != 'UPDATE' ]]; then
        die 'Aborted. Nothing was updated.'
    fi
fi

TMP_DIR=$(mktemp -d -t pterodactyl-update.XXXXXXXX) || die 'Could not create a temporary directory.'

log "Downloading Panel source from $ARCHIVE_URL..."
curl -fsSL --retry 3 --connect-timeout 20 "$ARCHIVE_URL" -o "$TMP_DIR/panel.tar.gz" \
    || die "Could not download the update archive from $ARCHIVE_URL."

log 'Extracting the update archive...'
tar -xzf "$TMP_DIR/panel.tar.gz" -C "$TMP_DIR" \
    || die 'The downloaded update archive could not be extracted.'

SOURCE_ROOT=''
for candidate in "$TMP_DIR"/*; do
    if [[ -d "$candidate" && -f "$candidate/artisan" && -f "$candidate/composer.json" ]]; then
        SOURCE_ROOT=$candidate
        break
    fi
done

if [[ -z "$SOURCE_ROOT" && -f "$TMP_DIR/artisan" && -f "$TMP_DIR/composer.json" ]]; then
    SOURCE_ROOT=$TMP_DIR
fi

[[ -n "$SOURCE_ROOT" ]] || die 'The downloaded archive does not contain a Pterodactyl Panel source.'
for required in artisan composer.json composer.lock app public/assets/manifest.json; do
    [[ -e "$SOURCE_ROOT/$required" ]] || die "The update archive is missing required file: $required."
done

cd "$INSTALL_DIR"

log 'Enabling maintenance mode...'
if "$PHP_BIN" artisan down --retry=60 --no-interaction >/dev/null 2>&1 || "$PHP_BIN" artisan down --no-interaction >/dev/null 2>&1; then
    WENT_DOWN=1
else
    warn 'Could not enable maintenance mode; continuing with the update.'
fi

log 'Updating application files (preserving .env, storage, extensions and database)...'
for entry in app bootstrap config database packages public resources routes; do
    [[ -d "$SOURCE_ROOT/$entry" ]] || die "The update archive is missing the $entry directory."
    install -d -m 0755 "$INSTALL_DIR/$entry"
    cp -a "$SOURCE_ROOT/$entry/." "$INSTALL_DIR/$entry/"
done

for file in artisan composer.json composer.lock .env.example update-panel.sh; do
    if [[ -f "$SOURCE_ROOT/$file" ]]; then
        cp -a "$SOURCE_ROOT/$file" "$INSTALL_DIR/$file"
    fi
done

chmod 755 "$INSTALL_DIR/artisan"
[[ -f "$INSTALL_DIR/update-panel.sh" ]] && chmod 755 "$INSTALL_DIR/update-panel.sh"
rm -f "$INSTALL_DIR"/bootstrap/cache/*.php

if [[ "$SKIP_COMPOSER" -ne 1 ]]; then
    log 'Installing PHP dependencies with Composer...'
    export COMPOSER_ALLOW_SUPERUSER=1
    if [[ -n "${COMPOSER_BIN:-}" && -x "${COMPOSER_BIN}" ]]; then
        COMPOSER_CMD=("$COMPOSER_BIN")
    elif command -v composer >/dev/null 2>&1; then
        COMPOSER_CMD=("$(command -v composer)")
    elif [[ -x /usr/local/bin/composer ]]; then
        COMPOSER_CMD=(/usr/local/bin/composer)
    elif [[ -f /usr/local/bin/composer ]]; then
        COMPOSER_CMD=("$PHP_BIN" /usr/local/bin/composer)
    else
        log 'Composer was not found; downloading Composer...'
        curl -fsSL --retry 3 --connect-timeout 20 https://getcomposer.org/composer-stable.phar -o "$TMP_DIR/composer.phar" \
            || die 'Could not download Composer.'
        COMPOSER_CMD=("$PHP_BIN" "$TMP_DIR/composer.phar")
    fi

    "${COMPOSER_CMD[@]}" install --no-dev --optimize-autoloader --no-interaction --prefer-dist --no-progress
fi

log 'Clearing old caches...'
"$PHP_BIN" artisan optimize:clear --no-interaction

log 'Running database migrations...'
"$PHP_BIN" artisan migrate --force --no-interaction

if [[ "$SKIP_SEED" -ne 1 ]]; then
    log 'Updating built-in eggs and seed data...'
    "$PHP_BIN" artisan db:seed --class=EggSeeder --force --no-interaction
fi

log 'Clearing caches...'
"$PHP_BIN" artisan optimize:clear --no-interaction

if [[ "$NO_RESTART" -ne 1 ]]; then
    "$PHP_BIN" artisan queue:restart --no-interaction || warn 'Could not signal the queue worker; restart pteroq.service manually.'
fi

if [[ "$NO_CHOWN" -ne 1 ]]; then
    if [[ -z "$WEB_USER" ]]; then
        WEB_USER=$(stat -c '%U' "$INSTALL_DIR/public" 2>/dev/null || true)
        [[ -n "$WEB_USER" && "$WEB_USER" != 'UNKNOWN' ]] || WEB_USER='www-data'
    fi
    if [[ -z "$WEB_GROUP" ]]; then
        WEB_GROUP=$(stat -c '%G' "$INSTALL_DIR/public" 2>/dev/null || true)
        [[ -n "$WEB_GROUP" && "$WEB_GROUP" != 'UNKNOWN' ]] || WEB_GROUP='www-data'
    fi

    log "Setting file ownership to ${WEB_USER}:${WEB_GROUP}..."
    chown -R "$WEB_USER:$WEB_GROUP" "$INSTALL_DIR"
    find "$INSTALL_DIR/storage" "$INSTALL_DIR/bootstrap/cache" -type d -exec chmod 775 {} +
    find "$INSTALL_DIR/storage" "$INSTALL_DIR/bootstrap/cache" -type f -exec chmod 664 {} +
    if [[ -f "$INSTALL_DIR/.env" ]]; then
        chmod 640 "$INSTALL_DIR/.env"
    fi
fi

if [[ "$WENT_DOWN" -eq 1 ]]; then
    log 'Disabling maintenance mode...'
    "$PHP_BIN" artisan up --no-interaction
    WENT_DOWN=0
fi

if [[ "$NO_RESTART" -ne 1 ]] && command -v systemctl >/dev/null 2>&1; then
    log 'Restarting the queue worker and reloading web services...'
    systemctl try-restart pteroq.service >/dev/null 2>&1 || true
    for service in php8.3-fpm.service php8.4-fpm.service php-fpm.service; do
        if systemctl is-active --quiet "$service" >/dev/null 2>&1; then
            systemctl reload "$service" >/dev/null 2>&1 || systemctl restart "$service" >/dev/null 2>&1 || true
        fi
    done
    if command -v nginx >/dev/null 2>&1 && nginx -t >/dev/null 2>&1; then
        systemctl reload nginx.service >/dev/null 2>&1 || true
    fi
fi

COMPLETED=1

cat <<EOF

========================================================================
 Pterodactyl Panel update is complete
========================================================================
 Updated from:      $ARCHIVE_URL
 Install directory: $INSTALL_DIR
 Database:          preserved, migrations applied
 Built-in eggs:     $([[ "$SKIP_SEED" -eq 1 ]] && echo 'skipped' || echo 'updated')
 Existing files:    .env, storage, extensions, database data preserved
========================================================================

Newly added artisan commands are available now, for example:
  cd $INSTALL_DIR && php artisan p:update --yes
  php artisan list
EOF

exit 0
