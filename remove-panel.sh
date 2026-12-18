#!/usr/bin/env bash
# One-command removal of this customized Pterodactyl Panel installation from a VPS.
# Stops/removes Panel services, NGINX site, database/user, files, and credentials so the
# Panel installer can be run again on a clean system. Pass --yes to skip confirmation.
set -Eeuo pipefail

INSTALL_DIR='/var/www/pterodactyl'
ASSUME_YES=0
PURGE_PACKAGES=0
CREDENTIAL_FILE='/root/pterodactyl-install-credentials.txt'
DB_NAME='panel'
DB_USER='pterodactyl'
DB_NAME_SET=0
DB_USER_SET=0

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mWarning:\033[0m %s\n' "$*" >&2; }
die() { trap - ERR; printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }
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
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/remove-panel.sh | sudo bash -s -- --yes

Removes the customized Pterodactyl Panel from this VPS so it can be reinstalled:
  - Stops and removes pteroq.service and /etc/cron.d/pterodactyl
  - Removes the NGINX pterodactyl.conf site and reloads NGINX
  - Drops the Panel database and database user from MariaDB (when available)
  - Flushes the local Redis database used for Panel cache/sessions
  - Deletes the install directory (default /var/www/pterodactyl) and credentials file
  - Leaves system packages (PHP, MariaDB, Redis, NGINX, Certbot) installed by default

Options:
  --yes, -y               Do not ask for confirmation (required in non-interactive use).
  --install-dir PATH      Install directory to remove. Default: /var/www/pterodactyl.
  --db-name NAME          Panel database name. Default: read from credentials file or panel.
  --db-user USER          Panel database user. Default: read from credentials file or pterodactyl.
  --purge                 Also purge installed packages (NGINX, MariaDB, Redis, PHP packages,
                          Certbot) and load /usr/local/bin/composer. Destructive; optional.
  -h, --help              Show this help and exit.

After removal, reinstall with install.sh or run reinstall-panel.sh for remove + install
in one command. WARNING: this permanently deletes the Panel database and files.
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
        --purge)
            PURGE_PACKAGES=1
            ;;
        --install-dir=*)
            INSTALL_DIR=${arg#*=}
            ;;
        --install-dir)
            [[ $# -gt 0 ]] || die "Option --install-dir requires a value."
            INSTALL_DIR=$1
            shift
            ;;
        --db-name=*)
            DB_NAME=${arg#*=}
            DB_NAME_SET=1
            ;;
        --db-name)
            [[ $# -gt 0 ]] || die "Option --db-name requires a value."
            DB_NAME=$1
            shift
            DB_NAME_SET=1
            ;;
        --db-user=*)
            DB_USER=${arg#*=}
            DB_USER_SET=1
            ;;
        --db-user)
            [[ $# -gt 0 ]] || die "Option --db-user requires a value."
            DB_USER=$1
            shift
            DB_USER_SET=1
            ;;
        *)
            die "Unknown argument: $arg. Run with --help for usage."
            ;;
    esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run this script as root: sudo bash $0 --yes"
fi

if [[ ! "$INSTALL_DIR" =~ ^/[A-Za-z0-9._/-]+$ || "$INSTALL_DIR" == *'/../'* || "$INSTALL_DIR" == *'/..' ]]; then
    die "Invalid --install-dir '$INSTALL_DIR'. Use an absolute path containing letters, digits, dots, underscores, hyphens, and slashes."
fi

while [[ "$INSTALL_DIR" == */ && "$INSTALL_DIR" != '/' ]]; do
    INSTALL_DIR=${INSTALL_DIR%/}
done

[[ "$INSTALL_DIR" != '/' && -n "$INSTALL_DIR" ]] || die "The install directory cannot be the filesystem root."

if [[ -f "$CREDENTIAL_FILE" ]]; then
    if [[ "$DB_NAME_SET" -eq 0 ]]; then
        credential_db=$(sed -n 's/^Database name:[[:space:]]*//p' "$CREDENTIAL_FILE" | head -n 1 | tr -d '\r' | tr -d '[:space:]' || true)
        [[ -z "$credential_db" ]] || DB_NAME=$credential_db
    fi

    if [[ "$DB_USER_SET" -eq 0 ]]; then
        credential_user=$(sed -n 's/^Database user:[[:space:]]*//p' "$CREDENTIAL_FILE" | head -n 1 | tr -d '\r' | tr -d '[:space:]' || true)
        [[ -z "$credential_user" ]] || DB_USER=$credential_user
    fi
fi

[[ "$DB_NAME" =~ ^[A-Za-z0-9_]{1,64}$ ]] || die "Invalid database name '$DB_NAME'."
[[ "$DB_USER" =~ ^[A-Za-z0-9_]{1,32}$ ]] || die "Invalid database user '$DB_USER'."

if [[ "$ASSUME_YES" -ne 1 ]]; then
    if ! { true < /dev/tty > /dev/tty; } 2>/dev/null; then
        die "No terminal is available for confirmation. Re-run with --yes to remove the Panel."
    fi

    ensure_foreground_tty
    printf '\nThis will permanently delete the Panel at %s, its database "%s", and its credentials.\n' "$INSTALL_DIR" "$DB_NAME" > /dev/tty
    printf 'Type DELETE to continue: ' > /dev/tty
    IFS= read -r confirm_answer < /dev/tty || confirm_answer=''
    printf '\n' > /dev/tty

    if [[ "$confirm_answer" != 'DELETE' ]]; then
        die "Aborted. Nothing was removed."
    fi
fi

log 'Stopping and removing the Panel queue worker and scheduler...'
systemctl disable --now pteroq.service >/dev/null 2>&1 || true
rm -f /etc/systemd/system/pteroq.service
rm -f /etc/cron.d/pterodactyl
systemctl daemon-reload >/dev/null 2>&1 || true

log 'Removing the NGINX Panel site...'
rm -f /etc/nginx/sites-enabled/pterodactyl.conf /etc/nginx/sites-available/pterodactyl.conf /root/.pterodactyl-nginx-http.conf
if command -v nginx >/dev/null 2>&1; then
    nginx -t >/dev/null 2>&1 && systemctl reload nginx.service >/dev/null 2>&1 || true
fi

if command -v mariadb >/dev/null 2>&1 && mariadb -uroot -e 'SELECT 1' >/dev/null 2>&1; then
    log "Dropping the Panel database '$DB_NAME' and user '$DB_USER'..."
    mariadb -uroot <<SQL
DROP DATABASE IF EXISTS \`${DB_NAME}\`;
DROP USER IF EXISTS '${DB_USER}'@'127.0.0.1';
DROP USER IF EXISTS '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL
else
    warn 'MariaDB is not running or not installed; skipped dropping the Panel database.'
fi

if command -v redis-cli >/dev/null 2>&1 && redis-cli ping 2>/dev/null | grep -q '^PONG$'; then
    log 'Flushing local Redis data used by the Panel cache and sessions...'
    redis-cli FLUSHDB >/dev/null 2>&1 || true
fi

log "Deleting the Panel files in $INSTALL_DIR..."
if [[ -d "$INSTALL_DIR" ]]; then
    rm -rf -- "$INSTALL_DIR"
elif [[ -e "$INSTALL_DIR" ]]; then
    rm -f -- "$INSTALL_DIR"
fi

log 'Deleting the credentials file...'
rm -f -- "$CREDENTIAL_FILE"

if [[ "$PURGE_PACKAGES" -eq 1 ]]; then
    log 'Purging installed Panel system packages (--purge)...'
    export DEBIAN_FRONTEND=noninteractive
    export NEEDRESTART_MODE=a
    export APT_LISTCHANGES_FRONTEND=none
    apt-get update -y || true
    apt-get -y purge \
        nginx nginx-common nginx-core \
        redis-server mariadb-server mariadb-client \
        certbot python3-certbot-nginx \
        'php8.3-*' php8.3-cli php8.3-fpm \
        software-properties-common 2>/dev/null || true
    apt-get -y autoremove --purge || true
    rm -f /usr/local/bin/composer /tmp/composer-setup.php
    rm -rf /etc/letsencrypt /var/lib/letsencrypt || true
fi

cat <<EOF

========================================================================
 Pterodactyl Panel removal is complete
========================================================================
 Removed install directory: $INSTALL_DIR
 Removed database:          $DB_NAME (user $DB_USER)
 Removed NGINX site:        /etc/nginx/sites-available/pterodactyl.conf
 Removed service/cron:      pteroq.service, /etc/cron.d/pterodactyl
 Removed credentials file:  $CREDENTIAL_FILE
========================================================================

You can now install a fresh Panel with:
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash
EOF

exit 0
