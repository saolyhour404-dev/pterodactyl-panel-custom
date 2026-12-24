#!/usr/bin/env bash
# One-command installer for this customized Pterodactyl Panel on a fresh Ubuntu server.
# The release bundle contains this script followed by a compressed Panel source archive.
set -Eeuo pipefail

PAYLOAD_MARKER_REGEX='^__PANEL_SOURCE_ARCHIVE_v1__$'

INSTALL_DIR='/var/www/pterodactyl'
DOMAIN=''
PANEL_URL_INPUT=''
EMAIL=''
SKIP_SSL=0
NONINTERACTIVE=0
ADMIN_EMAIL=''
ADMIN_USERNAME='admin'
ADMIN_PASSWORD=''
DB_NAME='panel'
DB_USER='pterodactyl'
DB_PASSWORD=''
MAIL_HOST=''
MAIL_PORT=''
MAIL_ENCRYPTION='tls'
MAIL_USERNAME=''
MAIL_PASSWORD=''
MAIL_FROM_ADDRESS=''
MAIL_FROM_NAME='Pterodactyl Panel'
SSO_DELIVERY_KEY=''
STAGE_DIR=''
SOURCE_DIR=''

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mWarning:\033[0m %s\n' "$*" >&2; }
die() { trap - ERR; printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

cleanup() {
    local status=$?

    if [[ -n "${STAGE_DIR:-}" && -d "$STAGE_DIR" ]]; then
        rm -rf -- "$STAGE_DIR" || true
    fi

    return "$status"
}
trap cleanup EXIT
trap 'printf "\n\033[1;31mError:\033[0m command failed at line %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

# Some terminal/sudo setups run the piped installer in a background process group,
# which makes terminal reads and stty calls stop the script. Move our process group
# to the foreground of the controlling terminal before prompting.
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
  sudo bash pterodactyl-installer-ubuntu.sh

With no arguments, the installer automatically installs the Panel and all required
services, detects this server's public IPv4 address as the default Panel URL (HTTP),
prompts in the terminal for an optional custom Panel domain/URL (press Enter to keep
the detected default, or enter e.g. panel.example.com or https://cloud.example.com for
automatic HTTPS), then prompts for the root administrator email and password.

Installs this customized Pterodactyl Panel (including its compiled frontend) on a
fresh Ubuntu server with PHP 8.3, MariaDB, Redis, NGINX, a queue worker, and the
scheduler. It also creates a default location, a node deployment API key, and an SSO
server delivery API key, configures SMTP mail (enabling the Admin Mail Configuration
page), and prints a one-command node installer for new VPS servers. The installer does
not install Wings on the Panel server itself.

Options:
  --domain HOST            Optional public hostname for the Panel, e.g. panel.example.com.
                           Point its DNS A/AAAA record at this server before running.
                           Alternatively pass --panel-url. The terminal prompt is skipped
                           when either option is supplied.
  --panel-url URL, --url URL
                           Optional Panel URL or hostname, e.g. https://panel.example.com.
                           HTTPS is requested automatically for a hostname; use
                           http:// or --skip-ssl for HTTP. Must not contain a port,
                           path, or query; use --domain for a bare hostname.
  --email EMAIL            Optional contact email for Let's Encrypt. HTTPS with Certbot
                           is enabled automatically for a hostname.
  --skip-ssl               Do not request an HTTPS certificate. The Panel stays on HTTP.
  --admin-email EMAIL      Initial root administrator email. Prompted for in an
                           interactive terminal when omitted. Defaults to --email,
                           otherwise admin@<domain> for a domain name. Also becomes the
                           Let's Encrypt contact when --email is omitted.
  --admin-password PASSWORD
                           Initial root administrator password (minimum 8 characters).
                           Prompted for in an interactive terminal when omitted; leave
                           the prompt blank to generate a strong password.
  --non-interactive        Do not prompt for the Panel domain/URL, administrator email,
                           or password. Use the documented defaults and auto-generate a
                           password. With an auto-detected IP, --admin-email is required.
  --admin-username NAME    Initial root administrator username. Default: admin.
  --db-name NAME           Database name. Default: panel.
  --db-user USER           Database username. Default: pterodactyl.
  --db-password PASSWORD   Database password. Generated when omitted. Allowed characters
                           are letters, digits, and . _ @ % + = -.
  --mail-host HOST         SMTP host. Default: smtp.gmail.com when the admin email is a
                           @gmail.com/@googlemail.com address, otherwise smtp.example.com.
                           MAIL_MAILER=smtp is always set so Admin -> Settings -> Mail works.
  --mail-port PORT         SMTP port. Default: 587 for Gmail, otherwise 25.
  --mail-encryption VALUE  tls, ssl, or none. Default: tls.
  --mail-username USER     SMTP username. Defaults to the admin email for Gmail hosts.
  --mail-password PASSWORD SMTP password or Gmail App Password. Can also be set later in
                           Admin -> Settings -> Mail.
  --mail-from-address EMAIL From address for outgoing mail. Default: admin email.
  --mail-from-name NAME    From name. Default: Pterodactyl Panel.
  --install-dir PATH       Install directory. Default: /var/www/pterodactyl.
  -h, --help               Show this help and exit.

The script is for a new installation only and exits if the install directory already
contains files. Use a fresh server or move the previous installation aside first.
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
        --*=*)
            opt=${arg%%=*}
            value=${arg#*=}
            inline=1
            ;;
        --*)
            opt=$arg
            value=''
            inline=0
            ;;
        *)
            die "Unknown argument: $arg. Run with --help for usage."
            ;;
    esac

    case "$opt" in
        --domain|--panel-url|--url|--email|--admin-email|--admin-username|--admin-password|--db-name|--db-user|--db-password|--mail-host|--mail-port|--mail-encryption|--mail-username|--mail-password|--mail-from-address|--mail-from-name|--install-dir)
            if [[ "$inline" -eq 0 ]]; then
                [[ $# -gt 0 ]] || die "Option $opt requires a value."
                value=$1
                shift
            fi

            case "$opt" in
                --domain) DOMAIN=$value ;;
                --panel-url|--url) PANEL_URL_INPUT=$value ;;
                --email) EMAIL=$value ;;
                --admin-email) ADMIN_EMAIL=$value ;;
                --admin-username) ADMIN_USERNAME=$value ;;
                --admin-password) ADMIN_PASSWORD=$value ;;
                --db-name) DB_NAME=$value ;;
                --db-user) DB_USER=$value ;;
                --db-password) DB_PASSWORD=$value ;;
                --mail-host) MAIL_HOST=$value ;;
                --mail-port) MAIL_PORT=$value ;;
                --mail-encryption) MAIL_ENCRYPTION=${value,,}; [[ "$MAIL_ENCRYPTION" == 'none' ]] && MAIL_ENCRYPTION='' ;;
                --mail-username) MAIL_USERNAME=$value ;;
                --mail-password) MAIL_PASSWORD=$value ;;
                --mail-from-address) MAIL_FROM_ADDRESS=$value ;;
                --mail-from-name) MAIL_FROM_NAME=$value ;;
                --install-dir) INSTALL_DIR=$value ;;
            esac
            ;;
        --skip-ssl|--no-ssl)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            SKIP_SSL=1
            ;;
        --non-interactive)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            NONINTERACTIVE=1
            ;;
        --help|-h)
            usage
            exit 0
            ;;
        *)
            die "Unknown option: $opt. Run with --help for usage."
            ;;
    esac
