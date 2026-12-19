# GitHub push-to-deploy

The Panel can connect one or more GitHub repositories to a server. Every push to a configured branch downloads that commit from GitHub and copies its files into the server through Wings, so you can deploy a Laravel, PHP, Python, Node.js, Go, Java, static site, or any other project without uploading files by hand.

All built-in web app runtime eggs (Laravel, PHP, Python, Node.js, Static, Go, Java, and Full-Stack) react to the deployed files on their next start or restart: the start scripts reinstall changed dependencies, rebuild Go/Java/static projects, and run Composer/npm builds when needed. Keep **Restart after deploy** enabled on the connection to pick up changes automatically. You can also run commands manually from the interactive server console shell (for example `npm install puppeteer`, `composer require ...`, or `ls`).

Open the server's **GitHub** page in the Panel (**Server → GitHub**, also visible with `file.*` permission) to manage connections and see recent deployment runs.

## Requirements

* **Panel queue worker:** webhook-triggered, initial, and manual deployments are queued as background jobs on the `standard` queue. The Ubuntu installer creates `pteroq.service`, which runs `php artisan queue:work --queue=high,standard,low`. If deployments stay **Queued** forever, make sure a queue worker is running and `QUEUE_CONNECTION` is configured (Redis by default).
* **Public Panel URL:** GitHub must be able to reach `APP_URL/api/github/webhook/<key>` over HTTPS/HTTP. `APP_URL` should be the public URL of the Panel, not `localhost`.
* **Panel outbound access:** the Panel server needs HTTPS access to `api.github.com` and the archive download hosts GitHub redirects to.
* **PHP zip extension:** the Panel repacks the downloaded GitHub archive before uploading it to Wings; `php-zip` is installed by the Panel installers. Archives over 200 MB are rejected.
* **Wings:** the node must be online so the Panel can write and extract the temporary archive in the server's filesystem. The server can be online or offline while files are deployed.

## Connecting a repository

On **Server → GitHub** choose **Connect repository** (requires both `file.create` and `file.update` permissions, or server owner). Fill in:

| Field | Description |
| --- | --- |
| **GitHub repository** | `owner/repository`, `https://github.com/owner/repository`, or `git@github.com:owner/repository.git`. The repository is looked up on GitHub when you save. |
| **Branch** | Branch to deploy. Leave blank when creating to use the repository's default branch; when editing, leave blank to keep the current branch. |
| **Target folder** | Folder inside the server to copy files into. Leave blank for the server root, or use a relative path such as `backend` or `site/public`. Paths cannot contain `..`, backslashes, empty segments, or `.pterostack`/`.git` segments. |
| **GitHub access token (optional)** | Needed for private repositories and for automatic webhook creation. Stored encrypted with the Panel's `APP_KEY` and never returned by the API; the page only shows whether a token is saved. Leave blank when editing to keep an existing token, or use **Remove saved token** to delete it. |
| **Deploy on push** | When enabled, matching GitHub webhook pushes queue a deployment. When disabled, only **Deploy now** (and an initial deploy if chosen) runs. |
| **Restart after deploy** | Restart the server after the files are extracted. Restart failures are recorded on the run but do not mark the deployment itself failed. |
| **Deploy now** | Only when adding a repository: queue an initial deployment immediately after saving (enabled by default). |

### Token permissions

Fine-grained personal access tokens need repository access plus:

* **Contents: read** — required for private repositories and commit/archive downloads.
* **Webhooks: read and write** — needed for the Panel to create and manage the push webhook automatically.

Classic tokens need the `repo` scope for private repositories (or `public_repo` for public repositories) plus `admin:repo_hook` to create the webhook automatically. A token without webhook permission does not prevent the connection from being saved; the page shows a warning and the manual webhook details.

