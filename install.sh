#!/usr/bin/env bash
# Small GitHub-hosted bootstrap for the one-command Ubuntu installer.
# Run: curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --domain panel.example.com --email you@example.com
set -Eeuo pipefail

PANEL_REPO="${PTERODACTYL_PANEL_REPO:-saolyhour404-dev/pterodactyl-panel-custom}"
PANEL_RELEASE="${PTERODACTYL_PANEL_RELEASE:-latest}"
INSTALLER_NAME='pterodactyl-installer-ubuntu.sh'
RELEASE_BASE="https://github.com/${PANEL_REPO}/releases/${PANEL_RELEASE}/download"

die() {
    printf '\033[1;31mError:\033[0m %s\n' "$*" >&2
    exit 1
}

if [[ "${1:-}" == '-h' || "${1:-}" == '--help' ]]; then
    cat <<'EOF'
Install this customized Pterodactyl Panel on a fresh Ubuntu server.

Run as root:
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- --panel-url https://panel.example.com --email you@example.com

The bootstrap downloads the latest GitHub release installer and its SHA-256 checksum,
verifies the checksum, and then runs the installer. HTTPS is requested automatically for
a hostname; pass --skip-ssl for HTTP only. If --admin-email or --admin-password are
omitted, the installer asks for them in your terminal; leave the password prompt blank
to auto-generate one. Pass --non-interactive to skip prompts. Pass --check to download
and verify the release asset without running the installer.
EOF
    exit 0
fi

CHECK_ONLY=0

if [[ "${1:-}" == '--check' ]]; then
    CHECK_ONLY=1
    shift
fi

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die 'Run this bootstrap with sudo so it can start the Ubuntu installer: curl ... | sudo bash -s -- --domain panel.example.com --email you@example.com'
fi

command -v curl >/dev/null 2>&1 || die 'curl is required. Install it first: sudo apt-get update && sudo apt-get install -y curl'
command -v sha256sum >/dev/null 2>&1 || die 'sha256sum is required (from coreutils).'

WORK_DIR=$(mktemp -d -t pterodactyl-github-install.XXXXXXXX) || die 'Could not create a temporary directory.'

cleanup() {
    local status=$?

    if [[ -n "${WORK_DIR:-}" && -d "$WORK_DIR" ]]; then
        rm -rf -- "$WORK_DIR" || true
    fi

    return "$status"
}
trap cleanup EXIT

printf '==> Downloading the latest Pterodactyl Panel installer from GitHub (%s)...\n' "$PANEL_REPO"

curl -fsSL --retry 3 --connect-timeout 20 \
    "${RELEASE_BASE}/${INSTALLER_NAME}" \
    -o "${WORK_DIR}/${INSTALLER_NAME}" || {
    die "Could not download the installer from ${RELEASE_BASE}/${INSTALLER_NAME}. Check that the repository has a published installer release."
}

curl -fsSL --retry 3 --connect-timeout 20 \
    "${RELEASE_BASE}/${INSTALLER_NAME}.sha256" \
    -o "${WORK_DIR}/${INSTALLER_NAME}.sha256" || {
    die "Could not download the installer checksum from ${RELEASE_BASE}/${INSTALLER_NAME}.sha256."
}

if ! (cd "$WORK_DIR" && sha256sum -c "${INSTALLER_NAME}.sha256"); then
    die 'The downloaded installer did not match its SHA-256 checksum. Nothing was executed.'
fi

if [[ "$CHECK_ONLY" -eq 1 ]]; then
    printf '==> Download and SHA-256 verification successful. No installer changes were made.\n'
    exit 0
fi

printf '==> Checksum verified. Starting the Ubuntu installer...\n'
bash "${WORK_DIR}/${INSTALLER_NAME}" "$@"
