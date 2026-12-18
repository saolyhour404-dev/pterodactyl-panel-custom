#!/usr/bin/env bash
# One-command Panel reinstall: removes the existing Panel cleanly, then runs the
# one-command installer. Extra installer options (for example --panel-url/--domain,
# --non-interactive, --admin-email, --admin-password, mail flags) are passed through.
set -Eeuo pipefail

REPO_RAW_BASE='https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main'
INSTALL_DIR='/var/www/pterodactyl'
ASSUME_YES=0
INSTALL_ARGS=()
TMP_DIR=''

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { trap - ERR; printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

cleanup() {
    local status=$?
    if [[ -n "${TMP_DIR:-}" && -d "$TMP_DIR" ]]; then
        rm -rf -- "$TMP_DIR" || true
    fi
    return "$status"
}
trap cleanup EXIT
trap 'printf "\n\033[1;31mError:\033[0m command failed at line %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

usage() {
    cat <<'EOF'
Usage:
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/reinstall-panel.sh | sudo bash -s -- --yes

Removes the existing customized Pterodactyl Panel (files, database, NGINX site, queue
worker, scheduler, credentials) and then runs the standard one-command Panel installer.
Any additional arguments are passed to the installer, for example:

  .../reinstall-panel.sh | sudo bash -s -- --yes --panel-url https://panel.example.com

Options:
  --yes, -y              Skip the removal confirmation prompt (required when piped).
  --install-dir PATH     Panel install directory. Default: /var/www/pterodactyl.
  --panel-url URL, --domain HOST, --non-interactive, --admin-email, --admin-password,
  --admin-username, --db-name, --db-user, --db-password, --mail-* and other installer
                         options are forwarded to install.sh.
  -h, --help             Show this help and exit.

Note: if --yes is not passed, remove-panel.sh asks you to type DELETE in the terminal.
WARNING: reinstall deletes the existing Panel database and files permanently.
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
        --install-dir=*)
            INSTALL_DIR=${arg#*=}
            INSTALL_ARGS+=("$arg")
            ;;
        --install-dir)
            [[ $# -gt 0 ]] || die "Option --install-dir requires a value."
            INSTALL_DIR=$1
            INSTALL_ARGS+=("$arg" "$1")
            shift
            ;;
        *)
            INSTALL_ARGS+=("$arg")
            ;;
    esac
done

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run this script as root: sudo bash $0 --yes"
fi

if [[ ! "$INSTALL_DIR" =~ ^/[A-Za-z0-9._/-]+$ || "$INSTALL_DIR" == *'/../'* || "$INSTALL_DIR" == *'/..' ]]; then
    die "Invalid --install-dir '$INSTALL_DIR'."
fi

while [[ "$INSTALL_DIR" == */ && "$INSTALL_DIR" != '/' ]]; do
    INSTALL_DIR=${INSTALL_DIR%/}
done

[[ "$INSTALL_DIR" != '/' && -n "$INSTALL_DIR" ]] || die "The install directory cannot be the filesystem root."

command -v curl >/dev/null 2>&1 || die 'curl is required. Install it first: sudo apt-get update && sudo apt-get install -y curl'

TMP_DIR=$(mktemp -d -t pterodactyl-reinstall.XXXXXXXX) || die "Could not create a temporary directory."

log 'Downloading the removal script and Panel installer...'
curl -fsSL --retry 3 --connect-timeout 20 "$REPO_RAW_BASE/remove-panel.sh" -o "$TMP_DIR/remove-panel.sh" \
    || die "Could not download remove-panel.sh from $REPO_RAW_BASE."
curl -fsSL --retry 3 --connect-timeout 20 "$REPO_RAW_BASE/install.sh" -o "$TMP_DIR/install.sh" \
    || die "Could not download install.sh from $REPO_RAW_BASE."

remove_args=(--install-dir "$INSTALL_DIR")
if [[ "$ASSUME_YES" -eq 1 ]]; then
    remove_args+=(--yes)
fi

log 'Removing the existing Panel installation...'
bash "$TMP_DIR/remove-panel.sh" "${remove_args[@]}"

log 'Starting the fresh Panel installation...'
bash "$TMP_DIR/install.sh" "${INSTALL_ARGS[@]}"

exit 0
