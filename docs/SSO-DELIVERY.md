# SSO Server Delivery API (selling website integration)

This Panel includes an SSO/server-delivery API for your selling/billing website. Your website calls the Panel with an order (customer email, RAM, CPU, SSD/disk, egg, optional location), and the Panel automatically:

1. Finds or creates the Panel user for the customer.
2. Auto-detects a viable public node with enough available **RAM** and **disk/SSD** in the requested location (or any location), matching the egg's node tags.
3. Automatically picks a free allocation on that node and creates the server with the requested CPU limit and egg setup.
4. Returns the server details and a **single-use SSO login URL** that signs the customer into the Panel and redirects them straight to their server.

The Panel installer generates an SSO delivery Application API key and prints the endpoint URLs. The same values are saved root-only in `/root/pterodactyl-install-credentials.txt`.

## Authentication

All SSO delivery endpoints use the Panel Application API authentication:

```http
Authorization: Bearer ptla_your_sso_delivery_key
Accept: application/vnd.pterodactyl.v1+json
Content-Type: application/json
```

Use the **SSO delivery API key** printed by the Panel installer (`SSO delivery API key` in the final summary / credentials file). To create another key on an existing Panel server, run as root:

```bash
cd /var/www/pterodactyl
sudo -u www-data php8.3 artisan p:sso:key --memo="My selling website"
```

The command prints the key once (`ptla_...`). You can also create an Application API key in **Admin → Application API** with **Read & Write** on: Servers, Users, Nodes, Allocations, Locations, and Eggs.

Base URL examples below use `https://panel.example.com`; replace it with your Panel URL.

## 1. Check available resources, eggs, and locations

```http
GET /api/application/sso/resources
```

Example:

```bash
curl -sS https://panel.example.com/api/application/sso/resources \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json"
```

Response shape:

```json
{
  "object": "sso_resources",
  "attributes": {
    "panel_url": "https://panel.example.com",
    "cpu_note": "CPU is a per-server limit sent in the delivery request (percent; 100 = one full core). Node selection auto-detects a viable public node by available RAM, disk/SSD, location, and egg compatibility.",
    "nodes": [
      {
        "id": 1,
        "name": "Node 1",
        "location_id": 1,
        "location_short": "default",
        "fqdn": "node.example.com",
        "scheme": "https",
        "public": true,
        "maintenance_mode": false,
        "memory_total_mb": 8192,
        "memory_allocated_mb": 2048,
        "memory_available_mb": 6144,
        "disk_total_mb": 102400,
        "disk_allocated_mb": 20480,
        "disk_available_mb": 81920
      }
    ],
    "locations": [
      { "id": 1, "short": "default", "long": "Default Location" }
    ],
    "eggs": [
      {
        "id": 1,
        "uuid": "0d1f6f4d-9f78-4cf9-9d5a-6f7f4c9f4d6a",
        "name": "Paper",
        "author": "pterodactyl",
        "description": "Paper Minecraft server",
        "default_image": "ghcr.io/pterodactyl/yolks:java_21",
        "tags": ["minecraft"]
      }
    ],
    "egg_aliases": {
      "mysql": "MySQL (MariaDB 11.4)",
      "redis": "Redis 7",
      "python": "Python Web App",
      "api": "Python Web App",
      "node": "Node.js Web App",
      "laravel": "Laravel Web App",
      "php": "PHP Web App",
      "static": "Static Web App",
      "go": "Go Web App",
      "java": "Java Web App",
      "fullstack": "Full-Stack Web App (MySQL + Redis + Python/Laravel)",
      "web": "Full-Stack Web App (MySQL + Redis + Python/Laravel)"
    }
  }
}
```

Use the `eggs` list to map your product plans to an egg `id`, `uuid`, or exact `name`, and the `locations` list to optionally pin orders to a location. For the built-in web hosting eggs you can also pass a short alias as `egg`:

* databases/cache: `mysql` / `mariadb` / `database`, `redis`
* Python / API: `python`, `python-web`, `python-web-app`, `api`, `python-api`
* Node.js: `node`, `nodejs`, `node-web`, `node-web-app`, `nodejs-web-app`
* Laravel: `laravel`, `laravel-web`, `laravel-web-app`
* PHP: `php`, `php-web`, `php-web-app`, `wordpress`, `symfony`
* Static sites/SPAs: `static`, `static-web`, `static-web-app`, `static-site`, `html`, `site`, `spa`
* Go: `go`, `golang`, `go-web`, `go-web-app`, `golang-web-app`, `go-api`
* Java: `java`, `java-web`, `java-web-app`, `spring`, `spring-boot`
* Full stack web app: `fullstack`, `full-stack`, `full-stack-web-app`, `fullstack-web-app`, `webapp`, `web-app`, `web`

All aliases are returned in the `egg_aliases` map. See [WEB-APP-DEPLOYMENT.md](WEB-APP-DEPLOYMENT.md) for the web app eggs and their variables.

## 2. Deliver / provision a server

```http
POST /api/application/sso/deliver
```

Request body:

