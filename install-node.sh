#!/usr/bin/env bash
# One-command Pterodactyl Wings node installer for a fresh Ubuntu or Debian VPS.
# It registers a new node in the Panel through the Application API, installs Docker and
# Wings, writes the node configuration, creates allocations, and starts the Wings service.
set -Eeuo pipefail

PANEL_URL="${PANEL_URL:-}"
API_KEY="${PANEL_API_KEY:-}"
NODE_NAME="${NODE_NAME:-}"
NODE_DESCRIPTION='Deployed with the one-command Pterodactyl node installer'
NODE_FQDN="${NODE_FQDN:-}"
NODE_SCHEME=''
NODE_LOCATION_ID="${NODE_LOCATION_ID:-}"
LOCATION_SHORT='default'
LOCATION_LONG='Default Location'
NODE_MEMORY="${NODE_MEMORY:-}"
NODE_DISK="${NODE_DISK:-}"
MEMORY_OVERALLOCATE=0
DISK_OVERALLOCATE=0
UPLOAD_SIZE=100
DAEMON_PORT=8080
SFTP_PORT=2022
DAEMON_BASE='/var/lib/pterodactyl/volumes'
ALLOCATION_IP="${ALLOCATION_IP:-}"
ALLOCATION_PORTS="${ALLOCATION_PORTS:-25565-25600}"
ALLOCATION_ALIAS=''
CERT_EMAIL="${CERT_EMAIL:-}"
CLOUDFLARE_TOKEN="${CLOUDFLARE_DNS_API_TOKEN:-}"
SKIP_SSL=0
FORCE_SSL=0
BEHIND_PROXY=0
SKIP_ALLOCATIONS=0
ALLOW_INSECURE=0
NONINTERACTIVE=0
TTY_INTERACTIVE=0
ALLOCATION_SKIP_LABEL=''
NODE_ID_OVERRIDE="${NODE_ID:-}"
EXPLICIT_NAME=0
EXPLICIT_DESCRIPTION=0
EXPLICIT_FQDN=0
EXPLICIT_SCHEME=0
EXPLICIT_LOCATION=0
EXPLICIT_MEMORY=0
EXPLICIT_DISK=0
EXPLICIT_OVERALLOCATE_MEMORY=0
EXPLICIT_OVERALLOCATE_DISK=0
EXPLICIT_UPLOAD_SIZE=0
EXPLICIT_DAEMON_PORT=0
EXPLICIT_SFTP_PORT=0
EXPLICIT_DAEMON_BASE=0
EXPLICIT_BEHIND_PROXY=0
PROMPTED_FQDN=0
EFFECTIVE_FQDN=''
EFFECTIVE_SCHEME=''
EFFECTIVE_PORT=''
TMP_DIR=''
DETECTED_IP=''

log() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mWarning:\033[0m %s\n' "$*" >&2; }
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

port_is_listening() {
    local port=$1 hex

    hex=$(printf ':%04X' "$port")
    awk -v suffix="$hex" 'NR > 1 && toupper($4) == "0A" && toupper($2) ~ (suffix "$") { found = 1 } END { exit !found }' \
        /proc/net/tcp /proc/net/tcp6 2>/dev/null
}

usage() {
    cat <<'EOF'
Usage:
  curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- --panel-url https://panel.example.com --api-key ptla_xxx --domain node.example.com

Installs Pterodactyl Wings on a fresh Ubuntu 22.04/24.04/26.04 or Debian 12/13 VPS
and registers it as a new node in the Panel in one command. It installs Docker and
Wings, creates/selects a location, creates the node through the Panel Application API,
writes /etc/pterodactyl/config.yml, adds allocations, and enables the wings service.
When --domain is a hostname, DNS should point it at this VPS and port 80 must be open so
Wings gets an automatic Let's Encrypt HTTPS certificate. Without --domain/--fqdn, an
interactive terminal asks for the node domain or IP (press Enter to use the detected
public IPv4 default over HTTP); --non-interactive skips the prompt and uses the default.
For a node already created in the Panel UI, use the complete install-node command shown
by Admin -> Nodes -> Configuration -> Generate Token for that node (or pass --node-id).

Required:
  --panel-url URL          Panel URL, e.g. https://panel.example.com or http://203.0.113.10.
  --api-key TOKEN          Panel Application API key with nodes, allocations, and locations
                           read/write permissions. The Panel installer prints a ready key
                           and node command in its final summary (also in
                           /root/pterodactyl-install-credentials.txt). May also be set with
                           the PANEL_API_KEY environment variable.

Node defaults and optional settings:
  --name NAME              Node name in the Panel. Default: this server's hostname.
  --description TEXT       Node description.
  --domain HOST, --fqdn HOST
                           Node domain or IP used by the Panel and browsers to reach Wings.
                           Example: --domain node.example.com gives automatic Let's Encrypt
                           HTTPS (point its DNS A/AAAA record at this VPS first and allow
                           port 80). When omitted interactively, the installer prompts for a
                           domain or IP and pressing Enter uses the detected public IPv4
                           over HTTP. Also accepts http://host or https://host URLs.
  --ssl, --https           Force HTTPS for Wings. Requires a domain --domain and obtains a
                           Let's Encrypt certificate with Certbot (port 80 must be reachable).
  --skip-ssl, --http       Use HTTP for Wings even with a domain name.
  --email EMAIL            Let's Encrypt contact email for --domain HTTPS. Default: admin@<domain>.
  --cloudflare-token TOKEN Use a Cloudflare API token with Zone:DNS:Edit permission for
                           DNS-01 certificate validation instead of Certbot's port-80
                           standalone challenge. Useful when another service already uses
                           port 80 on the VPS (or for domains managed by Cloudflare).
                           Can also be set with CLOUDFLARE_DNS_API_TOKEN.
  --location ID            Existing location ID to place the node in. Default: first location,
                           or create the location below when none exists.
  --location-short NAME    Location short name created when needed. Default: default.
  --location-long TEXT     Location description created when needed.
  --memory MB              Node memory limit in MB. Default: detected server RAM.
  --disk MB                Node disk limit in MB. Default: detected root filesystem size.
  --overallocate-memory N  Memory overallocation percentage or -1. Default: 0.
  --overallocate-disk N    Disk overallocation percentage or -1. Default: 0.
  --upload-size MB         Max file upload size. Default: 100.
  --daemon-port PORT       Wings API port. Default: 8080.
  --sftp-port PORT         Wings SFTP port. Default: 2022.
  --daemon-base PATH       Server data directory. Default: /var/lib/pterodactyl/volumes.
  --allocation-ip IP       IP/CIDR/hostname for server allocations. Default: detected public IP.
  --allocations PORTS      Comma-separated ports/ranges, e.g. "25565,25570-25600".
                           Default: 25565-25600.
  --allocation-alias NAME  Optional IP alias for allocations.
  --no-allocations         Do not create allocations automatically.
  --behind-proxy           Mark the node as behind a proxy in the Panel.
  --allow-insecure         Skip TLS certificate verification when contacting the Panel
                           API (for panels with self-signed certificates / debug mode).
  --non-interactive        Do not prompt for a node domain/IP; use --domain/--fqdn or the
                           detected public IPv4 default.
  --node-id ID             Use an existing Panel node ID instead of creating a new node.
                           The Panel node Configuration tab Generate Token command includes
                           this automatically; useful to finish a retry after a partial failure.
  -h, --help               Show this help and exit.

Environment variables: PANEL_URL, PANEL_API_KEY, NODE_NAME, NODE_FQDN, NODE_MEMORY,
NODE_DISK, NODE_LOCATION_ID, ALLOCATION_IP, ALLOCATION_PORTS, CERT_EMAIL, NODE_ID,
CLOUDFLARE_DNS_API_TOKEN.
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
        --panel-url|--url|--api-key|--token|--name|--description|--fqdn|--domain|--scheme|--email|--cloudflare-token|--dns-cloudflare-token|--location|--location-short|--location-long|--memory|--disk|--overallocate-memory|--overallocate-disk|--upload-size|--daemon-port|--sftp-port|--daemon-base|--allocation-ip|--allocations|--ports|--allocation-alias|--node-id)
            if [[ "$inline" -eq 0 ]]; then
                [[ $# -gt 0 ]] || die "Option $opt requires a value."
                value=$1
                shift
            fi

            case "$opt" in
                --panel-url|--url) PANEL_URL=$value ;;
                --api-key|--token) API_KEY=$value ;;
                --name) NODE_NAME=$value; EXPLICIT_NAME=1 ;;
                --description) NODE_DESCRIPTION=$value; EXPLICIT_DESCRIPTION=1 ;;
                --fqdn|--domain)
                    if [[ "${value,,}" == http://* ]]; then
                        SKIP_SSL=1
                        NODE_FQDN=${value:7}
                    elif [[ "${value,,}" == https://* ]]; then
                        FORCE_SSL=1
                        NODE_FQDN=${value:8}
                    else
                        NODE_FQDN=$value
                    fi
                    EXPLICIT_FQDN=1
                    ;;
                --scheme) NODE_SCHEME=${value,,}; EXPLICIT_SCHEME=1 ;;
                --email) CERT_EMAIL=$value ;;
                --cloudflare-token|--dns-cloudflare-token) CLOUDFLARE_TOKEN=$value ;;
                --location) NODE_LOCATION_ID=$value; EXPLICIT_LOCATION=1 ;;
                --location-short) LOCATION_SHORT=$value ;;
                --location-long) LOCATION_LONG=$value ;;
                --memory) NODE_MEMORY=$value; EXPLICIT_MEMORY=1 ;;
                --disk) NODE_DISK=$value; EXPLICIT_DISK=1 ;;
                --overallocate-memory) MEMORY_OVERALLOCATE=$value; EXPLICIT_OVERALLOCATE_MEMORY=1 ;;
                --overallocate-disk) DISK_OVERALLOCATE=$value; EXPLICIT_OVERALLOCATE_DISK=1 ;;
                --upload-size) UPLOAD_SIZE=$value; EXPLICIT_UPLOAD_SIZE=1 ;;
                --daemon-port) DAEMON_PORT=$value; EXPLICIT_DAEMON_PORT=1 ;;
                --sftp-port) SFTP_PORT=$value; EXPLICIT_SFTP_PORT=1 ;;
                --daemon-base) DAEMON_BASE=$value; EXPLICIT_DAEMON_BASE=1 ;;
                --allocation-ip) ALLOCATION_IP=$value ;;
                --allocations|--ports) ALLOCATION_PORTS=$value ;;
                --allocation-alias) ALLOCATION_ALIAS=$value ;;
                --node-id) NODE_ID_OVERRIDE=$value ;;
            esac
            ;;
        --ssl|--https)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            FORCE_SSL=1
            ;;
        --skip-ssl|--no-ssl|--http)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            SKIP_SSL=1
            ;;
        --no-allocations)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            SKIP_ALLOCATIONS=1
            ;;
        --behind-proxy)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            BEHIND_PROXY=1
            EXPLICIT_BEHIND_PROXY=1
            ;;
        --allow-insecure)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            ALLOW_INSECURE=1
            ;;
        --non-interactive)
            [[ "$inline" -eq 0 ]] || die "Option $opt does not take a value."
            NONINTERACTIVE=1
            ;;
        *)
            die "Unknown option: $opt. Run with --help for usage."
            ;;
    esac
