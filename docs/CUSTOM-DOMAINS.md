# Custom domains and SSL certificates

Each server has a **Custom Domains** page (**Server → Custom Domains**) where its owner (or a subuser with the `settings.domains` permission) can point custom hostnames at the server and manage HTTPS certificates.

## Adding a domain

Open **Custom Domains** in the server navigation and click **Add domain**. Enter a hostname such as `app.example.com` (schemes, paths and ports are stripped automatically; wildcards and IP addresses are rejected). The page then shows the DNS record to create:

* a **CNAME** record to the node hostname when the server's node uses a domain name, or
* an **A** record to the allocation IP when the node is addressed by IP.

It also shows the server's allocation address (`host:port`) that the domain should route to. Point the DNS record at the server (or at whichever reverse proxy forwards the domain to the node allocation) before issuing a certificate.

## Let's Encrypt certificates

Click **Issue SSL** to request a free Let's Encrypt certificate through ACME v2. Two validation methods are available:

* **HTTP-01 (web server)** — validates `http://<domain>/.well-known/acme-challenge/<token>`. The Panel serves challenge files at `/.well-known/acme-challenge/{token}` without authentication, so the domain must resolve to the Panel host on port 80 (for example through a proxy or DNS record) while the certificate is issued.
* **DNS-01 (Cloudflare)** — creates a temporary `_acme-challenge.<domain>` TXT record through the Cloudflare API, waits for DNS propagation, completes validation, and removes the record afterwards. Enter a Cloudflare API token with **Zone → DNS → Edit** permission for the domain's zone. The token is only used for that request and is not stored.

Successful issuance stores the certificate chain and private key encrypted in the Panel, along with the issuer, covered DNS names, SHA-256 fingerprint and expiry date. The certificate is renewed by issuing it again before the expiry date.

## Importing a certificate

Click **Import certificate** to install an existing certificate. Paste the PEM certificate (a full chain is supported) and the unencrypted PEM private key. The Panel verifies that:

* both values are valid PEM data,
* the private key matches the first certificate in the chain,
* the certificate is currently valid (not expired and not future-dated), and
* the certificate covers the domain (including single-label wildcard certificates such as `*.example.com`).

The imported certificate is marked **Imported SSL** and replaces any existing certificate for that domain.

## Using the certificate

Click **View certificate** on a domain card to open the stored PEM files (`fullchain.pem` and `privkey.pem`), ready to copy into your web server or reverse proxy configuration. **Remove certificate** deletes the stored certificate and key without removing the domain; deleting the domain removes both.

Certificates and private keys are encrypted at rest and are never included in the domain list API responses. The private key is only returned by the authenticated certificate endpoint, with `Cache-Control: no-store`, and only to users who can manage the server's custom domains.

## API

All endpoints require a normal Panel session or client API token and the server's `settings.domains` permission (server owners and root administrators always have it). The server is identified by its UUID or short identifier.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/domains/servers/{server}/domains` | List custom domains, DNS targets and certificate metadata. |
| `POST` | `/api/domains/servers/{server}/domains` | Add a domain (`domain`, optional `allocation_id`). |
| `DELETE` | `/api/domains/servers/{server}/domains/{domain}` | Delete a domain and its certificate. |
| `POST` | `/api/domains/servers/{server}/domains/{domain}/certificate/issue` | Issue a Let's Encrypt certificate (`method`: `http` or `cloudflare`; `dns_api_token` required for Cloudflare). |
| `POST` | `/api/domains/servers/{server}/domains/{domain}/certificate/import` | Import a certificate (`certificate`, `private_key`). |
| `GET` | `/api/domains/servers/{server}/domains/{domain}/certificate` | Download the stored certificate chain and private key. |
| `DELETE` | `/api/domains/servers/{server}/domains/{domain}/certificate` | Remove the stored certificate and key. |

## Configuration

The defaults work with Let's Encrypt production. Optional environment variables:

| Variable | Default | Description |
| --- | --- | --- |
| `PTERODACTYL_CUSTOM_DOMAINS_MAX_PER_SERVER` | `20` | Maximum custom domains per server (`0` disables the limit). |
| `PTERODACTYL_CUSTOM_DOMAINS_ACME_DIRECTORY` | `https://acme-v02.api.letsencrypt.org/directory` | ACME directory URL. Use `https://acme-staging-v02.api.letsencrypt.org/directory` for testing. |
| `PTERODACTYL_CUSTOM_DOMAINS_ACME_CONTACT` | unset | Optional contact email registered with the ACME account. |
| `PTERODACTYL_CUSTOM_DOMAINS_ACME_TIMEOUT` | `60` | Seconds to wait for ACME validation and order completion. |
| `PTERODACTYL_CUSTOM_DOMAINS_ACME_POLL_INTERVAL_MS` | `2000` | Delay between ACME status polls in milliseconds. |
| `PTERODACTYL_CUSTOM_DOMAINS_ACME_ACCOUNT_KEY` | `app/private/acme/account.key` | Path under `storage/` for the ACME account key. |
| `PTERODACTYL_CUSTOM_DOMAINS_DNS_TIMEOUT` | `60` | Seconds to wait for Cloudflare TXT record propagation. |
| `PTERODACTYL_CUSTOM_DOMAINS_DNS_POLL_INTERVAL_MS` | `2000` | Delay between DNS propagation checks in milliseconds. |

The ACME account key and HTTP-01 challenge files are stored under `storage/app/private/acme/` and should be writable by the Panel's web server user. Issuance requires outbound HTTPS access from the Panel to `acme-v02.api.letsencrypt.org`, `api.cloudflare.com` (for DNS-01), and `cloudflare-dns.com` (DNS propagation check).
