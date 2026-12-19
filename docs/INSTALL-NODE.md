# One-command Wings node installation for a new VPS

Create a new Pterodactyl Wings node (for game servers) on a fresh Ubuntu or Debian VPS with a single command. The command registers the node in your Panel automatically, installs Docker and Wings, writes `/etc/pterodactyl/config.yml`, adds server allocations, and starts `wings.service`.

Repository: [saolyhour404-dev/pterodactyl-panel-custom](https://github.com/saolyhour404-dev/pterodactyl-panel-custom)

## Requirements

- A **fresh VPS** running Ubuntu 22.04, 24.04, or 26.04, or Debian 12 or 13, with `root`/`sudo` access and systemd. KVM virtualization is recommended; OpenVZ/LXC may not run Docker/Wings.
- Outbound internet access to GitHub (Wings download and Docker install script), Ubuntu/Debian package repositories, and your Panel URL.
- A **node deploy key** generated in the Panel with read/write permissions for nodes, allocations, and locations. The `ptdeploy_...` deploy key embeds the Panel URL, so the install command does not need a `--panel-url` flag.
  - If you installed the Panel with this repository’s one-command installer, it already created a default location and a node deployment API key, saved the key to `/root/pterodactyl-install-credentials.txt` (root-only), and printed a complete ready-to-run node command in the final summary.
  - For an existing Panel, click **Admin → Nodes → Deploy new node** to generate the deploy command, or create an Application API key under **Admin → Application API** with **Nodes**, **Allocations**, and **Locations** set to **Read & Write** (plain `ptla_...` keys also require `--panel-url`; or run `php artisan p:node:deploy-key` on the Panel server as root).
- If the Panel is served over HTTPS, use a **domain for the node** (for example `node.example.com`) with an A/AAAA DNS record pointing to the new VPS so Wings can use automatic Let's Encrypt HTTPS. Browsers block the server console on an HTTP node loaded from an HTTPS Panel. Ports **80**, **8080**, **2022**, and your game allocation ports must be reachable.

## One command on the new VPS

The easiest way for an additional VPS (VPS 2, etc.): open **Admin → Nodes → Deploy new node** in the Panel. It creates/reuses a node deployment API key and shows a complete one-command installer using a `ptdeploy_...` deploy key; copy it and run it on the new VPS. The deploy key already contains the Panel URL, so no `--panel-url` flag is needed. When run in a terminal it asks for a node domain or IP (press Enter for the detected public IPv4 over HTTP; type a node domain with DNS pointed at the VPS for automatic HTTPS).

You can also use the command printed by the Panel installer, or build it from a generated node deploy key:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_your_deploy_key
```

If you prefer a plain Application API key (`ptla_...`), pass the Panel URL as well:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --panel-url https://panel.example.com --api-key ptla_your_deploy_key
```

When run in a terminal without `--domain`, the installer also asks for the **Node domain or IP** (press Enter to keep the detected public IPv4 default over HTTP, or type e.g. `node.example.com` for automatic HTTPS). Pass `--non-interactive` to skip that prompt and use the detected default.

With no extra flags, the installer:

1. Installs required packages and Docker.
2. Downloads the latest Wings binary for the server CPU architecture (`amd64` or `arm64`).
3. Uses the Panel Application API to find the first location, or creates a default location (`short: default`) when none exists.
4. Creates the node in the Panel with auto-detected defaults: public IPv4 FQDN over HTTP, detected RAM for the memory limit, detected root filesystem size for the disk limit, daemon port `8080`, SFTP port `2022`, and base directory `/var/lib/pterodactyl/volumes`.
5. Adds allocations on the detected public IPv4 using ports `25565-25600` (change with `--allocations`).
6. Runs `wings configure` from the Panel to write `/etc/pterodactyl/config.yml`, installs the `wings.service` systemd unit, starts Wings, and verifies that the service is active.
7. Opens the required ports automatically if UFW is active. If your VPS provider has an external firewall/security group, also allow TCP `8080`, TCP `2022`, and your allocation ports (TCP and UDP) there.

The final output prints the node ID, name, location ID, connection address, limits, allocations, and service status.

## Install from the Panel Generate Token button (existing Panel node)

If you already created the node in the Panel UI, open **Admin → Nodes → the node → Configuration** and click **Generate Token**. The Panel now generates a complete one-command installer for a fresh VPS:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_... --node-id 1 \
  --name "Node 1" --domain node.example.com --scheme https --daemon-port 8080 --sftp-port 2022 \
  --daemon-base /var/lib/pterodactyl/volumes --location 1
```

Run it on the new VPS just like the new-node command above. It installs Docker + Wings, writes the node configuration from the Panel, and starts `wings.service`. Newly generated deploy tokens include nodes, allocations, and locations read/write so the installer can add the default allocations automatically. If you are using an older generated token that only has node permissions, the installer warns and you can add allocations for the node under **Admin → Nodes → Allocation** (ports `25565-25600` are opened in UFW by default if allocations are created). The generated command also includes `--allow-insecure` automatically when the Panel uses debug mode.

## Node with a custom domain and automatic HTTPS

When the Panel uses HTTPS, give the node its own domain and point its DNS A/AAAA record at the new VPS before running the command:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_your_deploy_key \
  --domain node.example.com \
  --name "Node 1"
```

Because `--domain node.example.com` is a hostname, Wings uses HTTPS automatically: the installer runs Certbot (`certonly --standalone`) to obtain `/etc/letsencrypt/live/node.example.com/`, creates the node in the Panel with scheme `https`, and Wings serves its API on `https://node.example.com:8080`. Port 80 must be reachable during certificate issuance. `--fqdn` is accepted as an alias for `--domain`.

If another service on the node VPS already uses TCP port `80`, the installer automatically handles it:

- If **Nginx** owns port 80, it adds a small temporary-permanent `server_name node.example.com` ACME challenge block in `/etc/nginx/conf.d/`, reloads Nginx, obtains the certificate with `certbot certonly --webroot`, and keeps the block so renewals work (no downtime).
- Otherwise, use a Cloudflare DNS-01 token instead (your domain must be in Cloudflare DNS):

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s -- \
  --api-key ptdeploy_your_deploy_key \
  --node-id 1 --domain node.example.com --scheme https \
  --cloudflare-token YOUR_REAL_CLOUDFLARE_API_TOKEN
```

Create the token in Cloudflare **My Profile → API Tokens → Edit zone DNS** with `Zone:DNS:Edit` permission for the node domain's zone. Replace `YOUR_REAL_CLOUDFLARE_API_TOKEN` with the real token (placeholders are rejected); omit `--cloudflare-token` entirely to use the automatic standalone/Nginx flow. The installer saves the token root-only at `/root/.secrets/cloudflare.ini` for renewals.

Useful related options:

- `--cloudflare-token TOKEN` (alias `--dns-cloudflare-token`, env `CLOUDFLARE_DNS_API_TOKEN`) — use Cloudflare DNS-01 certificate validation instead of port-80 standalone.
- `--email you@example.com` — Let's Encrypt contact email (defaults to `admin@<domain>`).
- `--skip-ssl` / `--http` — force HTTP for Wings, even with a hostname.
- `--ssl` / `--https` — force HTTPS (requires a domain `--domain`, not an IP).
- `--non-interactive` — skip the interactive node domain/IP prompt; use `--domain` or the detected public IPv4 default.
- IP-based node defaults to HTTP; pass `--skip-ssl` explicitly if the IP is not a public domain. Pass `--domain <server-public-ip>` or rely on auto-detection to use the detected public IPv4.

## Common options

Run with `--help` for the full list.

| Option | Default | Description |
| --- | --- | --- |
| `--panel-url URL` | optional with `ptdeploy_...` deploy key | Panel URL, e.g. `https://panel.example.com` or `http://203.0.113.10`. Required when `--api-key` is a plain `ptla_...` Application API key. |
| `--api-key TOKEN` | required | Node deployment key generated in the Panel (`ptdeploy_...`, embeds the Panel URL), or a plain Application API key with nodes, allocations, and locations read/write plus `--panel-url` (or `PANEL_API_KEY` env var). |
| `--name NAME` | server hostname | Node name shown in the Panel. |
| `--domain HOST` / `--fqdn HOST` | prompted if terminal, otherwise detected public IPv4 | Node domain or IP used by the Panel/browsers to reach Wings; a domain enables automatic Let's Encrypt HTTPS. |
| `--location ID` | first location or creates `default` | Existing location ID for the node. |
| `--memory MB` | detected total RAM | Node memory limit in MB. |
| `--disk MB` | detected root filesystem size | Node disk limit in MB. |
| `--overallocate-memory N` | `0` | Memory overallocation percentage, or `-1`. |
| `--overallocate-disk N` | `0` | Disk overallocation percentage, or `-1`. |
| `--allocations PORTS` | `25565-25600` | Comma-separated ports/ranges, e.g. `25565,25570-25600`. |
| `--allocation-ip IP` | detected public IPv4 | IP/CIDR/hostname used for allocations (override for NAT/internal IP setups). |
| `--allocation-alias NAME` | none | Optional alias shown for allocations. |
| `--no-allocations` | off | Skip creating allocations automatically. |
| `--daemon-port PORT` | `8080` | Wings API port. |
| `--sftp-port PORT` | `2022` | Wings SFTP port. |
| `--daemon-base PATH` | `/var/lib/pterodactyl/volumes` | Base directory for server files. |
| `--behind-proxy` | off | Mark the node behind a proxy; Wings SSL is disabled when set. |
| `--node-id ID` | none | Reuse an existing Panel node ID instead of creating a new node (useful to finish a retry). |

Environment variables are also supported for automation: `PANEL_URL`, `PANEL_API_KEY`, `NODE_NAME`, `NODE_FQDN`, `NODE_MEMORY`, `NODE_DISK`, `NODE_LOCATION_ID`, `ALLOCATION_IP`, `ALLOCATION_PORTS`, `CERT_EMAIL`, and `NODE_ID`.

## Notes and troubleshooting

- **Default HTTP node with an HTTPS Panel:** the console will be blocked as mixed content. Use a node domain with `--domain node.example.com` so Wings uses HTTPS.
- **Certificate fails:** confirm the node domain’s DNS A/AAAA record points to this VPS and port 80 is open, then rerun the same command. When Nginx already occupies port 80, the installer first tries an Nginx webroot ACME block and then automatically retries with Certbot standalone (briefly stopping and restarting Nginx, with renewal hooks saved), so no manual Nginx edits are needed. If both methods fail, port 80 is blocked externally — use `--cloudflare-token` for DNS-01 instead. If you created the node already, rerun with `--node-id <id>` or delete the node in the Panel and run again.
- **Partial failure / retry:** if node creation succeeded but a later step failed, rerun with `--node-id <created node id>` (and `--no-allocations` if allocations already exist) to finish configuring Wings without creating a duplicate node. Allocations are idempotent.
- **Wings failed to start:** check `journalctl -u wings -n 100 --no-pager` or `systemctl status wings`. If you see `listen tcp 0.0.0.0:8080: bind: address already in use`, another service on the VPS is using the daemon port; the installer now stops any old Wings service, detects an occupied daemon port, automatically picks the next free port, updates the Panel node's Daemon Port to match, and configures Wings on it (also allow the new port in any provider firewall). The other common causes are an HTTPS certificate missing at `/etc/letsencrypt/live/<fqdn>/` or Docker not running. If you see `invalid pool request: Pool overlaps with other one on this address space`, Wings' Docker subnet conflicts with another Docker network; the installer now automatically picks a free private subnet/gateway and writes `docker.network.interfaces.v4`/`v6` into `/etc/pterodactyl/config.yml` before starting Wings. On an older node rerun the installer with `--node-id <node>` (or edit the config, then `systemctl restart wings`).
- **Panel node page shows `Latest: 1.13.6` with Daemon Version / System Information / Total CPU Threads `Unavailable`:** The Panel server cannot reach Wings' `GET /api/system` API. Rerun the node installer on the node VPS with `--node-id <id>` and the correct `--domain`/`--scheme`/`--daemon-port` flags; it now updates the existing Panel node FQDN/scheme/settings to match, restarts Wings, and runs local + public API checks. Also make sure the node's provider firewall/security group allows inbound TCP `8080` (and `2022` for SFTP). From the **Panel server** test:
  ```bash
  curl -sS -o /dev/null -w '%{http_code}\n' https://node.example.com:8080/api/system
  ```
  A `401`/`403` (or `200`) means the node is reachable; `000`/timeout means DNS, firewall, or TLS/certificate is blocking the Panel→node connection. For HTTPS nodes, DNS for the node domain must point to the node VPS and port 80 must be open when Certbot issued the certificate.
- **Panel cannot reach Wings:** verify the node FQDN and scheme in the Panel match `/etc/pterodactyl/config.yml`, and that any provider firewall allows TCP `8080`. If the node is behind a proxy, pass `--behind-proxy`.
- **Allocations behind NAT:** the public IPv4 is used by default. For private/NAT setups pass `--allocation-ip <internal-ip>` (and configure port forwarding) or use the Panel admin area to add allocations.
- **Changing the node later:** edit settings in the Panel under **Admin → Nodes**; Wings fetches updated server configuration from the Panel automatically. If the node token or FQDN/scheme changes, rerun the `wings configure` command shown in the node's **Configuration** tab with `--override`.