done

if [[ -z "$PANEL_URL" ]]; then
    die "--panel-url is required. Example: --panel-url https://panel.example.com"
fi

if [[ -z "$API_KEY" ]]; then
    die "--api-key is required. Use the node deploy key printed by the Panel installer, or create an Application API key with nodes, allocations, and locations read/write permissions."
fi

if [[ ! "$PANEL_URL" =~ ^[A-Za-z][A-Za-z0-9+.-]*:// ]]; then
    if [[ "$PANEL_URL" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}(:[0-9]+)?$ || "$PANEL_URL" == localhost* ]]; then
        PANEL_URL="http://$PANEL_URL"
    else
        PANEL_URL="https://$PANEL_URL"
    fi
fi

PANEL_URL=${PANEL_URL%/}
PANEL_SCHEME=${PANEL_URL%%://*}
PANEL_SCHEME=${PANEL_SCHEME,,}

if [[ "$PANEL_SCHEME" != 'http' && "$PANEL_SCHEME" != 'https' ]]; then
    die "Invalid --panel-url '$PANEL_URL'. Use http:// or https://."
fi

PANEL_HOST_PART=${PANEL_URL#*://}

if [[ ! "$PANEL_HOST_PART" =~ ^[A-Za-z0-9.-]+(:[0-9]{1,5})?$ ]]; then
    die "Invalid --panel-url '$PANEL_URL'. Use a URL such as https://panel.example.com without a path or query."
fi

if [[ "$FORCE_SSL" -eq 1 && "$SKIP_SSL" -eq 1 ]]; then
    die "Use only one of --ssl/--https or --skip-ssl/--http."
fi

if [[ ! "$DAEMON_PORT" =~ ^[0-9]{1,5}$ || "$DAEMON_PORT" -lt 1 || "$DAEMON_PORT" -gt 65535 ]]; then
    die "--daemon-port must be a port number between 1 and 65535."
fi

if [[ ! "$SFTP_PORT" =~ ^[0-9]{1,5}$ || "$SFTP_PORT" -lt 1 || "$SFTP_PORT" -gt 65535 ]]; then
    die "--sftp-port must be a port number between 1 and 65535."
fi

[[ "$DAEMON_PORT" != "$SFTP_PORT" ]] || die "--daemon-port and --sftp-port must be different."

if [[ ! "$DAEMON_BASE" =~ ^/[A-Za-z0-9._/-]+$ || "$DAEMON_BASE" == *'/../'* || "$DAEMON_BASE" == *'/..' ]]; then
    die "Invalid --daemon-base '$DAEMON_BASE'. Use an absolute path such as /var/lib/pterodactyl/volumes."
fi

if [[ ! "$MEMORY_OVERALLOCATE" =~ ^-?[0-9]+$ || "$MEMORY_OVERALLOCATE" -lt -1 ]]; then
    die "--overallocate-memory must be -1 or a non-negative integer."
fi

if [[ ! "$DISK_OVERALLOCATE" =~ ^-?[0-9]+$ || "$DISK_OVERALLOCATE" -lt -1 ]]; then
    die "--overallocate-disk must be -1 or a non-negative integer."
fi

if [[ ! "$UPLOAD_SIZE" =~ ^[0-9]{1,6}$ || "$UPLOAD_SIZE" -lt 1 ]]; then
    die "--upload-size must be a positive number of megabytes."
fi

if [[ -n "$NODE_MEMORY" && ! "$NODE_MEMORY" =~ ^[0-9]{1,9}$ || -n "$NODE_MEMORY" && "$NODE_MEMORY" -lt 1 ]]; then
    die "--memory must be a positive number of megabytes."
fi

if [[ -n "$NODE_DISK" && ! "$NODE_DISK" =~ ^[0-9]{1,9}$ || -n "$NODE_DISK" && "$NODE_DISK" -lt 1 ]]; then
    die "--disk must be a positive number of megabytes."
fi

if [[ -n "$NODE_LOCATION_ID" && ! "$NODE_LOCATION_ID" =~ ^[0-9]{1,10}$ ]]; then
    die "--location must be a numeric location ID."
fi

if [[ -n "$NODE_ID_OVERRIDE" && ! "$NODE_ID_OVERRIDE" =~ ^[0-9]{1,10}$ ]]; then
    die "--node-id must be a numeric node ID."
fi

if [[ "$SKIP_ALLOCATIONS" -eq 0 ]]; then
    if [[ -z "$ALLOCATION_PORTS" ]]; then
        die "--allocations cannot be empty. Pass --no-allocations to skip creating allocations."
    fi

    IFS=',' read -r -a PORT_ITEMS_RAW <<< "$ALLOCATION_PORTS"
    PORT_ITEMS=()

    for port_item in "${PORT_ITEMS_RAW[@]}"; do
        port_item=${port_item//[[:space:]]/}

        if [[ ! "$port_item" =~ ^[0-9]{4,5}(-[0-9]{4,5})?$ ]]; then
            die "Invalid allocation port '$port_item'. Use ports or ranges like 25565 or 25570-25600, separated by commas."
        fi

        if [[ "$port_item" == *-* ]]; then
            port_start=${port_item%-*}
            port_end=${port_item#*-}
            if (( port_start <= 1024 || port_end > 65535 || port_start > port_end || port_end - port_start + 1 > 1000 )); then
                die "Invalid allocation port range '$port_item'. Ports must be between 1025 and 65535, ascending, and at most 1000 ports per range."
            fi
        else
            if (( port_item <= 1024 || port_item > 65535 )); then
                die "Invalid allocation port '$port_item'. Ports must be between 1025 and 65535."
            fi
        fi

        PORT_ITEMS+=("$port_item")
    done
fi

email_regex='^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'

if [[ -n "$CERT_EMAIL" && ! "$CERT_EMAIL" =~ $email_regex ]]; then
    die "Invalid --email '$CERT_EMAIL'."
fi

if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
    die "Run this installer as root: sudo bash $0 --panel-url $PANEL_URL"
fi

if [[ ! -r /etc/os-release ]]; then
    die "Cannot read /etc/os-release. This installer supports Ubuntu 22.04/24.04/26.04 and Debian 12/13."
fi

# shellcheck disable=SC1091
. /etc/os-release

case "${ID:-}:${VERSION_ID:-}" in
    ubuntu:22.04|ubuntu:24.04|ubuntu:26.04|debian:12|debian:13)
        ;;
    *)
        die "Unsupported operating system '${PRETTY_NAME:-unknown}'. Supported: Ubuntu 22.04, 24.04, 26.04 and Debian 12 or 13."
        ;;
esac

if [[ ! -d /run/systemd/system ]] || ! command -v systemctl >/dev/null 2>&1; then
    die "This installer expects a normal Linux server with systemd running."
fi

case "$(uname -m)" in
    x86_64|amd64) WINGS_ARCH='amd64' ;;
    aarch64|arm64) WINGS_ARCH='arm64' ;;
    *) die "Unsupported CPU architecture '$(uname -m)'. Wings downloads support amd64 and arm64." ;;