Public repositories can be connected without a token. The initial/manual deployments and archive downloads still call the GitHub REST API unauthenticated (subject to GitHub's unauthenticated rate limits), but the webhook must be added manually.

## Automatic and manual webhooks

When a token is saved, the Panel creates (or updates) a push webhook on the repository pointing at:

```
https://<panel-url>/api/github/webhook/<key>
```

Each connection has its own random webhook path, HMAC secret, and target branch/repository. When the repository or token is changed, the previous webhook is deleted on a best-effort basis and a new one is created. Deleting the connection also tries to delete its GitHub webhook.

If the Panel cannot create the webhook automatically (for example the token lacks webhook permission and GitHub returns 403), or if no token was provided, the connection card displays **Payload URL** and **Webhook secret** so you can add it in GitHub:

1. Open the repository on GitHub → **Settings → Webhooks → Add webhook**.
2. **Payload URL:** copy the payload URL shown on the page.
3. **Content type:** `application/json`.
4. **Secret:** copy the webhook secret shown on the page.
5. **Which events would you like to trigger this webhook?** choose **Just the push event**; keep **Active** checked and save.
6. GitHub sends a `ping` event immediately. The Panel answers `pong`, and you can also click **Deploy now** on the connection card to verify the deployment pipeline.

Webhook requests are accepted only when:

* the URL key matches a connection;
* the `X-Hub-Signature-256` header is a valid `HMAC-SHA256` of the raw request body using that connection's secret;
* the event is `push` (other events are acknowledged and ignored; `ping` returns `pong`);
* for push events, `repository.full_name` matches the connection repository (case-insensitive), `ref` equals `refs/heads/<branch>`, the push is not a branch deletion (`deleted: true` or an all-zero `after` SHA), and **Deploy on push** is enabled;
* the `X-GitHub-Delivery` id has not already been processed recently (duplicate deliveries within 10 minutes are ignored).

## What a deployment does

1. Queues a deployment run (`pending`) and dispatches `DeployGitHubRepositoryJob` on the `standard` queue.
2. Resolves the commit: webhook pushes use the `after` SHA from the payload (and `head_commit.message`/`pusher.name` for display); initial and manual deployments look up the latest commit on the configured branch through the GitHub API.
3. Downloads the repository zipball for that commit (using the saved token when present; 200 MB maximum).
4. Repacks the archive with the GitHub top-level directory removed and the configured target folder prefixed onto every entry. It skips `.git`, `.pterostack`, symbolic links, path traversal entries, and the server-root `.env` file so a deployed repository cannot overwrite the Panel-managed environment file or deploy tooling.
5. Uploads the repacked archive to the server root through Wings as a temporary `.pterostack-deploy-*.zip`, extracts it at `/`, and deletes the temporary archive.
6. Optionally requests a server restart through Wings.
7. Marks the run and connection status `success` or `failed`; errors are stored on the run and shown in the page's **Recent deployments** section and failure alert.

Deployments copy files into the target folder; they do **not** delete files that were removed from the repository. Remove old files from the server with the file manager or a cleanup task if needed. Root `.env` is never overwritten by a repository root `.env`; an `.env` inside an explicit target folder is deployed like any other file.

Each connection can be triggered manually with **Deploy now**, which always deploys the latest commit on the configured branch regardless of the **Deploy on push** setting. **Edit** changes the repository, branch, target folder, token, and options; **Disconnect** removes the connection, its stored token, and its webhook from GitHub, but leaves files already deployed to the server in place.

## API endpoints

The Panel page uses these authenticated endpoints (server owners or subusers with the listed file permission). Management endpoints require `file.create` and `file.update`; listing requires `file.read`, `file.create`, or `file.update`.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/github/servers/{server}/deployments` | List connections with their 10 most recent runs. |
| `POST` | `/api/github/servers/{server}/deployments` | Connect a repository; accepts `repository`, optional `branch`, `target_path`, `token`, `auto_deploy`, `auto_restart`, and `deploy_now`. |
| `POST` | `/api/github/servers/{server}/deployments/{deployment}` | Update a connection; accepts the same fields plus `remove_token`. |
| `POST` | `/api/github/servers/{server}/deployments/{deployment}/deploy` | Queue a manual deployment and return the run (`202`). |
| `DELETE` | `/api/github/servers/{server}/deployments/{deployment}` | Disconnect and delete the connection. |
| `POST` | `/api/github/webhook/{key}` | Stateless GitHub webhook endpoint; verified with the per-connection HMAC secret. |

Deployment status runs are stored in `github_deployment_runs` and connection state (encrypted token and webhook secret, last status, last deployed commit) in `github_deployments`.

## Troubleshooting

* **Connection saved, but no webhook on GitHub / warning about HTTP 403:** the token lacks webhook permission. Create a fine-grained token with **Webhooks: read and write** and edit the connection to replace the token, or add the webhook manually using the **Payload URL** and **Webhook secret** shown on the card.
* **Private repository returns 404 / "GitHub repository not found":** the token is missing, expired, or lacks **Contents: read** access to that repository. Public repositories work without a token.
* **Run stays Queued:** no queue worker is processing the `standard` queue. Check `systemctl status pteroq` (or your own worker) and make sure it runs with `--queue=high,standard,low`.
* **GitHub deliveries show failed/timeouts:** verify `APP_URL` is the public Panel URL reachable from GitHub, HTTPS is valid, and `POST /api/github/webhook/...` is not blocked by a proxy or firewall. Use GitHub's **Recent Deliveries** tab to inspect request/response details; `ping` should return `200 {"message":"pong"}`.
* **Pushes are ignored:** confirm the push is on the exact branch configured on the connection, the repository matches, **Deploy on push** is enabled, and the delivery is not a duplicate. Branch deletions, tag pushes, and pushes to other branches return `202` with an ignored message and do not queue a deployment.
* **Deployment fails with "did not contain any deployable files":** the repository/commit is empty or only contains skipped paths (`.git`, `.pterostack`, symlinks, or a root `.env`). Check the branch and target folder.
* **Deployment fails downloading the archive:** check Panel outbound connectivity to `api.github.com` and that the archive is under the 200 MB limit.
* **Deployment succeeded but the site still shows old code:** if the app caches configuration/assets or needs a restart, keep **Restart after deploy** enabled or trigger a restart; files are extracted in place and removals are not applied automatically.
* **Restart failed warning:** the files were deployed successfully, but the Wings power action failed (for example because the server was suspended or still installing). Start/restart the server manually after resolving the server state.

## Security notes

* Access tokens and webhook secrets are encrypted at rest with Laravel's `encrypted` cast (protected by `APP_KEY`). Tokens are hidden from API responses and never shown in the UI after saving; rotating `APP_KEY` without re-encrypting existing values will make stored tokens unreadable.
* Every webhook request is verified with `hash_equals` against `sha256=<hmac>` computed from the raw request body and that connection's secret. The webhook route is CSRF-exempt but has no session authentication and only queues deployment runs for its matching connection/branch after signature verification.
* Target paths are normalized and validated server-side; archive entries with absolute paths, `..` segments, null bytes, symlinks, `.git`, `.pterostack`, or a root `.env` are skipped.
* Connection management requires `file.create` and `file.update` permissions on that server. The connection card displays the webhook secret for manual setup to users who can view the GitHub page (`file.*`), so treat that page as part of server file access.