| Field | Required | Description |
| --- | --- | --- |
| `email` | Yes | Customer email. Existing Panel user is reused by email; a new user is created if none exists. |
| `ram` (alias `memory`) | Yes | Server memory limit in MB, e.g. `2048`. |
| `cpu` (alias `cpu_limit`) | No | CPU limit in percent; `100` = one full core, `200` = two cores. Default `100`. |
| `ssd` (alias `disk`) | Yes | Server disk/SSD limit in MB, e.g. `10240`. |
| `egg` (or `egg_id`) | Yes | Egg ID, egg UUID, exact egg name (for example `"Paper"` or `1`), or a built-in web app alias such as `"fullstack"`, `"web"`, `"laravel"`, `"python"`, `"api"`, `"node"`, `"php"`, `"static"`, `"go"`, `"java"`, `"mysql"`, or `"redis"`. |
| `location` / `location_id` | No | Restrict auto-selection to one location ID. |
| `locations` | No | Array of location IDs to allow. |
| `name` | No | Server name shown in the Panel. Defaults to `"<Egg name> Server"`. |
| `description` | No | Server description. |
| `external_id` | No | Your billing/order ID. Idempotency key: repeating the request with the same `external_id` and email returns the existing server and a new SSO link instead of creating a duplicate. |
| `username`, `first_name`, `last_name` | No | Used when creating a new Panel user. A valid unique username is generated from the email if omitted. |
| `environment` | No | Egg variable overrides, e.g. `{"SERVER_JARFILE":"server.jar"}`. Missing variables use the egg's defaults. |
| `docker_image` | No | Docker image override. Defaults to the first image configured on the egg. |
| `startup` | No | Startup command override. Defaults to the egg's startup command. |
| `start_on_completion` | No | Boolean; start the server after installation. Default `false`. |
| `skip_scripts` | No | Boolean; skip the egg install script. Default `false`. |
| `feature_limits` | No | Optional `{ "databases": 0, "allocations": 0, "backups": 0 }`. |
| `dedicated_ip` | No | Boolean passed to auto-deployment (default `false`). |
| `port_range` | No | Optional array of port/ranges for auto-deployment, e.g. `["25565", "25570-25600"]`. |
| `redirect` | No | Relative Panel path to open after SSO login. Defaults to the new server page (`/server/<identifier>`). |

Example request:

```bash
curl -sS -X POST https://panel.example.com/api/application/sso/deliver \
  -H "Authorization: Bearer ptla_your_sso_delivery_key" \
  -H "Accept: application/vnd.pterodactyl.v1+json" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "customer@gmail.com",
    "name": "Customer Survival Server",
    "ram": 2048,
    "cpu": 150,
    "ssd": 10240,
    "egg": "Paper",
    "external_id": "order-10482",
    "start_on_completion": true
  }'
```

Successful response (`201 Created` for a new server; `200 OK` when an existing `external_id` is returned):

```json
{
  "object": "sso_delivery",
  "attributes": {
    "created": true,
    "panel_url": "https://panel.example.com",
    "sso_url": "https://panel.example.com/auth/sso/abc123...",
    "sso_expires_at": "2026-12-18T15:42:10+00:00",
    "user": {
      "id": 2,
      "uuid": "0d1f6f4d-9f78-4cf9-9d5a-6f7f4c9f4d6a",
      "email": "customer@gmail.com",
      "username": "customer"
    },
    "server": {
      "id": 5,
      "uuid": "4fcb1f44-0f90-4a1a-a8bf-7cc8a14d0f26",
      "identifier": "4fcb1f44",
      "name": "Customer Survival Server",
      "status": "installing",
      "external_id": "order-10482",
      "node": {
        "id": 1,
        "name": "Node 1",
        "location_id": 1,
        "fqdn": "node.example.com"
      },
      "allocation": {
        "ip": "203.0.113.10",
        "alias": null,
        "port": 25565,
        "address": "203.0.113.10:25565"
      },
      "egg": { "id": 1, "name": "Paper" },
      "limits": { "memory": 2048, "cpu": 150, "disk": 10240, "swap": 0, "io": 500 },
      "feature_limits": { "databases": 0, "allocations": 0, "backups": 0 },
      "created_at": "2026-12-18T15:32:10+00:00"
    }
  }
}
```

Redirect the customer's browser after checkout to `attributes.sso_url` (or put it in your order-complete page / email button) to log them into the Panel and open their server without typing a password.

## 3. Create an SSO login link for an existing customer/server

```http
POST /api/application/sso/login
```

Request body:

```json
{
  "email": "customer@gmail.com",
  "server": "4fcb1f44"
}
```

- `email` (required): Existing Panel user email.
- `server` (optional): Server ID, UUID, or 8-character short identifier. If supplied, the customer must own or have access to the server; the default redirect becomes `/server/<identifier>`. If omitted, login goes to the Panel dashboard.
- `redirect` (optional): Relative Panel path to open after login.

Response:

```json
{
  "object": "sso_login",
  "attributes": {
    "url": "https://panel.example.com/auth/sso/...",
    "expires_at": "2026-12-18T15:42:10+00:00"
  }
}
```