done

# When no Panel URL or domain is provided, use this server's public IPv4 address over HTTP.
AUTO_DETECTED_PANEL_IP=0

is_public_ipv4() {
    local ip=$1

    [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
    [[ ! "$ip" =~ ^10\. ]] || return 1
    [[ ! "$ip" =~ ^127\. ]] || return 1
    [[ ! "$ip" =~ ^169\.254\. ]] || return 1
    [[ ! "$ip" =~ ^192\.168\. ]] || return 1
    [[ ! "$ip" =~ ^172\.(1[6-9]|2[0-9]|3[01])\. ]] || return 1
    [[ ! "$ip" =~ ^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\. ]] || return 1
    [[ ! "$ip" =~ ^0\. ]] || return 1

    return 0
}

detect_local_ipv4() {
    local candidate=''

    if command -v ip >/dev/null 2>&1; then
        candidate=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}' || true)

        if [[ "$candidate" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
            printf '%s\n' "$candidate"
            return 0
        fi
    fi

    if command -v hostname >/dev/null 2>&1; then
        candidate=$(hostname -I 2>/dev/null | awk '{for (i = 1; i <= NF; i++) if ($i ~ /^([0-9]{1,3}\.){3}[0-9]{1,3}$/) { print $i; exit }}' || true)

        if [[ "$candidate" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
            printf '%s\n' "$candidate"
            return 0
        fi
    fi

    return 1
}

detect_public_ipv4() {
    local local_ip='' candidate='' url

    # Most VPS servers have their public IPv4 directly on the network interface.
    local_ip=$(detect_local_ipv4 || true)

    if [[ -n "$local_ip" ]] && is_public_ipv4 "$local_ip"; then
        printf '%s\n' "$local_ip"
        return 0
    fi

    if command -v curl >/dev/null 2>&1; then
        for url in https://api.ipify.org https://icanhazip.com; do
            # Cap DNS + connection time as well as total time so this can never hang.
            if command -v timeout >/dev/null 2>&1; then
                candidate=$(timeout 6 curl -4 -fsS --connect-timeout 2 --max-time 4 "$url" 2>/dev/null | tr -d '[:space:]' || true)
            else
                candidate=$(curl -4 -fsS --connect-timeout 2 --max-time 4 "$url" 2>/dev/null | tr -d '[:space:]' || true)
            fi

            if [[ "$candidate" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
                printf '%s\n' "$candidate"
                return 0
            fi
        done
    fi

    if [[ -n "$local_ip" ]]; then
        printf '%s\n' "$local_ip"
        return 0
    fi

    return 1
}

TTY_INTERACTIVE=0

if [[ "$NONINTERACTIVE" -eq 0 ]] && { true < /dev/tty > /dev/tty; } 2>/dev/null; then
    TTY_INTERACTIVE=1
    ensure_foreground_tty
    # Reset terminal modes left raw by serial/web consoles and accept Enter (CR) too.
    stty sane < /dev/tty 2>/dev/null || true
    stty icrnl echo icanon < /dev/tty 2>/dev/null || true
fi

if [[ -z "$DOMAIN" && -z "$PANEL_URL_INPUT" ]]; then
    log 'Detecting this server public IPv4 address...'
    detected_ip=$(detect_public_ipv4 || true)

    if [[ "$TTY_INTERACTIVE" -eq 1 ]]; then
        default_panel_url=''

        if [[ -n "$detected_ip" ]]; then
            default_panel_url="http://$detected_ip"
        fi

        while true; do
            panel_address_answer=''

            if [[ -n "$default_panel_url" ]]; then
                printf '\nPanel domain or URL [%s] (or type panel.example.com / https://cloud.example.com): ' "$default_panel_url" > /dev/tty
            else
                printf '\nPanel domain or URL (e.g. panel.example.com or https://cloud.example.com): ' > /dev/tty
            fi

            IFS= read -r panel_address_answer < /dev/tty || panel_address_answer=''
            panel_address_answer=$(printf '%s' "$panel_address_answer" | tr -d '[:space:]')

            if [[ -z "$panel_address_answer" ]]; then
                if [[ -n "$detected_ip" ]]; then
                    DOMAIN=$detected_ip
                    SKIP_SSL=1
                    AUTO_DETECTED_PANEL_IP=1
                    log "Using default address: http://$detected_ip"
                    break
                fi

                printf 'Please enter a domain name or URL.\n' > /dev/tty
                continue
            fi

            if [[ ! "$panel_address_answer" =~ ^[A-Za-z][A-Za-z0-9+.-]*:// ]]; then
                if [[ "$panel_address_answer" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ || "$panel_address_answer" == 'localhost' ]]; then
                    panel_address_answer="http://$panel_address_answer"
                else
                    panel_address_answer="https://$panel_address_answer"
                fi
            fi

            PANEL_URL_INPUT=$panel_address_answer
            log "Using custom Panel URL: $PANEL_URL_INPUT"
            break
        done
    else
        if [[ -z "$detected_ip" ]]; then
            die "Could not detect this server's public IPv4 address automatically. Pass --panel-url https://panel.example.com or --panel-url http://<server-ip> and try again."
        fi

        DOMAIN=$detected_ip
        SKIP_SSL=1
        AUTO_DETECTED_PANEL_IP=1
        log "Using detected address: $detected_ip"
    fi
fi

# Validate options before touching the system.

if [[ -n "$PANEL_URL_INPUT" ]]; then
    panel_url=$PANEL_URL_INPUT
    panel_scheme=''

    if [[ "$panel_url" =~ ^([A-Za-z][A-Za-z0-9+.-]*)://(.*)$ ]]; then
        panel_scheme=${BASH_REMATCH[1],,}
        panel_url=${BASH_REMATCH[2]}
    fi

    if [[ -n "$panel_scheme" && "$panel_scheme" != 'http' && "$panel_scheme" != 'https' ]]; then
        die "Invalid --panel-url scheme '$panel_scheme'. Use https://panel.example.com or http://panel.example.com."
    fi

    panel_url=${panel_url%/}

    if [[ "$panel_url" == */* || "$panel_url" == *\?* || "$panel_url" == *'#'* || "$panel_url" == *:* || "$panel_url" == *@* ]]; then
        die "Invalid --panel-url '$PANEL_URL_INPUT'. Use a hostname such as https://panel.example.com without a port, path, or query."
    fi

    panel_host=${panel_url,,}

    if [[ -n "$DOMAIN" && "${DOMAIN,,}" != "$panel_host" ]]; then
        die "--domain and --panel-url point to different hosts."
    fi

    DOMAIN=$panel_host

    if [[ "$panel_scheme" == 'http' ]]; then
        SKIP_SSL=1
    fi
fi

DOMAIN=${DOMAIN,,}

if [[ ${#DOMAIN} -gt 253 || ! "$DOMAIN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ || "$DOMAIN" == *..* || "$DOMAIN" == *.-* || "$DOMAIN" == *-.* ]]; then
    die "Invalid domain '$DOMAIN'. Use a hostname such as panel.example.com (without http:// or a path) with --domain, or a full URL such as https://panel.example.com with --panel-url."
fi

email_regex='^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'

if [[ -n "$EMAIL" && ! "$EMAIL" =~ $email_regex ]]; then
    die "Invalid --email '$EMAIL'."
fi

if [[ -n "$MAIL_PORT" && ( ! "$MAIL_PORT" =~ ^[0-9]{1,5}$ || "$MAIL_PORT" -lt 1 || "$MAIL_PORT" -gt 65535 ) ]]; then
    die "--mail-port must be a port number between 1 and 65535."
fi

case "$MAIL_ENCRYPTION" in
    ''|tls|ssl)
        ;;
    *)
        die "--mail-encryption must be tls, ssl, or none."
        ;;
esac

if [[ -n "$MAIL_FROM_ADDRESS" && ! "$MAIL_FROM_ADDRESS" =~ $email_regex ]]; then
    die "Invalid --mail-from-address '$MAIL_FROM_ADDRESS'."
fi

if [[ "$MAIL_FROM_NAME" == *$'\n'* || "$MAIL_FROM_NAME" == *$'\r'* ]]; then
    die "--mail-from-name cannot contain newlines."
fi

if [[ ! "$INSTALL_DIR" =~ ^/[A-Za-z0-9._/-]+$ || "$INSTALL_DIR" == *'/../'* || "$INSTALL_DIR" == *'/..' ]]; then
    die "Invalid --install-dir '$INSTALL_DIR'. Use an absolute path containing letters, digits, dots, underscores, hyphens, and slashes."
fi

while [[ "$INSTALL_DIR" == */ && "$INSTALL_DIR" != '/' ]]; do
    INSTALL_DIR=${INSTALL_DIR%/}
done

[[ "$INSTALL_DIR" != '/' && -n "$INSTALL_DIR" ]] || die "The install directory cannot be the filesystem root."

if [[ ! "$DB_NAME" =~ ^[A-Za-z0-9_]{1,64}$ ]]; then
    die "--db-name may contain only letters, digits, and underscores (maximum 64 characters)."
fi

if [[ ! "$DB_USER" =~ ^[A-Za-z0-9_]{1,32}$ ]]; then
    die "--db-user may contain only letters, digits, and underscores (maximum 32 characters)."
fi

if [[ -n "$DB_PASSWORD" && ! "$DB_PASSWORD" =~ ^[A-Za-z0-9._@%+=-]+$ ]]; then
    die "--db-password may contain only letters, digits, and . _ @ % + = -"
fi

if [[ -n "$ADMIN_PASSWORD" && ${#ADMIN_PASSWORD} -lt 8 ]]; then
    die "--admin-password must be at least 8 characters."
fi

if [[ -n "$ADMIN_USERNAME" && ! "$ADMIN_USERNAME" =~ ^[A-Za-z0-9._-]{1,191}$ ]]; then
    die "--admin-username may contain only letters, digits, dots, underscores, and hyphens."
fi

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run this installer as root: sudo bash $0 --domain $DOMAIN"
fi

if [[ ! -r /etc/os-release ]]; then
    die "Cannot read /etc/os-release. This installer targets Ubuntu 22.04, 24.04, or 26.04."
fi

# shellcheck disable=SC1091
. /etc/os-release

[[ "${ID:-}" == 'ubuntu' ]] || die "This installer only supports Ubuntu (found ${PRETTY_NAME:-unknown distribution})."

case "${VERSION_ID:-}" in
    22.04|24.04|26.04)
        ;;
    *)
        die "Unsupported Ubuntu version '${VERSION_ID:-unknown}'. Supported versions: 22.04, 24.04, 26.04."
        ;;
esac

if [[ ! -d /run/systemd/system ]] || ! command -v systemctl >/dev/null 2>&1; then
    die "This installer expects a normal Ubuntu server with systemd running."
fi

if [[ -d "$INSTALL_DIR" ]] && [[ -n "$(ls -A "$INSTALL_DIR" 2>/dev/null)" ]]; then
    die "$INSTALL_DIR already exists and is not empty. This installer only supports a fresh installation."
elif [[ -e "$INSTALL_DIR" && ! -d "$INSTALL_DIR" ]]; then
    die "$INSTALL_DIR exists and is not a directory."
fi

ADMIN_EMAIL_DEFAULT=''

if [[ -n "$ADMIN_EMAIL" ]]; then
    ADMIN_EMAIL_DEFAULT=$ADMIN_EMAIL
elif [[ -n "$EMAIL" ]]; then
    ADMIN_EMAIL_DEFAULT=$EMAIL
elif [[ ! "$DOMAIN" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ && "$DOMAIN" != 'localhost' ]]; then
    ADMIN_EMAIL_DEFAULT="admin@$DOMAIN"
fi

# The GitHub one-liner pipes the bootstrap to bash, so ask on the controlling terminal
# instead of stdin. A non-interactive run (or no terminal) keeps the flag/default behavior.
if [[ "$TTY_INTERACTIVE" -eq 1 ]]; then
    if [[ -z "$ADMIN_EMAIL" || -z "$ADMIN_PASSWORD" ]]; then
        printf '\nAdministrator account setup (Admin-Email and Admin-Password; press Enter after typing):\n' > /dev/tty
    fi

    # Make sure Enter (CR) is accepted as a line ending on serial/web consoles too.
    stty sane < /dev/tty 2>/dev/null || true
    stty icrnl echo icanon < /dev/tty 2>/dev/null || true

    if [[ -z "$ADMIN_EMAIL" ]]; then
        while true; do
            admin_email_answer=''

            if [[ -n "$ADMIN_EMAIL_DEFAULT" ]]; then
                printf 'Admin-Email [%s]: ' "$ADMIN_EMAIL_DEFAULT" > /dev/tty
            else
                printf 'Admin-Email: ' > /dev/tty
            fi

            if ! IFS= read -r admin_email_answer < /dev/tty; then
                if [[ -n "$ADMIN_EMAIL_DEFAULT" ]]; then
                    admin_email_answer=$ADMIN_EMAIL_DEFAULT
                else
                    die "--admin-email is required when no terminal input is available."
                fi
            fi

            if [[ -z "$admin_email_answer" ]]; then
                admin_email_answer=$ADMIN_EMAIL_DEFAULT
            fi

            if [[ -n "$admin_email_answer" && "$admin_email_answer" =~ $email_regex ]]; then
                ADMIN_EMAIL=$admin_email_answer
                break
            fi

            if [[ -z "$admin_email_answer" ]]; then
                printf 'Admin-Email is required. Enter an email address such as admin@example.com.\n' > /dev/tty
            else
                printf 'Please enter a valid email address.\n' > /dev/tty
            fi
        done
    fi

    if [[ -z "$ADMIN_PASSWORD" ]]; then
        while true; do
            admin_password_answer=''
            confirm_password_answer=''

            printf 'Admin-Password (hidden; leave blank for a random password): ' > /dev/tty
            if ! IFS= read -r -s admin_password_answer < /dev/tty; then
                admin_password_answer=''
            fi
            printf '\n' > /dev/tty

            if [[ -z "$admin_password_answer" ]]; then
                break
            fi

            if [[ ${#admin_password_answer} -lt 8 ]]; then
                printf 'Password must be at least 8 characters. Try again.\n' > /dev/tty
                continue
            fi

            printf 'Confirm Admin-Password (hidden): ' > /dev/tty
            if ! IFS= read -r -s confirm_password_answer < /dev/tty; then
                confirm_password_answer=''
            fi
            printf '\n' > /dev/tty

            if [[ "$confirm_password_answer" != "$admin_password_answer" ]]; then
                printf 'Passwords do not match. Try again.\n' > /dev/tty
                continue
            fi

            ADMIN_PASSWORD=$admin_password_answer
            break
        done
    fi
fi

if [[ -z "$ADMIN_EMAIL" ]]; then
    if [[ -n "$ADMIN_EMAIL_DEFAULT" ]]; then
        ADMIN_EMAIL=$ADMIN_EMAIL_DEFAULT
    else
        die "--admin-email is required when running non-interactively for an IP address or localhost (no terminal prompt was available)."
    fi
fi

if [[ ! "$ADMIN_EMAIL" =~ $email_regex ]]; then
    die "Invalid --admin-email '$ADMIN_EMAIL'."
fi

CERT_EMAIL=${EMAIL:-$ADMIN_EMAIL}

# Find the Panel source: bundled payload first, an explicit directory for development, or this checkout.
SCRIPT_PATH=''
SCRIPT_DIR=''
PAYLOAD_LINE=''

if [[ -n "${BASH_SOURCE[0]:-}" && -f "${BASH_SOURCE[0]}" ]]; then
    SCRIPT_PATH=$(readlink -f -- "${BASH_SOURCE[0]}" 2>/dev/null || true)

    if [[ -n "$SCRIPT_PATH" ]]; then
        SCRIPT_DIR=$(cd -- "$(dirname -- "$SCRIPT_PATH")" >/dev/null 2>&1 && pwd || true)
        PAYLOAD_LINE=$(LC_ALL=C grep -a -n -m1 "$PAYLOAD_MARKER_REGEX" "$SCRIPT_PATH" | cut -d: -f1 || true)
    fi
fi

if [[ -n "${PANEL_SOURCE_DIR:-}" ]]; then
    SOURCE_DIR=$(cd -- "$PANEL_SOURCE_DIR" >/dev/null 2>&1 && pwd) || die "PANEL_SOURCE_DIR is not a readable directory."
elif [[ -n "$PAYLOAD_LINE" && "$PAYLOAD_LINE" =~ ^[0-9]+$ ]]; then
    STAGE_DIR=$(mktemp -d -t pterodactyl-installer.XXXXXXXX) || die "Could not create a temporary extraction directory."
    log 'Unpacking the bundled Panel source...'

    if ! tail -n +$((PAYLOAD_LINE + 1)) -- "$SCRIPT_PATH" | tar -xz -C "$STAGE_DIR"; then
        die "The bundled Panel archive could not be extracted. Re-download the installer."
    fi

    SOURCE_DIR=$STAGE_DIR
elif [[ -n "$SCRIPT_DIR" && -f "$SCRIPT_DIR/../artisan" && -f "$SCRIPT_DIR/../composer.json" ]]; then
    SOURCE_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
else
    die "No bundled Panel source was found. Use the self-contained pterodactyl-installer-ubuntu.sh from the dist directory."
fi

if [[ ! -f "$SOURCE_DIR/artisan" || ! -f "$SOURCE_DIR/composer.json" || ! -f "$SOURCE_DIR/composer.lock" || ! -f "$SOURCE_DIR/.env.example" || ! -f "$SOURCE_DIR/public/assets/manifest.json" ]]; then
    die "The Panel source is incomplete. Re-download the installer or provide a complete source directory via PANEL_SOURCE_DIR."
fi

if [[ -z "$ADMIN_PASSWORD" ]]; then
    ADMIN_PASSWORD=$(openssl rand -hex 16)
    log 'Generated a random Admin-Password (shown at the end of the installation).'
fi

if [[ -z "$DB_PASSWORD" ]]; then
    DB_PASSWORD=$(openssl rand -hex 24)
fi

if [[ -z "$MAIL_HOST" ]]; then
    case "${ADMIN_EMAIL,,}" in
        *@gmail.com|*@googlemail.com)
            MAIL_HOST='smtp.gmail.com'
            ;;
        *)
            MAIL_HOST='smtp.example.com'
            ;;
    esac
fi

if [[ -z "$MAIL_PORT" ]]; then
    if [[ "$MAIL_HOST" == 'smtp.gmail.com' ]]; then
        MAIL_PORT=587
    else
        MAIL_PORT=25
    fi
fi

if [[ -z "$MAIL_USERNAME" && "$MAIL_HOST" == 'smtp.gmail.com' && -n "$ADMIN_EMAIL" ]]; then
    MAIL_USERNAME=$ADMIN_EMAIL
fi

if [[ -z "$MAIL_FROM_ADDRESS" ]]; then
    MAIL_FROM_ADDRESS=$ADMIN_EMAIL
fi

WANT_SSL=0

if [[ "$SKIP_SSL" -eq 0 ]]; then
    if [[ "$DOMAIN" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ || "$DOMAIN" == 'localhost' ]]; then
        warn "Let's Encrypt needs a public hostname, so HTTPS is skipped for '$DOMAIN'. The Panel will use HTTP."
    else
        WANT_SSL=1
    fi
fi

HTTPS_LABEL='disabled (HTTP)'

if [[ "$WANT_SSL" -eq 1 ]]; then
    HTTPS_LABEL="automatic Let's Encrypt certificate"
fi

if [[ "$AUTO_DETECTED_PANEL_IP" -eq 1 ]]; then
    log "Using auto-detected public IPv4 address http://$DOMAIN (HTTP only)."
fi

log "Installing the customized Pterodactyl Panel on Ubuntu ${VERSION_ID}."
log "Install directory: $INSTALL_DIR"
log "Panel domain: $DOMAIN"
log "HTTPS: $HTTPS_LABEL"

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
export APT_LISTCHANGES_FRONTEND=none
export COMPOSER_ALLOW_SUPERUSER=1

log 'Updating the package index and configuring the PHP repository...'

if [[ "$VERSION_ID" == '22.04' ]]; then
    apt-get update -y
    apt-get -y install software-properties-common
    LC_ALL=C.UTF-8 add-apt-repository -y ppa:ondrej/php
elif [[ "$VERSION_ID" == '26.04' ]]; then
    apt-get update -y
    apt-get -y install ca-certificates curl gnupg2 lsb-release
    sury_codename=$(. /etc/os-release; printf '%s' "${VERSION_CODENAME:-}")

    [[ -n "$sury_codename" ]] || die "Could not determine the Ubuntu codename needed for the PHP repository."

    echo "deb https://packages.sury.org/php/ $sury_codename main" > /etc/apt/sources.list.d/sury-php.list
    curl -fsSL https://packages.sury.org/php/apt.gpg | gpg --dearmor -o /etc/apt/trusted.gpg.d/sury-keyring.gpg
fi

apt-get update -y
apt-get -y \
    -o Dpkg::Options::='--force-confdef' \
    -o Dpkg::Options::='--force-confold' \
    install \
    ca-certificates curl tar unzip gnupg2 lsb-release openssl cron nginx redis-server mariadb-server certbot python3-certbot-nginx \
    php8.3-cli php8.3-fpm php8.3-common php8.3-gd php8.3-mysql php8.3-mbstring php8.3-bcmath php8.3-xml php8.3-curl php8.3-zip php8.3-intl

PHP_BIN=$(command -v php8.3 || true)

[[ -n "$PHP_BIN" && -x "$PHP_BIN" ]] || die "PHP 8.3 was not installed correctly. Check the output above for package errors."

PHP_FPM_SOCKET='/run/php/php8.3-fpm.sock'
PHP_FPM_SERVICE='php8.3-fpm.service'

log 'Installing Composer...'
curl -fsSL https://getcomposer.org/installer -o /tmp/composer-setup.php
"$PHP_BIN" /tmp/composer-setup.php --quiet --install-dir=/usr/local/bin --filename=composer
rm -f /tmp/composer-setup.php

[[ -x /usr/local/bin/composer ]] || die "Composer could not be installed."

log 'Enabling and starting MariaDB, Redis, and PHP-FPM...'
systemctl enable --now mariadb.service redis-server.service "$PHP_FPM_SERVICE" >/dev/null

for _ in $(seq 1 30); do
    if mariadb -uroot -e 'SELECT 1' >/dev/null 2>&1; then
        break
    fi

    sleep 1
done

mariadb -uroot -e 'SELECT 1' >/dev/null 2>&1 || die "MariaDB did not start. Check: systemctl status mariadb"
redis-cli ping 2>/dev/null | grep -q '^PONG$' || die "Redis did not start. Check: systemctl status redis-server"

log 'Creating the Panel database and database user...'

mariadb -uroot <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASSWORD}';
ALTER USER '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASSWORD}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'127.0.0.1' WITH GRANT OPTION;
FLUSH PRIVILEGES;
SQL

log 'Copying the customized Panel files...'
install -d -m 0755 "$INSTALL_DIR"
cp -a "$SOURCE_DIR"/. "$INSTALL_DIR"/
chmod 755 "$INSTALL_DIR"
chmod -R a+rX "$INSTALL_DIR"
rm -f "$INSTALL_DIR"/bootstrap/cache/*.php

install -d -m 0755 \
    "$INSTALL_DIR/extensions" \
    "$INSTALL_DIR/public/assets/extensions" \
    "$INSTALL_DIR/storage/app/private" \
    "$INSTALL_DIR/storage/app/public" \
    "$INSTALL_DIR/storage/framework/cache/data" \
    "$INSTALL_DIR/storage/framework/sessions" \
    "$INSTALL_DIR/storage/framework/views" \
    "$INSTALL_DIR/storage/logs"

cp "$INSTALL_DIR/.env.example" "$INSTALL_DIR/.env"

set_env() {
    local key=$1 value=$2 file=$3 escaped

    escaped=${value//\\/\\\\}
    escaped=${escaped//&/\\&}
    escaped=${escaped//|/\\|}

    if grep -q "^${key}=" "$file"; then
        sed -i "s|^${key}=.*|${key}=${escaped}|" "$file"
    else
        printf '%s=%s\n' "$key" "$value" >> "$file"
    fi
}

set_env_quoted() {
    local key=$1 value=$2 file=$3 escaped dotenv_value

    dotenv_value=${value//\\/\\\\}
    dotenv_value=${dotenv_value//\"/\\\"}
    escaped=${dotenv_value//&/\\&}
    escaped=${escaped//|/\\|}

    if grep -q "^${key}=" "$file"; then
        sed -i "s|^${key}=.*|${key}=\"${escaped}\"|" "$file"
    else
        printf '%s="%s"\n' "$key" "$dotenv_value" >> "$file"
    fi
}

set_env APP_ENV production "$INSTALL_DIR/.env"
set_env APP_DEBUG false "$INSTALL_DIR/.env"
set_env APP_URL "http://$DOMAIN" "$INSTALL_DIR/.env"
set_env APP_ENVIRONMENT_ONLY true "$INSTALL_DIR/.env"
set_env DB_CONNECTION mysql "$INSTALL_DIR/.env"
set_env DB_HOST 127.0.0.1 "$INSTALL_DIR/.env"
set_env DB_PORT 3306 "$INSTALL_DIR/.env"
set_env DB_DATABASE "$DB_NAME" "$INSTALL_DIR/.env"
set_env DB_USERNAME "$DB_USER" "$INSTALL_DIR/.env"
set_env DB_PASSWORD "$DB_PASSWORD" "$INSTALL_DIR/.env"
set_env CACHE_STORE redis "$INSTALL_DIR/.env"
set_env CACHE_DRIVER redis "$INSTALL_DIR/.env"
set_env SESSION_DRIVER redis "$INSTALL_DIR/.env"
set_env QUEUE_CONNECTION redis "$INSTALL_DIR/.env"
set_env REDIS_HOST 127.0.0.1 "$INSTALL_DIR/.env"
set_env REDIS_PORT 6379 "$INSTALL_DIR/.env"
set_env REDIS_PASSWORD null "$INSTALL_DIR/.env"
set_env HASHIDS_SALT "$(openssl rand -hex 32)" "$INSTALL_DIR/.env"
set_env MAIL_MAILER smtp "$INSTALL_DIR/.env"
set_env MAIL_HOST "$MAIL_HOST" "$INSTALL_DIR/.env"
set_env MAIL_PORT "$MAIL_PORT" "$INSTALL_DIR/.env"
set_env MAIL_ENCRYPTION "$MAIL_ENCRYPTION" "$INSTALL_DIR/.env"
set_env MAIL_USERNAME "$MAIL_USERNAME" "$INSTALL_DIR/.env"
set_env_quoted MAIL_PASSWORD "$MAIL_PASSWORD" "$INSTALL_DIR/.env"
set_env MAIL_FROM_ADDRESS "$MAIL_FROM_ADDRESS" "$INSTALL_DIR/.env"
set_env_quoted MAIL_FROM_NAME "$MAIL_FROM_NAME" "$INSTALL_DIR/.env"
set_env PTERODACTYL_TELEMETRY_ENABLED true "$INSTALL_DIR/.env"

cd "$INSTALL_DIR"

log 'Installing PHP dependencies with Composer...'
"$PHP_BIN" /usr/local/bin/composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist --no-progress

log 'Generating the application key...'
"$PHP_BIN" artisan key:generate --force --no-interaction
set_env APP_ENVIRONMENT_ONLY false "$INSTALL_DIR/.env"

log 'Running the database migrations and seeding default data. This may take a moment...'
"$PHP_BIN" artisan migrate --seed --force --no-interaction

log 'Creating the first root administrator...'
"$PHP_BIN" artisan p:user:make \
    --email="$ADMIN_EMAIL" \
    --username="$ADMIN_USERNAME" \
    --name-first='Admin' \
    --name-last='User' \
    --password="$ADMIN_PASSWORD" \
    --admin=1 \
    --no-interaction

log 'Creating the default location...'
if ! "$PHP_BIN" artisan p:location:make --short=default --long='Default Location' --no-interaction >/dev/null; then
    warn 'The default location could not be created automatically; the node installer will try to create one through the API.'
fi

log 'Creating the node deployment API key...'
DEPLOY_KEY=$("$PHP_BIN" artisan p:node:deploy-key --memo='Automated node deployment key' --no-interaction 2>/dev/null | tr -d '\r' | tail -n 1 || true)

if [[ "$DEPLOY_KEY" != ptla_* ]]; then
    DEPLOY_KEY=''
    warn 'The node deployment API key could not be created automatically. Create an Application API key with nodes, allocations, and locations read/write permissions in the admin area.'
fi

log 'Creating the SSO delivery API key...'
SSO_DELIVERY_KEY=$("$PHP_BIN" artisan p:sso:key --memo='Automated SSO server delivery key' --no-interaction 2>/dev/null | tr -d '\r' | tail -n 1 || true)

if [[ "$SSO_DELIVERY_KEY" != ptla_* ]]; then
    SSO_DELIVERY_KEY=''
    warn 'The SSO delivery API key could not be created automatically. Run php artisan p:sso:key on the Panel server or create an Application API key in the admin area.'
fi

log 'Configuring NGINX...'
NGINX_SITE='/etc/nginx/sites-available/pterodactyl.conf'
NGINX_HTTP_BACKUP='/root/.pterodactyl-nginx-http.conf'

rm -f /etc/nginx/sites-enabled/default

cat > "$NGINX_SITE" <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name __DOMAIN__;

    root __PANEL_DIR__/public;
    index index.html index.htm index.php;
    charset utf-8;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ^~ /assets/ {
        location ~ /\. {
            deny all;
        }

        try_files $uri =404;
    }

    location = /favicon.ico { access_log off; log_not_found off; }
    location = /robots.txt  { access_log off; log_not_found off; }

    access_log off;
    error_log /var/log/nginx/pterodactyl.app-error.log error;

    client_max_body_size 100m;
    client_body_timeout 120s;

    sendfile off;

    location ~ \.php$ {
        fastcgi_split_path_info ^(.+\.php)(/.+)$;
        fastcgi_pass unix:__PHP_SOCKET__;
        fastcgi_index index.php;
        include fastcgi_params;
        fastcgi_param PHP_VALUE "upload_max_filesize = 100M \n post_max_size=100M";
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_param HTTP_PROXY "";
        fastcgi_intercept_errors off;
        fastcgi_buffer_size 16k;
        fastcgi_buffers 4 16k;
        fastcgi_connect_timeout 300;
        fastcgi_send_timeout 300;
        fastcgi_read_timeout 300;
    }

    location ~ /\.ht {
        deny all;
    }
}
NGINX

sed -i "s|__DOMAIN__|$DOMAIN|g; s|__PANEL_DIR__|$INSTALL_DIR|g; s|__PHP_SOCKET__|$PHP_FPM_SOCKET|g" "$NGINX_SITE"
ln -sfn "$NGINX_SITE" /etc/nginx/sites-enabled/pterodactyl.conf
nginx -t
systemctl enable --now nginx.service >/dev/null
systemctl reload nginx.service

FINAL_URL="http://$DOMAIN"

if [[ "$WANT_SSL" -eq 1 ]]; then
    log "Requesting a Let's Encrypt certificate for $DOMAIN..."
    cp "$NGINX_SITE" "$NGINX_HTTP_BACKUP"

    if certbot --nginx --non-interactive --agree-tos --no-eff-email --redirect --email "$CERT_EMAIL" --domains "$DOMAIN"; then
        FINAL_URL="https://$DOMAIN"
    else
        warn "A certificate for $DOMAIN could not be obtained. The Panel stays available over HTTP at http://$DOMAIN."
        cp "$NGINX_HTTP_BACKUP" "$NGINX_SITE"
        nginx -t >/dev/null 2>&1 && systemctl reload nginx.service || true
    fi

    rm -f "$NGINX_HTTP_BACKUP"
fi

if [[ "$FINAL_URL" == https://* ]]; then
    HTTPS_LABEL="enabled with Let's Encrypt"
    CERT_SUMMARY=$CERT_EMAIL
else
    HTTPS_LABEL='disabled (HTTP)'
    CERT_SUMMARY='not used'
fi

set_env APP_URL "$FINAL_URL" "$INSTALL_DIR/.env"

# The Panel directory must belong to the web server user; do this after the last .env edit.
log 'Setting file ownership and permissions...'
chown -R www-data:www-data "$INSTALL_DIR"
find "$INSTALL_DIR/storage" "$INSTALL_DIR/bootstrap/cache" -type d -exec chmod 775 {} +
find "$INSTALL_DIR/storage" "$INSTALL_DIR/bootstrap/cache" -type f -exec chmod 664 {} +
chmod 640 "$INSTALL_DIR/.env"

log 'Creating the queue worker and scheduler...'
cat > /etc/systemd/system/pteroq.service <<EOF
[Unit]
Description=Pterodactyl Queue Worker
After=redis-server.service mariadb.service

[Service]
User=www-data
Group=www-data
Restart=always
ExecStart=$PHP_BIN $INSTALL_DIR/artisan queue:work --queue=high,standard,low --sleep=3 --tries=3
StartLimitInterval=180
StartLimitBurst=30
RestartSec=5s

[Install]
WantedBy=multi-user.target
EOF

chmod 644 /etc/systemd/system/pteroq.service

cat > /etc/cron.d/pterodactyl <<EOF
SHELL=/bin/sh
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
* * * * * www-data $PHP_BIN $INSTALL_DIR/artisan schedule:run >> /dev/null 2>&1
EOF

chmod 644 /etc/cron.d/pterodactyl

systemctl daemon-reload
systemctl enable --now pteroq.service cron.service >/dev/null

CREDENTIAL_FILE='/root/pterodactyl-install-credentials.txt'
umask 077
cat > "$CREDENTIAL_FILE" <<EOF
Pterodactyl Panel URL: $FINAL_URL
HTTPS: $HTTPS_LABEL
Let's Encrypt certificate email: $CERT_SUMMARY
Root administrator email: $ADMIN_EMAIL
Root administrator username: $ADMIN_USERNAME
Root administrator password: $ADMIN_PASSWORD
Install directory: $INSTALL_DIR
Database host: 127.0.0.1:3306
Database name: $DB_NAME
Database user: $DB_USER
Database password: $DB_PASSWORD
Redis: 127.0.0.1:6379
Mail driver: smtp
Mail SMTP host: $MAIL_HOST
Mail SMTP port: $MAIL_PORT
Mail SMTP encryption: $MAIL_ENCRYPTION
Mail SMTP username: $MAIL_USERNAME
Mail SMTP password: $MAIL_PASSWORD
Mail from address: $MAIL_FROM_ADDRESS
Mail from name: $MAIL_FROM_NAME
Node deployment API key: ${DEPLOY_KEY:-not created}
SSO delivery API key: ${SSO_DELIVERY_KEY:-not created}
SSO deliver endpoint: $FINAL_URL/api/application/sso/deliver
SSO resources endpoint: $FINAL_URL/api/application/sso/resources
SSO login endpoint: $FINAL_URL/api/application/sso/login
EOF
chmod 600 "$CREDENTIAL_FILE"
umask 022

if [[ -n "$DEPLOY_KEY" ]]; then
    DEPLOY_KEY_ENCODED="ptdeploy_$(printf '%s\n%s' "${FINAL_URL%/}" "$DEPLOY_KEY" | base64 | tr -d '\r\n' | tr '+/' '-_' | tr -d '=')"
    NODE_DEPLOY_COMMAND="curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- --api-key $DEPLOY_KEY_ENCODED"
    NODE_DEPLOY_DOMAIN_COMMAND="$NODE_DEPLOY_COMMAND --domain node.example.com"
else
    NODE_DEPLOY_COMMAND='Open Admin -> Nodes -> Deploy new node in the Panel to generate a node deploy key command, or create an Application API key in Admin -> Application API (nodes, allocations, locations read/write) and run install-node.sh with --panel-url and --api-key.'
    NODE_DEPLOY_DOMAIN_COMMAND=$NODE_DEPLOY_COMMAND
fi

HTTP_STATUS=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -H "Host: $DOMAIN" http://127.0.0.1/ || true)

if [[ ! "$HTTP_STATUS" =~ ^(2|3)[0-9][0-9]$ ]]; then
    warn "The local web check returned HTTP '${HTTP_STATUS:-no response}'. Check: tail -n 50 /var/log/nginx/pterodactyl.app-error.log"
fi

cat <<EOF

========================================================================
 Pterodactyl Panel installation is complete
========================================================================
 Panel URL:             $FINAL_URL
 HTTPS:                 $HTTPS_LABEL
 Certificate email:     $CERT_SUMMARY
 Admin email:           $ADMIN_EMAIL
 Admin username:        $ADMIN_USERNAME
 Admin password:        $ADMIN_PASSWORD

 Database host:         127.0.0.1:3306
 Database name:         $DB_NAME
 Database user:         $DB_USER
 Database password:     $DB_PASSWORD
 Redis:                 127.0.0.1:6379
 Mail driver:           smtp ($MAIL_HOST:$MAIL_PORT, from $MAIL_FROM_ADDRESS)
 Node deploy API key:   ${DEPLOY_KEY:-not created}
 SSO delivery API key:  ${SSO_DELIVERY_KEY:-not created}
 SSO deliver endpoint:  $FINAL_URL/api/application/sso/deliver
 SSO resources endpoint:$FINAL_URL/api/application/sso/resources
 SSO login endpoint:    $FINAL_URL/api/application/sso/login

 Install directory:     $INSTALL_DIR
 PHP version:           8.3
 Queue worker:          pteroq.service
 Scheduler:             /etc/cron.d/pterodactyl
 Web app eggs:          MySQL, Redis, Python, Node.js, Laravel, PHP, Static, Go, Java, Full-Stack
 Credentials file:      $CREDENTIAL_FILE (root-only, chmod 600)
========================================================================

Create a node on a new Ubuntu/Debian VPS with one command (creates the node in
the Panel, installs Docker + Wings, configures it, adds allocations, and starts it):
  $NODE_DEPLOY_COMMAND

When run in a terminal, that command prompts for the node domain or IP; press Enter to
use the detected public IPv4 default (HTTP), or type a node domain such as
node.example.com for automatic Let's Encrypt HTTPS. You can also pass the domain in the
same one command:
  $NODE_DEPLOY_DOMAIN_COMMAND

Node command defaults: first/default location, detected RAM/disk limits, ports 25565-25600.

Next steps:
  1. Open $FINAL_URL and sign in with the administrator account above.
  2. Change the administrator password and delete $CREDENTIAL_FILE after saving it.
  3. Back up the APP_KEY in $INSTALL_DIR/.env; losing it makes encrypted data unrecoverable.
  4. SMTP mail is enabled in Admin -> Settings -> Mail. For Gmail, enter your 16-character App Password (docs/MAIL-CONFIGURATION.md).
  5. If a firewall is enabled, allow web traffic: sudo ufw allow 'Nginx Full'.
  6. Run the node command above on each new game-server VPS; see docs/INSTALL-NODE.md.
  7. Deploy web apps, APIs, static sites, databases, Python, Node.js, Laravel, PHP, Go, Java, or a full-stack app from Admin -> Eggs; see docs/WEB-APP-DEPLOYMENT.md.
  8. Connect your selling website to the SSO delivery API using docs/SSO-DELIVERY.md (egg aliases: mysql, redis, python, laravel, fullstack).
EOF

exit 0