esac

if command -v systemd-detect-virt >/dev/null 2>&1; then
    detected_virt=$(systemd-detect-virt 2>/dev/null || true)
    case "$detected_virt" in
        openvz|lxc) warn "Virtualization type '$detected_virt' may not run Docker/Wings correctly." ;;
    esac
fi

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

    local_ip=$(detect_local_ipv4 || true)

    if [[ -n "$local_ip" ]] && is_public_ipv4 "$local_ip"; then
        printf '%s\n' "$local_ip"
        return 0
    fi

    if command -v curl >/dev/null 2>&1; then
        for url in https://api.ipify.org https://icanhazip.com; do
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

if [[ "$NONINTERACTIVE" -eq 0 ]] && { true < /dev/tty > /dev/tty; } 2>/dev/null; then
    TTY_INTERACTIVE=1
    ensure_foreground_tty
fi

if [[ -z "$NODE_FQDN" || ( -z "$ALLOCATION_IP" && "$SKIP_ALLOCATIONS" -eq 0 ) ]]; then
    log 'Detecting this server public IPv4 address...'
    DETECTED_IP=$(detect_public_ipv4 || true)
fi

if [[ -z "$NODE_FQDN" ]]; then
    if [[ "$TTY_INTERACTIVE" -eq 1 ]]; then
        while true; do
            node_address_answer=''

            if [[ -n "$DETECTED_IP" ]]; then
                printf '\nNode domain or IP [%s] (or type node.example.com for automatic HTTPS): ' "$DETECTED_IP" > /dev/tty
            else
                printf '\nNode domain or IP (e.g. node.example.com): ' > /dev/tty
            fi

            IFS= read -r node_address_answer < /dev/tty || node_address_answer=''
            node_address_answer=$(printf '%s' "$node_address_answer" | tr -d '[:space:]')

            if [[ -z "$node_address_answer" ]]; then
                if [[ -n "$DETECTED_IP" ]]; then
                    NODE_FQDN=$DETECTED_IP
                    break
                fi

                printf 'Please enter a node domain name or IP address.\n' > /dev/tty
                continue
            fi

            if [[ "$node_address_answer" =~ ^http:// ]]; then
                if [[ "$FORCE_SSL" -eq 1 ]]; then
                    printf 'Cannot use http:// because --ssl/--https was supplied. Enter a domain for HTTPS.\n' > /dev/tty
                    continue
                fi
                SKIP_SSL=1
                NODE_FQDN=${node_address_answer#http://}
            elif [[ "$node_address_answer" =~ ^https:// ]]; then
                if [[ "$SKIP_SSL" -eq 1 ]]; then
                    printf 'Cannot use https:// because --skip-ssl/--http was supplied. Enter a domain or IP for HTTP.\n' > /dev/tty
                    continue
                fi
                FORCE_SSL=1
                NODE_FQDN=${node_address_answer#https://}
            else
                NODE_FQDN=$node_address_answer
            fi

            NODE_FQDN=${NODE_FQDN%/}
            if [[ -z "$NODE_FQDN" ]]; then
                printf 'Please enter a valid node domain name or IP address.\n' > /dev/tty
                continue
            fi
            PROMPTED_FQDN=1
            break
        done
    else
        if [[ -z "$DETECTED_IP" ]]; then
            die "Could not detect this server's public IPv4 address. Pass --domain node.example.com or --domain <server-ip>."
        fi

        NODE_FQDN=$DETECTED_IP
    fi
fi

NODE_FQDN=${NODE_FQDN,,}
NODE_FQDN=${NODE_FQDN#http://}
NODE_FQDN=${NODE_FQDN#https://}
NODE_FQDN=${NODE_FQDN%/}

is_ip_or_localhost=0
if [[ "$NODE_FQDN" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ || "$NODE_FQDN" == 'localhost' ]]; then
    is_ip_or_localhost=1
fi

if [[ "$is_ip_or_localhost" -eq 0 && ( ${#NODE_FQDN} -gt 253 || ! "$NODE_FQDN" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ || "$NODE_FQDN" == *..* || "$NODE_FQDN" == *.-* || "$NODE_FQDN" == *-.* ) ]]; then
    die "Invalid node FQDN '$NODE_FQDN'. Use a hostname such as node.example.com or an IPv4 address."
fi

if [[ "$is_ip_or_localhost" -eq 1 ]]; then
    case "$NODE_FQDN" in
        0.*|10.*|127.*|169.254.*|172.1[6-9].*|172.2[0-9].*|172.3[0-1].*|192.168.*|100.6[4-9].*|100.[7-9][0-9].*|100.1[0-1][0-9].*|100.12[0-7].*)
            if [[ "$NODE_FQDN" != '127.0.0.1' && "$NODE_FQDN" != 'localhost' ]]; then
                warn "Node FQDN '$NODE_FQDN' is a private IP address; browsers and the Panel may not reach Wings at this address."
            fi
            ;;
    esac
fi

if [[ -z "$NODE_SCHEME" ]]; then
    if [[ "$SKIP_SSL" -eq 1 ]]; then
        NODE_SCHEME='http'
    elif [[ "$FORCE_SSL" -eq 1 ]]; then
        NODE_SCHEME='https'
    elif [[ "$is_ip_or_localhost" -eq 1 ]]; then
        NODE_SCHEME='http'
    else
        NODE_SCHEME='https'
    fi
fi

case "$NODE_SCHEME" in
    http|https)
        ;;
    *)
        die "Invalid --scheme '$NODE_SCHEME'. Use http or https."
        ;;
esac

if [[ "$PROMPTED_FQDN" -eq 1 && -n "$NODE_ID_OVERRIDE" ]]; then
    EXPLICIT_FQDN=1
    if [[ "$EXPLICIT_SCHEME" -eq 0 ]]; then
        EXPLICIT_SCHEME=1
    fi
fi

if [[ "$NODE_SCHEME" == 'https' && "$is_ip_or_localhost" -eq 1 ]]; then
    die "HTTPS for Wings requires a domain name, not '$NODE_FQDN'. Pass --domain node.example.com (with DNS pointed here), or use --skip-ssl for HTTP."
fi

if [[ "$PANEL_SCHEME" == 'https' && "$NODE_SCHEME" != 'https' ]]; then
    warn "The Panel uses HTTPS but this node will use HTTP ($NODE_SCHEME://$NODE_FQDN:$DAEMON_PORT). Browser server consoles will be blocked as mixed content. Use a node domain with --domain node.example.com for automatic HTTPS."
fi

if [[ "$NODE_SCHEME" == 'https' ]]; then
    if [[ -z "$CERT_EMAIL" ]]; then
        CERT_EMAIL="admin@$NODE_FQDN"
    fi

    if [[ ! "$CERT_EMAIL" =~ $email_regex ]]; then
        die "Invalid Let's Encrypt email '$CERT_EMAIL'. Pass --email you@example.com."
    fi
fi

if [[ -z "$NODE_NAME" ]]; then
    NODE_NAME=$(hostname -s 2>/dev/null || hostname 2>/dev/null || true)
    NODE_NAME=$(printf '%s' "$NODE_NAME" | sed 's/[^A-Za-z0-9._ -]/-/g' | cut -c1-100)
    [[ -n "$NODE_NAME" ]] || NODE_NAME='node'
fi

node_name_regex='^[A-Za-z0-9_. -]{1,100}$'

if [[ ! "$NODE_NAME" =~ $node_name_regex ]]; then
    die "Invalid node --name '$NODE_NAME'. Use 1-100 letters, digits, spaces, dots, underscores, or hyphens."
fi

if [[ -z "$NODE_MEMORY" ]]; then
    NODE_MEMORY=$(awk '/^MemTotal:/ {printf "%d", $2 / 1024}' /proc/meminfo 2>/dev/null || true)
    [[ "$NODE_MEMORY" =~ ^[0-9]+$ && "$NODE_MEMORY" -ge 1 ]] || NODE_MEMORY=1024
fi

if [[ -z "$NODE_DISK" ]]; then
    NODE_DISK=$(df -Pm / 2>/dev/null | awk 'NR == 2 {printf "%d", $2}' || true)
    [[ "$NODE_DISK" =~ ^[0-9]+$ && "$NODE_DISK" -ge 1 ]] || NODE_DISK=10240
fi

if [[ "$SKIP_ALLOCATIONS" -eq 0 && -z "$ALLOCATION_IP" ]]; then
    if [[ -z "$DETECTED_IP" ]]; then
        die "Could not detect this server's public IPv4 address for allocations. Pass --allocation-ip <ip> or --no-allocations."
    fi

    ALLOCATION_IP=$DETECTED_IP
fi

if [[ "$SKIP_ALLOCATIONS" -eq 0 && ! "$ALLOCATION_IP" =~ ^[A-Za-z0-9:.%/-]+$ ]]; then
    die "Invalid --allocation-ip '$ALLOCATION_IP'."
fi

if [[ "$BEHIND_PROXY" -eq 1 && "$NODE_SCHEME" == 'https' ]]; then
    warn "--behind-proxy is set; Wings will listen over HTTP and expects your proxy to terminate HTTPS. The Panel node configuration disables Wings SSL when behind_proxy is enabled."
fi

# Stop an older Wings service so it does not hold the configured daemon port while
# we check for conflicts. If another service owns the port, switch to a free port and
# update the Panel node below.
systemctl stop wings.service >/dev/null 2>&1 || true

if port_is_listening "$DAEMON_PORT"; then
    original_daemon_port=$DAEMON_PORT
    candidate_port=$((DAEMON_PORT + 1))
    free_daemon_port=''

    while (( candidate_port <= 65535 )); do
        if (( candidate_port != SFTP_PORT )) && ! port_is_listening "$candidate_port"; then
            free_daemon_port=$candidate_port
            break
        fi
        candidate_port=$((candidate_port + 1))
    done

    [[ -n "$free_daemon_port" ]] || die "TCP port $original_daemon_port is already in use and no free port could be found automatically. Pass --daemon-port <free-port>."
    port_owner=$(ss -H -ltnp 2>/dev/null | awk -v pattern=":$original_daemon_port$" '$4 ~ pattern { print $0; exit }' || true)
    DAEMON_PORT=$free_daemon_port
    EXPLICIT_DAEMON_PORT=1
    warn "TCP port $original_daemon_port is already in use${port_owner:+ by: $port_owner}. Switching the Wings daemon port to $DAEMON_PORT and updating the Panel node."
fi

log "Installing a Pterodactyl Wings node for $PANEL_URL"
log "Node name: $NODE_NAME"
log "Node address: $NODE_SCHEME://$NODE_FQDN:$DAEMON_PORT"
log "Memory limit: ${NODE_MEMORY} MB, disk limit: ${NODE_DISK} MB"
log "Location: ${NODE_LOCATION_ID:-auto (first existing or create '$LOCATION_SHORT')}"
log "Allocations: $([[ "$SKIP_ALLOCATIONS" -eq 1 ]] && printf 'disabled' || printf '%s @ %s' "$ALLOCATION_PORTS" "$ALLOCATION_IP")"

TMP_DIR=$(mktemp -d -t pterodactyl-node-install.XXXXXXXX) || die "Could not create a temporary directory."

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a
export APT_LISTCHANGES_FRONTEND=none

log 'Installing system prerequisites...'
apt-get update -y
apt-get -y \
    -o Dpkg::Options::='--force-confdef' \
    -o Dpkg::Options::='--force-confold' \
    install ca-certificates curl tar jq gnupg2 lsb-release certbot openssl python3 python3-yaml

command -v python3 >/dev/null 2>&1 || die "Python 3 is required to configure the Wings Docker network subnet."

log 'Installing Docker...'

if ! command -v docker >/dev/null 2>&1; then
    if curl -fsSL --retry 3 --connect-timeout 15 https://get.docker.com -o "$TMP_DIR/get-docker.sh" \
        && CHANNEL=stable sh "$TMP_DIR/get-docker.sh"; then
        :
    else
        warn 'Docker install script failed; falling back to the distribution docker.io package.'
        apt-get update -y
        apt-get -y install docker.io
    fi
fi

systemctl enable --now docker.service >/dev/null
docker info >/dev/null 2>&1 || die "Docker did not start correctly. Check: systemctl status docker"

log 'Installing Wings...'
install -d -m 0755 /etc/pterodactyl

WINGS_URL="https://github.com/pterodactyl/wings/releases/latest/download/wings_linux_${WINGS_ARCH}"
curl -fsSL --retry 3 --connect-timeout 15 -o "$TMP_DIR/wings" "$WINGS_URL" || die "Could not download Wings from $WINGS_URL"
install -m 0755 "$TMP_DIR/wings" /usr/local/bin/wings
rm -f "$TMP_DIR/wings"
/usr/local/bin/wings version >/dev/null 2>&1 || die "The downloaded Wings binary could not be executed."

ufw_is_active() {
    command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -qi '^Status: active'
}

if [[ "$NODE_SCHEME" == 'https' ]]; then
    certificate_file="/etc/letsencrypt/live/$NODE_FQDN/fullchain.pem"
    certificate_key="/etc/letsencrypt/live/$NODE_FQDN/privkey.pem"

    if [[ -s "$certificate_file" && -s "$certificate_key" ]] && openssl x509 -checkend 604800 -noout -in "$certificate_file" >/dev/null 2>&1; then
        log "Using existing valid Let's Encrypt certificate for $NODE_FQDN."
    else
        log "Requesting a Let's Encrypt certificate for $NODE_FQDN..."
        if ufw_is_active; then
            ufw allow 80/tcp >/dev/null || true
        fi

        if [[ -n "$CLOUDFLARE_TOKEN" ]]; then
            case "${CLOUDFLARE_TOKEN^^}" in
                *YOUR_CLOUDFLARE*|*YOUR_TOKEN*|*PLACEHOLDER*)
                    die "The --cloudflare-token value is still a placeholder. Replace YOUR_CLOUDFLARE_API_TOKEN with a real Cloudflare API token, or omit --cloudflare-token to use automatic standalone/Nginx certificate validation."
                    ;;
            esac

            if ! dpkg -s python3-certbot-dns-cloudflare >/dev/null 2>&1; then
                log 'Installing the Certbot Cloudflare DNS plugin...'
                apt-get update -y
                apt-get -y install python3-certbot-dns-cloudflare \
                    || die "Could not install python3-certbot-dns-cloudflare. Install it and rerun, or omit --cloudflare-token to use automatic standalone/Nginx certificate validation."
            fi

            cloudflare_creds_dir='/root/.secrets'
            cloudflare_creds_file="$cloudflare_creds_dir/cloudflare.ini"
            install -d -m 0700 "$cloudflare_creds_dir"
            umask 077
            printf 'dns_cloudflare_api_token = %s\n' "$CLOUDFLARE_TOKEN" > "$cloudflare_creds_file"
            chmod 600 "$cloudflare_creds_file"
            umask 022

            certbot certonly --non-interactive --agree-tos --no-eff-email \
                --email "$CERT_EMAIL" --cert-name "$NODE_FQDN" --domains "$NODE_FQDN" \
                --dns-cloudflare --dns-cloudflare-credentials "$cloudflare_creds_file" \
                --dns-cloudflare-propagation-seconds 30 \
                || die "Could not obtain a Let's Encrypt certificate for $NODE_FQDN using Cloudflare DNS-01. Verify the node domain is in your Cloudflare zone and the API token has Zone:DNS:Edit permission, then rerun."
        elif ! port_is_listening 80; then
            certbot certonly --standalone --non-interactive --agree-tos --no-eff-email \
                --email "$CERT_EMAIL" --cert-name "$NODE_FQDN" --domains "$NODE_FQDN" \
                || die "Could not obtain a Let's Encrypt certificate for $NODE_FQDN. Make sure its DNS A/AAAA record points to this server and port 80 is reachable, then rerun (or use --cloudflare-token for DNS-01, or --skip-ssl for HTTP)."
        else
            port_80_line=$(ss -H -ltnp 2>/dev/null | awk '$4 ~ /:80$/ { print $0; exit }' || true)

            if [[ "$port_80_line" == *nginx* ]] && command -v nginx >/dev/null 2>&1 && systemctl is-active --quiet nginx.service; then
                log 'Port 80 is in use by Nginx; using a temporary Nginx ACME challenge location...'
                acme_root='/var/www/pterodactyl-acme'
                acme_conf_name=$(printf '%s' "$NODE_FQDN" | tr -c 'A-Za-z0-9.-' '-')
                acme_conf="/etc/nginx/conf.d/pterodactyl-acme-${acme_conf_name}.conf"

                install -d -m 0755 "$acme_root/.well-known/acme-challenge"

                cat > "$acme_conf" <<NGINXACME
server {
    listen 80;
    server_name $NODE_FQDN;

    location ^~ /.well-known/acme-challenge/ {
        root $acme_root;
        default_type text/plain;
        try_files \$uri =404;
    }

    location / {
        return 404;
    }
}
NGINXACME
                chmod 644 "$acme_conf"

                if ! nginx -t >/dev/null 2>&1; then
                    rm -f "$acme_conf"
                    die "Could not add a temporary Nginx challenge server block for $NODE_FQDN. Run 'nginx -t' to inspect the Nginx configuration."
                fi

                systemctl reload nginx.service >/dev/null 2>&1 || die "Could not reload Nginx to serve the ACME challenge for $NODE_FQDN."

                if ! certbot certonly --webroot -w "$acme_root" --non-interactive --agree-tos --no-eff-email \
                    --email "$CERT_EMAIL" --cert-name "$NODE_FQDN" --domains "$NODE_FQDN"; then
                    rm -f "$acme_conf"
                    nginx -t >/dev/null 2>&1 && systemctl reload nginx.service >/dev/null 2>&1 || true
                    die "Could not obtain a Let's Encrypt certificate for $NODE_FQDN through Nginx. Make sure the node domain points to this server and is reachable on port 80, then rerun (or use --cloudflare-token for DNS-01, or --skip-ssl for HTTP)."
                fi

                # Keep the small ACME challenge server block so automatic certificate
                # renewals through the Nginx webroot continue to work.
                nginx -t >/dev/null 2>&1 && systemctl reload nginx.service >/dev/null 2>&1 || true
            else
                die "TCP port 80 on this VPS is already in use by another service, so Certbot standalone cannot validate HTTP-01 for $NODE_FQDN. If Nginx is serving port 80, make sure nginx.service is active, then rerun; otherwise stop the service using port 80 temporarily and rerun, or pass --cloudflare-token with a real Cloudflare API token (Zone:DNS:Edit permission)."
            fi
        fi
    fi

    [[ -f "$certificate_file" && -f "$certificate_key" ]] \
        || die "Certbot finished, but the certificate files for $NODE_FQDN were not found under /etc/letsencrypt/live/$NODE_FQDN."
fi

API_RESPONSE_FILE="$TMP_DIR/api-response.json"
API_STATUS=''
API_BODY=''

api_call() {
    local method=$1 path=$2 body=${3:-}
    local -a curl_args=(
        -sS
        -X "$method"
        -o "$API_RESPONSE_FILE"
        -w '%{http_code}'
        -H "Authorization: Bearer $API_KEY"
        -H "Accept: application/vnd.pterodactyl.v1+json"
        -H "Content-Type: application/json"
        --connect-timeout 10
        --max-time 60
    )

    : > "$API_RESPONSE_FILE"

    if [[ "$ALLOW_INSECURE" -eq 1 ]]; then
        curl_args+=(-k)
    fi

    if [[ -n "$body" ]]; then
        curl_args+=(-d "$body")
    fi

    API_STATUS=$(curl "${curl_args[@]}" "${PANEL_URL}${path}" 2>/dev/null || true)
    API_BODY=$(cat "$API_RESPONSE_FILE" 2>/dev/null || true)

    if [[ -z "$API_STATUS" || "$API_STATUS" == '000' ]]; then
        die "Could not reach the Panel API at $PANEL_URL. Check --panel-url and network connectivity."
    fi
}

api_error_detail() {
    if [[ -n "$API_BODY" ]]; then
        jq -r 'if (.errors? | type) == "array" and (.errors | length) > 0 then (.errors[0].detail // .errors[0].code // (.errors[0] | tostring)) elif (.message? | type) == "string" then .message else tostring end' <<< "$API_BODY" 2>/dev/null || true
    fi
}

api_fail() {
    local message=$1 detail
    detail=$(api_error_detail || true)
    die "$message (HTTP ${API_STATUS:-unknown})${detail:+: $detail}"
}

log 'Checking the Panel API key and connection...'
api_call GET '/api/application/nodes?per_page=1'

if [[ "$API_STATUS" == '401' || "$API_STATUS" == '403' ]]; then
    api_fail 'The Panel rejected the API key. Use the node deploy key printed by the Panel installer or an Application API key with nodes, allocations, and locations read/write permissions'
fi

if [[ "$API_STATUS" != '200' ]]; then
    api_fail 'Could not list Panel nodes with this API key'
fi

NODE_ID=''
LOCATION_ID=''

if [[ -n "$NODE_ID_OVERRIDE" ]]; then
    NODE_ID=$NODE_ID_OVERRIDE
    log "Using existing Panel node ID: $NODE_ID"

    api_call GET "/api/application/nodes/$NODE_ID"
    if [[ "$API_STATUS" != '200' ]]; then
        api_fail "Node $NODE_ID is not accessible or does not exist"
    fi

    existing_location_id=$(jq -r '.attributes.location_id // empty' <<< "$API_BODY" 2>/dev/null || true)
    existing_fqdn=$(jq -r '.attributes.fqdn // empty' <<< "$API_BODY" 2>/dev/null || true)
    existing_scheme=$(jq -r '.attributes.scheme // empty' <<< "$API_BODY" 2>/dev/null || true)
    existing_port=$(jq -r '.attributes.daemon_listen // empty' <<< "$API_BODY" 2>/dev/null || true)

    if (( EXPLICIT_NAME || EXPLICIT_DESCRIPTION || EXPLICIT_FQDN || EXPLICIT_SCHEME || EXPLICIT_LOCATION || EXPLICIT_MEMORY || EXPLICIT_DISK || EXPLICIT_OVERALLOCATE_MEMORY || EXPLICIT_OVERALLOCATE_DISK || EXPLICIT_UPLOAD_SIZE || EXPLICIT_DAEMON_PORT || EXPLICIT_SFTP_PORT || EXPLICIT_DAEMON_BASE || EXPLICIT_BEHIND_PROXY )); then
        node_update_body=$(jq -c \
            --arg name "$NODE_NAME" \
            --arg description "$NODE_DESCRIPTION" \
            --arg fqdn "$NODE_FQDN" \
            --arg scheme "$NODE_SCHEME" \
            --arg daemon_base "$DAEMON_BASE" \
            --argjson location_id "${NODE_LOCATION_ID:-0}" \
            --argjson memory "$NODE_MEMORY" \
            --argjson memory_overallocate "$MEMORY_OVERALLOCATE" \
            --argjson disk "$NODE_DISK" \
            --argjson disk_overallocate "$DISK_OVERALLOCATE" \
            --argjson upload_size "$UPLOAD_SIZE" \
            --argjson daemon_listen "$DAEMON_PORT" \
            --argjson daemon_sftp "$SFTP_PORT" \
            --argjson behind_proxy "$BEHIND_PROXY" \
            --argjson e_name "$EXPLICIT_NAME" \
            --argjson e_desc "$EXPLICIT_DESCRIPTION" \
            --argjson e_fqdn "$EXPLICIT_FQDN" \
            --argjson e_scheme "$EXPLICIT_SCHEME" \
            --argjson e_loc "$EXPLICIT_LOCATION" \
            --argjson e_mem "$EXPLICIT_MEMORY" \
            --argjson e_disk "$EXPLICIT_DISK" \
            --argjson e_omem "$EXPLICIT_OVERALLOCATE_MEMORY" \
            --argjson e_odisk "$EXPLICIT_OVERALLOCATE_DISK" \
            --argjson e_upload "$EXPLICIT_UPLOAD_SIZE" \
            --argjson e_dport "$EXPLICIT_DAEMON_PORT" \
            --argjson e_sport "$EXPLICIT_SFTP_PORT" \
            --argjson e_base "$EXPLICIT_DAEMON_BASE" \
            --argjson e_proxy "$EXPLICIT_BEHIND_PROXY" \
            '.attributes as $a | {
                name: (if $e_name == 1 then $name else $a.name end),
                description: (if $e_desc == 1 then $description else ($a.description // "") end),
                location_id: (if $e_loc == 1 then $location_id else $a.location_id end),
                fqdn: (if $e_fqdn == 1 then $fqdn else $a.fqdn end),
                scheme: (if $e_scheme == 1 then $scheme else $a.scheme end),
                public: $a.public,
                behind_proxy: (if $e_proxy == 1 then ($behind_proxy == 1) else $a.behind_proxy end),
                maintenance_mode: $a.maintenance_mode,
                memory: (if $e_mem == 1 then $memory else $a.memory end),
                memory_overallocate: (if $e_omem == 1 then $memory_overallocate else $a.memory_overallocate end),
                disk: (if $e_disk == 1 then $disk else $a.disk end),
                disk_overallocate: (if $e_odisk == 1 then $disk_overallocate else $a.disk_overallocate end),
                upload_size: (if $e_upload == 1 then $upload_size else $a.upload_size end),
                daemon_listen: (if $e_dport == 1 then $daemon_listen else $a.daemon_listen end),
                daemon_sftp: (if $e_sport == 1 then $daemon_sftp else $a.daemon_sftp end),
                daemon_base: (if $e_base == 1 then $daemon_base else $a.daemon_base end)
            }' <<< "$API_BODY")

        current_obj=$(jq -c '.attributes | {name, description, location_id, fqdn, scheme, public, behind_proxy, maintenance_mode, memory, memory_overallocate, disk, disk_overallocate, upload_size, daemon_listen, daemon_sftp, daemon_base}' <<< "$API_BODY")
        desired_obj=$(jq -c '{name, description, location_id, fqdn, scheme, public, behind_proxy, maintenance_mode, memory, memory_overallocate, disk, disk_overallocate, upload_size, daemon_listen, daemon_sftp, daemon_base}' <<< "$node_update_body")

        if [[ "$(jq -n --argjson a "$current_obj" --argjson b "$desired_obj" '$a == $b')" != 'true' ]]; then
            log 'Updating existing Panel node settings to match the installer options...'
            api_call PATCH "/api/application/nodes/$NODE_ID" "$node_update_body"

            if [[ "$API_STATUS" == '200' || "$API_STATUS" == '204' ]]; then
                log 'Panel node settings updated.'
            elif [[ "$API_STATUS" == '400' && "$API_BODY" == *ConfigurationNotPersistedException* ]]; then
                warn 'Panel node settings were saved, but Wings could not be contacted yet; continuing to configure Wings on this server.'
            else
                api_fail "Could not update Panel node $NODE_ID"
            fi
        fi
    fi

    if [[ "$EXPLICIT_FQDN" -eq 1 ]]; then EFFECTIVE_FQDN=$NODE_FQDN; else EFFECTIVE_FQDN=$existing_fqdn; fi
    if [[ "$EXPLICIT_SCHEME" -eq 1 ]]; then EFFECTIVE_SCHEME=$NODE_SCHEME; else EFFECTIVE_SCHEME=$existing_scheme; fi
    if [[ "$EXPLICIT_DAEMON_PORT" -eq 1 ]]; then EFFECTIVE_PORT=$DAEMON_PORT; else EFFECTIVE_PORT=${existing_port:-$DAEMON_PORT}; fi
    if [[ "$EXPLICIT_LOCATION" -eq 1 ]]; then LOCATION_ID=$NODE_LOCATION_ID; else LOCATION_ID=${existing_location_id:-'-'}; fi
else
    if [[ -n "$NODE_LOCATION_ID" ]]; then
        api_call GET "/api/application/locations/$NODE_LOCATION_ID"

        if [[ "$API_STATUS" != '200' ]]; then
            api_fail "Location $NODE_LOCATION_ID is not accessible or does not exist"
        fi

        LOCATION_ID=$NODE_LOCATION_ID
    else
        api_call GET '/api/application/locations?per_page=100'

        if [[ "$API_STATUS" == '200' ]]; then
            LOCATION_ID=$(jq -r '.data[0].attributes.id // empty' <<< "$API_BODY" 2>/dev/null || true)
        fi

        if [[ -z "$LOCATION_ID" ]]; then
            log "No location found; creating location '$LOCATION_SHORT'..."
            location_body=$(jq -n --arg short "$LOCATION_SHORT" --arg long "$LOCATION_LONG" '{short: $short, long: $long}')
            api_call POST '/api/application/locations' "$location_body"

            if [[ "$API_STATUS" != '201' && "$API_STATUS" != '200' ]]; then
                api_fail 'Could not create a location in the Panel'
            fi

            LOCATION_ID=$(jq -r '.attributes.id // .data.attributes.id // empty' <<< "$API_BODY" 2>/dev/null || true)
            [[ -n "$LOCATION_ID" ]] || die "The location was created in the Panel, but no location ID was returned."
        fi

        log "Using location ID: $LOCATION_ID"
    fi

    log "Creating node '$NODE_NAME' in the Panel..."
    node_body=$(jq -n \
        --arg name "$NODE_NAME" \
        --arg description "$NODE_DESCRIPTION" \
        --arg fqdn "$NODE_FQDN" \
        --arg scheme "$NODE_SCHEME" \
        --arg daemon_base "$DAEMON_BASE" \
        --argjson location_id "$LOCATION_ID" \
        --argjson memory "$NODE_MEMORY" \
        --argjson memory_overallocate "$MEMORY_OVERALLOCATE" \
        --argjson disk "$NODE_DISK" \
        --argjson disk_overallocate "$DISK_OVERALLOCATE" \
        --argjson upload_size "$UPLOAD_SIZE" \
        --argjson daemon_listen "$DAEMON_PORT" \
        --argjson daemon_sftp "$SFTP_PORT" \
        --argjson behind_proxy "$BEHIND_PROXY" \
        '{
            name: $name,
            description: $description,
            location_id: $location_id,
            fqdn: $fqdn,
            scheme: $scheme,
            public: true,
            behind_proxy: ($behind_proxy == 1),
            maintenance_mode: false,
            memory: $memory,
            memory_overallocate: $memory_overallocate,
            disk: $disk,
            disk_overallocate: $disk_overallocate,
            upload_size: $upload_size,
            daemon_listen: $daemon_listen,
            daemon_sftp: $daemon_sftp,
            daemon_base: $daemon_base
        }')

    api_call POST '/api/application/nodes' "$node_body"

    if [[ "$API_STATUS" != '201' && "$API_STATUS" != '200' ]]; then
        api_fail 'Could not create the node in the Panel'
    fi

    NODE_ID=$(jq -r '.attributes.id // .data.attributes.id // empty' <<< "$API_BODY" 2>/dev/null || true)
    [[ -n "$NODE_ID" ]] || die "The node was created in the Panel, but no node ID was returned."
    log "Created Panel node ID: $NODE_ID"

    EFFECTIVE_FQDN=$NODE_FQDN
    EFFECTIVE_SCHEME=$NODE_SCHEME
    EFFECTIVE_PORT=$DAEMON_PORT
fi

if [[ "$SKIP_ALLOCATIONS" -eq 0 ]]; then
    log "Creating allocations on node $NODE_ID..."
    ports_json=$(printf '%s\n' "${PORT_ITEMS[@]}" | jq -R . | jq -s .)
    allocation_body=$(jq -n \
        --arg ip "$ALLOCATION_IP" \
        --arg alias "$ALLOCATION_ALIAS" \
        --argjson ports "$ports_json" \
        'if $alias == "" then {ip: $ip, ports: $ports} else {ip: $ip, ports: $ports, alias: $alias} end')

    api_call POST "/api/application/nodes/$NODE_ID/allocations" "$allocation_body"

    if [[ "$API_STATUS" != '204' && "$API_STATUS" != '200' && "$API_STATUS" != '201' ]]; then
        if [[ -n "$NODE_ID_OVERRIDE" && ( "$API_STATUS" == '401' || "$API_STATUS" == '403' ) ]]; then
            SKIP_ALLOCATIONS=1
            ALLOCATION_SKIP_LABEL='not added (add them in Panel -> Nodes -> Allocations)'
            warn 'The generated node deploy token cannot create allocations. Add allocations for this node in the Panel (Admin -> Nodes -> Allocation) before creating servers.'
        else
            api_fail "Node $NODE_ID was created, but allocations could not be added. Finish the setup with: rerun this command adding --node-id $NODE_ID"
        fi
    fi
fi

log 'Writing the Wings configuration from the Panel...'
cd /etc/pterodactyl

wings_configure_args=(
    --panel-url "$PANEL_URL"
    --token "$API_KEY"
    --node "$NODE_ID"
    --override
)

if [[ "$ALLOW_INSECURE" -eq 1 ]]; then
    wings_configure_args+=(--allow-insecure)
fi

/usr/local/bin/wings configure "${wings_configure_args[@]}"

[[ -s /etc/pterodactyl/config.yml ]] || die "Wings did not create /etc/pterodactyl/config.yml."

configure_wings_docker_network() {
    local config_file='/etc/pterodactyl/config.yml'

    python3 - "$config_file" <<'PY'
import ipaddress
import json
import os
import secrets
import subprocess
import sys
import yaml


def run(command):
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=20).stdout or ''
    except Exception:
        return ''


path = sys.argv[1]

with open(path, 'r', encoding='utf-8') as handle:
    data = yaml.safe_load(handle) or {}

if not isinstance(data, dict):
    raise SystemExit('config.yml is not a YAML mapping')

docker = data.setdefault('docker', {})
if not isinstance(docker, dict):
    docker = {}
    data['docker'] = docker

network = docker.setdefault('network', {})
if not isinstance(network, dict):
    network = {}
    docker['network'] = network

network_name = str(network.get('name') or 'pterodactyl_nw')

used_networks = []

for network_id in run(['docker', 'network', 'ls', '-q']).split():
    raw = run(['docker', 'network', 'inspect', '--format', '{{range .IPAM.Config}}{{.Subnet}} {{end}}', network_id])
    for token in raw.split():
        try:
            used_networks.append(ipaddress.ip_network(token, strict=False))
        except ValueError:
            pass

for line in run(['ip', '-4', 'route', 'show']).splitlines():
    for token in line.split():
        if '/' in token:
            try:
                used_networks.append(ipaddress.ip_network(token, strict=False))
            except ValueError:
                pass

existing_v4 = None
existing_v6 = None
existing_raw = run(['docker', 'network', 'inspect', '--format', '{{json .IPAM.Config}}', network_name]).strip()

if existing_raw:
    try:
        configs = json.loads(existing_raw.splitlines()[0]) or []
    except Exception:
        configs = []

    for item in configs:
        subnet = item.get('Subnet') if isinstance(item, dict) else None
        if not isinstance(subnet, str) or subnet == '':
            continue
        try:
            parsed = ipaddress.ip_network(subnet, strict=False)
        except ValueError:
            continue
        gateway = item.get('Gateway') if isinstance(item, dict) else None
        if not isinstance(gateway, str) or gateway == '':
            gateway = str(next(parsed.hosts()))
        if parsed.version == 4 and existing_v4 is None:
            existing_v4 = (parsed, gateway)
        elif parsed.version == 6 and existing_v6 is None:
            existing_v6 = (parsed, gateway)

if existing_v4 is not None:
    chosen, gateway = existing_v4
else:
    candidates = [ipaddress.ip_network(f'172.{block}.0.0/16') for block in range(24, 32)]
    candidates += [ipaddress.ip_network(f'10.{block}.0.0/16') for block in range(240, 256)]
    candidates += [ipaddress.ip_network(f'172.{block}.0.0/16') for block in range(16, 24)]
    candidates += [ipaddress.ip_network(f'192.168.{block}.0/24') for block in range(250, 256)]

    chosen = None
    for candidate in candidates:
        if not any(candidate.overlaps(used) for used in used_networks if used.version == 4 and not used.is_loopback):
            chosen = candidate
            break

    if chosen is None:
        raise SystemExit('Could not find a free private IPv4 subnet for the Wings Docker network.')

    gateway = str(next(chosen.hosts()))

if existing_v6 is not None:
    v6_network, v6_gateway = existing_v6
    v6_subnet = str(v6_network)
    v6_gateway = str(v6_gateway)
else:
    prefix_hex = f'{secrets.randbits(40):010x}'
    v6_subnet = f'fd{prefix_hex[0:2]}:{prefix_hex[2:6]}:{prefix_hex[6:10]}::/64'
    v6_gateway = f'fd{prefix_hex[0:2]}:{prefix_hex[2:6]}:{prefix_hex[6:10]}::1'

network['interface'] = str(gateway)
interfaces = network.setdefault('interfaces', {})
if not isinstance(interfaces, dict):
    interfaces = {}
    network['interfaces'] = interfaces
v4 = interfaces.setdefault('v4', {})
if not isinstance(v4, dict):
    v4 = {}
    interfaces['v4'] = v4
v4['subnet'] = str(chosen)
v4['gateway'] = str(gateway)
v6 = interfaces.setdefault('v6', {})
if not isinstance(v6, dict):
    v6 = {}
    interfaces['v6'] = v6
v6['subnet'] = v6_subnet
v6['gateway'] = v6_gateway

temp_path = path + '.tmp'
with open(temp_path, 'w', encoding='utf-8') as handle:
    yaml.safe_dump(data, handle, sort_keys=False, default_flow_style=False)
os.chmod(temp_path, 0o600)
os.replace(temp_path, path)

print(f'Wings Docker network {network_name}: subnet {chosen}, gateway {gateway}')
PY
}

log 'Configuring a free Docker network subnet for Wings...'
docker_network_label=$(configure_wings_docker_network) || die "Could not configure the Wings Docker network subnet."
[[ -n "$docker_network_label" ]] && log "$docker_network_label"

log 'Creating and starting the Wings service...'
cat > /etc/systemd/system/wings.service <<'UNIT'
[Unit]
Description=Pterodactyl Wings Daemon
After=docker.service
Requires=docker.service
PartOf=docker.service

[Service]
User=root
WorkingDirectory=/etc/pterodactyl
LimitNOFILE=4096
PIDFile=/var/run/wings/daemon.pid
ExecStart=/usr/local/bin/wings
Restart=on-failure
StartLimitInterval=180
StartLimitBurst=30
RestartSec=5s

[Install]
WantedBy=multi-user.target
UNIT
chmod 644 /etc/systemd/system/wings.service

install -d -m 0755 /var/run/wings

systemctl daemon-reload
systemctl enable --now docker.service >/dev/null
systemctl enable wings.service >/dev/null
systemctl reset-failed wings.service >/dev/null 2>&1 || true
systemctl restart wings.service
sleep 3

for _ in $(seq 1 20); do
    if systemctl is-active --quiet wings.service; then
        break
    fi

    if systemctl is-failed --quiet wings.service; then
        break
    fi

    sleep 1
done

if ! systemctl is-active --quiet wings.service; then
    systemctl status wings.service --no-pager || true
    journalctl -u wings.service -n 50 --no-pager || true
    die "Wings failed to start. Review the logs above, fix the issue, then run: systemctl restart wings. If the node was created, rerun with --node-id $NODE_ID if needed."
fi

if ufw_is_active; then
    log 'Opening required ports in UFW...'
    ufw allow "${EFFECTIVE_PORT:-$DAEMON_PORT}/tcp" >/dev/null || true
    ufw allow "${SFTP_PORT}/tcp" >/dev/null || true

    if [[ "$SKIP_ALLOCATIONS" -eq 0 ]]; then
        for port_item in "${PORT_ITEMS[@]}"; do
            if [[ "$port_item" == *-* ]]; then
                port_start=${port_item%-*}
                port_end=${port_item#*-}
                ufw allow "${port_start}:${port_end}/tcp" >/dev/null || true
                ufw allow "${port_start}:${port_end}/udp" >/dev/null || true
            else
                ufw allow "${port_item}/tcp" >/dev/null || true
                ufw allow "${port_item}/udp" >/dev/null || true
            fi
        done
    fi
fi

log 'Checking the Wings API locally...'
wings_api_info=$(python3 - <<'PY'
import yaml
try:
    cfg = yaml.safe_load(open('/etc/pterodactyl/config.yml')) or {}
except Exception:
    print('|')
    raise SystemExit(0)
api = cfg.get('api') or {}
ssl = api.get('ssl') or {}
enabled = ssl.get('enabled')
print(f"{api.get('port', 8080)}|{1 if enabled is True or str(enabled).lower() == 'true' else 0}")
PY
) || true
IFS='|' read -r wings_api_port wings_api_ssl <<< "$wings_api_info"
wings_api_port=${wings_api_port:-$DAEMON_PORT}

local_api_scheme='http'
[[ "$wings_api_ssl" == '1' ]] && local_api_scheme='https'
local_probe_url="${local_api_scheme}://127.0.0.1:${wings_api_port}/api/system"
local_api_status='000'

for _ in $(seq 1 10); do
    local_api_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 3 -k "$local_probe_url" 2>/dev/null || true)
    if [[ -n "$local_api_status" && "$local_api_status" != '000' ]]; then
        break
    fi
    sleep 1
done

if [[ -z "$local_api_status" || "$local_api_status" == '000' ]]; then
    warn "Wings is active but its API did not answer locally at $local_probe_url."
    journalctl -u wings.service -n 40 --no-pager || true
else
    log "Wings local API check: answered HTTP $local_api_status (API is listening)."
fi

node_public_scheme=${EFFECTIVE_SCHEME:-$NODE_SCHEME}
node_public_fqdn=${EFFECTIVE_FQDN:-$NODE_FQDN}
node_public_port=${EFFECTIVE_PORT:-$DAEMON_PORT}
public_api_url="${node_public_scheme}://${node_public_fqdn}:${node_public_port}/api/system"
public_api_status=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "$public_api_url" 2>/dev/null || true)

if [[ -z "$public_api_status" || "$public_api_status" == '000' ]]; then
    warn "Could not verify the node API at $public_api_url from this VPS."
    warn "If the Panel node page shows System Information/CPU/Version Unavailable:"
    warn "  1. Ensure DNS for ${node_public_fqdn} points to this server and TCP port ${node_public_port} is open in your VPS provider's firewall/security group."
    warn "  2. From the Panel server, run: curl -sS -o /dev/null -w '%{http_code}\\n' $public_api_url"
    warn "     Expected response is 401/403 (or 200), not 000/timeout. If it fails there, open TCP ${node_public_port} on this node."
    warn "  3. Ensure the Panel node FQDN is ${node_public_fqdn} and scheme is ${node_public_scheme}. Rerun this installer with the matching --domain/--scheme flags to update the Panel node settings."
    if [[ "$node_public_scheme" == 'https' ]]; then
        warn "  4. HTTPS nodes also require a valid certificate for ${node_public_fqdn} at /etc/letsencrypt/live/${node_public_fqdn}/ (port 80 open during certbot)."
    fi
else
    log "Node API check: $public_api_url answered HTTP $public_api_status (reachable from this VPS)."
fi

cat <<EOF

========================================================================
 Pterodactyl Wings node installation is complete
========================================================================
 Panel URL:             $PANEL_URL
 Node ID:               $NODE_ID
 Node name:             $NODE_NAME
 Node address:          $node_public_scheme://$node_public_fqdn:$node_public_port
 Location ID:           $LOCATION_ID
 Memory limit:          $NODE_MEMORY MB
 Disk limit:            $NODE_DISK MB
 Daemon port:           $wings_api_port
 SFTP port:             $SFTP_PORT
 Allocations:           $([[ "$SKIP_ALLOCATIONS" -eq 1 ]] && printf '%s' "${ALLOCATION_SKIP_LABEL:-disabled}" || printf '%s @ %s' "$ALLOCATION_PORTS" "$ALLOCATION_IP")
 Wings service:         wings.service (active)
 Wings config:          /etc/pterodactyl/config.yml
 Docker network:        ${docker_network_label:-auto}
========================================================================

If your provider has an external firewall/security group, allow inbound TCP ports
$node_public_port (Wings), $SFTP_PORT (SFTP)$([[ "$SKIP_ALLOCATIONS" -eq 0 ]] && printf ' and %s (game servers)' "$ALLOCATION_PORTS") plus UDP game-server ports.
EOF

exit 0