## How SSO links work

- `GET /auth/sso/{token}` consumes a single-use login token from the Panel cache and signs the matching user into a normal browser session, then redirects to the server page or `redirect` path.
- Links expire after **10 minutes** and can only be used once.
- Because the link is created by a trusted server-side API key, it signs the user in directly without a password or 2FA prompt. Keep your SSO delivery API key secret and only call the Panel API from your backend server; never put the key in browser JavaScript.
- Ensure the Panel has a correct `APP_URL` and HTTPS in production. Relative `redirect` values only (paths starting with `/`, not `//`).
- To revoke access, delete the SSO API key under **Admin → Application API**.

## Example selling-website flow

1. Customer buys a plan on your website (for example 2 GB RAM, 150% CPU, 10 GB SSD, Paper egg).
2. Your backend sends `POST /api/application/sso/deliver` with the customer email, order ID as `external_id`, `ram`, `cpu`, `ssd`, and `egg`.
3. Panel auto-detects a node with enough available RAM/disk, compatible egg tags, and a free allocation, then creates the user/server and starts installation.
4. Store the returned `server.identifier`, `server.uuid`, `server.allocation`, and `user` on the order.
5. Redirect the customer to `sso_url` (or show a "Open Server" button that calls `/sso/login` later) so they access the Panel and their server without a separate password.
6. If your website retries after a timeout, resend the same `external_id` and email to get the existing server and a fresh SSO link instead of creating a duplicate.

## Auto-detection and troubleshooting

- **Node selection:** Pterodactyl nodes track allocatable RAM and disk (including overallocation percentages). CPU is stored per server as a CPU limit (`cpu` percent) rather than as node capacity, so your selling site chooses CPU per plan and the Panel applies it. The panel selects a public node with enough free memory/disk, matching the egg's tags, inside the requested location(s), and picks an unassigned allocation.
- **`NoViableNodeException` / 400:** No online/public node has enough free RAM/disk for this request and egg in the selected location. Add capacity, a node, or remove the location filter.
- **`NoViableAllocationException` / 400:** No free allocation exists on viable nodes. Add allocations to the node (or install a node with the node installer which creates `25565-25600` by default).
- **Egg not found / 422:** Use the numeric `eggs[].id`, `eggs[].uuid`, exact name from `/sso/resources`, or one of the built-in web app aliases (`mysql`, `redis`, `python`, `api`, `node`, `laravel`, `php`, `wordpress`, `static`, `site`, `go`, `golang`, `java`, `spring`, `fullstack`, `web`).
- **401 / 403:** Wrong API key or the key lacks read/write permissions. Use the SSO delivery API key generated by the installer or create a key with Servers, Users, Nodes, Allocations, Locations, and Eggs Read & Write. Keep the key server-side only; it is not needed in the customer's browser because the API returns the one-time `sso_url`.
- **Server creation fails connecting to Wings:** The Panel could not reach the Wings daemon on the selected node. Verify the node is installed and running (`systemctl status wings` on the node), the node FQDN/scheme matches, and port `8080` is reachable.
- **Customer email:** New users are created in the Panel and the normal account-created email is queued if mail is configured. Configure SMTP with [MAIL-CONFIGURATION.md](MAIL-CONFIGURATION.md) to send those emails.

## Deploying a web app, API, or static site

The Panel seeds web app eggs for MySQL (MariaDB 11.4), Redis 7, Python, Node.js, Laravel, PHP, Static sites, Go, Java, and a one-click Full-Stack Web App. Deliver the all-in-one option with `"egg": "fullstack"` or `"egg": "web"` (2 GB RAM and 5 GB disk recommended) and `"start_on_completion": true`; the returned `attributes.server.allocation.address` is the URL host:port of the new web app, and `/api/health` returns the Python backend health response. Override egg variables through `environment`, for example `{"STACK":"laravel","LARAVEL_REPO":"https://github.com/you/app","APP_URL":"https://app.example.com"}`, or use `{"STACK":"node","NODE_REPO":"https://github.com/you/node-app"}` for an all-in-one Node.js 24 + MySQL + Redis server.

Standalone options:

* **Web app:** `"egg": "laravel"`, `"egg": "node"`, `"egg": "php"`, or `"egg": "python"`
* **API:** `"egg": "api"` (Python FastAPI), `"egg": "python"`, `"egg": "node"`, `"egg": "php"`, `"egg": "go"`, or `"egg": "java"`/`"egg": "spring"`
* **Static site / SPA:** `"egg": "static"` (optional `{"GIT_REPO":"https://github.com/you/site","SPA_FALLBACK":"1","WEB_ROOT":"dist"}`)
* **Databases/cache add-ons:** `"egg": "mysql"` and `"egg": "redis"`

All web app runtime eggs support live console shell commands, Git deployment from `GIT_REPO`/`GIT_BRANCH`, `AUTO_UPDATE`, and GitHub push-to-deploy. See [WEB-APP-DEPLOYMENT.md](WEB-APP-DEPLOYMENT.md) for all stacks, variables, aliases, and separate-egg setups.
