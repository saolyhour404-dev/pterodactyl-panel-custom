# Custom Mail / SMTP Configuration (including Gmail)

## Why the Panel showed the SMTP-only message

In the admin area, **Admin → Settings → Mail** only allows editing mail settings when the Panel is configured to use the SMTP mail driver. If your `.env` had `MAIL_MAILER=log`, the page showed:

> This interface is limited to instances using SMTP as the mail driver. Use `php artisan p:environment:mail` to update mail settings, or set `MAIL_DRIVER=smtp` in the environment file.

This fork's Panel installer now writes `MAIL_MAILER=smtp` by default, so the **Mail Configuration** page is enabled right after installation. The **Save Changes** and **Send Test Email** buttons are available and changes are stored in the database and reloaded by the queue worker.

If you have an older installation or edited `.env`, fix it on the Panel server:

```bash
cd /var/www/pterodactyl
sudo sed -i 's/^MAIL_MAILER=.*/MAIL_MAILER=smtp/' .env
# If there is no MAIL_MAILER line, or it is MAIL_DRIVER=log, set the active driver:
sudo grep -q '^MAIL_MAILER=' .env || echo 'MAIL_MAILER=smtp' | sudo tee -a .env
sudo -u www-data php8.3 artisan config:clear
sudo -u www-data php8.3 artisan queue:restart
```

Notes:

- Laravel reads `MAIL_MAILER` first and falls back to the old `MAIL_DRIVER` name. Setting only `MAIL_DRIVER=smtp` does not override an existing `MAIL_MAILER=log`. `php artisan p:environment:mail` in this fork now writes `MAIL_MAILER`.
- After changing `.env` manually, clear cached config (`config:clear`) and restart the queue worker (`queue:restart`). If you use `config:cache`, re-run `php artisan config:cache` after editing `.env`.

## Configure mail at Panel install time

The one-command installer defaults to `MAIL_MAILER=smtp` and accepts optional SMTP flags:

```bash
curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install.sh | sudo bash -s -- \
  --mail-host smtp.gmail.com \
  --mail-port 587 \
  --mail-encryption tls \
  --mail-username you@gmail.com \
  --mail-password 'your-16-char-gmail-app-password' \
  --mail-from-address you@gmail.com \
  --mail-from-name "My Game Panel"
```

Behavior when flags are omitted:

- If the administrator email ends with `@gmail.com` or `@googlemail.com`, the installer sets `MAIL_HOST=smtp.gmail.com`, `MAIL_PORT=587`, `MAIL_ENCRYPTION=tls`, and `MAIL_USERNAME` / `MAIL_FROM_ADDRESS` to the administrator email.
- Otherwise it uses `MAIL_HOST=smtp.example.com`, `MAIL_PORT=25`, `MAIL_ENCRYPTION=tls`, and `MAIL_FROM_ADDRESS` = administrator email.
- The SMTP password is left blank if not supplied; you can add it later in **Admin → Settings → Mail** or with `php artisan p:environment:mail`.
- `--mail-encryption` accepts `tls`, `ssl`, or `none`.

## Configure in the Admin area (after installation)

1. Sign in as a root administrator.
2. Open **Admin → Settings → Mail**.
3. Fill in:
   - **SMTP Host**: `smtp.gmail.com` for Gmail (or your mail provider's SMTP host).
   - **SMTP Port**: `587` for Gmail with TLS (or `465` with SSL).
   - **Encryption**: `TLS` for port 587 (or `SSL` for port 465).
   - **Username**: your full email address, e.g. `you@gmail.com`.
   - **Password**: your SMTP password / Gmail **App Password** (not your normal Google account password). Leave it blank to keep the previously saved password; enter `!e` to clear it.
   - **From Address**: the address emails should come from, e.g. `you@gmail.com` (it must be allowed by your SMTP provider).
   - **From Name**: the sender name, e.g. `My Game Panel`.
4. Click **Save Changes**. The Panel updates the settings and restarts the queue worker.
5. Click **Send Test Email**. A test message is sent to the root administrator's account email address.

The settings saved here are stored in the Panel database and override the matching `MAIL_*` values from `.env` while `MAIL_MAILER=smtp` is active.

## Gmail / Google Workspace SMTP example

Gmail requires an **App Password** when 2-Step Verification is enabled, and Google blocks normal account passwords for SMTP:

1. Enable 2-Step Verification on your Google Account.
2. Go to **Google Account → Security → 2-Step Verification → App passwords** (or search "App passwords" in your Google Account).
3. Create an app password (for example named "Pterodactyl Panel") and copy the 16-character code.
4. Use these values:

| Setting | Value |
| --- | --- |
| Mail driver | `smtp` (`MAIL_MAILER=smtp`) |
| SMTP host | `smtp.gmail.com` |
| SMTP port | `587` with TLS encryption (`tls`), or `465` with SSL (`ssl`) |
| Username | Your full Gmail address, e.g. `you@gmail.com` |
| Password | The 16-character Google App Password (spaces optional/removable) |
| From address | The same Gmail address, e.g. `you@gmail.com` |
| From name | Your panel name, e.g. `My Game Panel` |

Example using the CLI (`p:environment:mail`):

```bash
cd /var/www/pterodactyl
sudo -u www-data php8.3 artisan p:environment:mail \
  --driver=smtp \
  --host=smtp.gmail.com \
  --port=587 \
  --encryption=tls \
  --username=you@gmail.com \
  --password='your-16-char-app-password' \
  --email=you@gmail.com \
  --from='My Game Panel'
sudo -u www-data php8.3 artisan config:clear
sudo -u www-data php8.3 artisan queue:restart
```

Running `p:environment:mail` without options asks for each value interactively and writes `MAIL_MAILER`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_ENCRYPTION`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`, and `MAIL_FROM_NAME` to `.env`. After using `.env`-based changes, clear cached config and restart the queue worker. You can also use the Admin → Settings → Mail form instead — no `.env` edits are needed there once `MAIL_MAILER=smtp` is set.

## Important `.env` mail keys

```env
MAIL_MAILER=smtp
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_ENCRYPTION=tls
MAIL_USERNAME=you@gmail.com
MAIL_PASSWORD="your-app-password"
MAIL_FROM_ADDRESS=you@gmail.com
MAIL_FROM_NAME="My Game Panel"
```

- `MAIL_MAILER` is the active driver (`smtp` enables the admin Mail Configuration page). The legacy `MAIL_DRIVER` name is still accepted as a fallback, but `MAIL_MAILER` wins when both exist.
- `MAIL_ENCRYPTION` can be `tls`, `ssl`, or empty/`null` for none.
- Quote passwords/names containing spaces or special characters. After editing `.env`:
  ```bash
  cd /var/www/pterodactyl
  sudo -u www-data php8.3 artisan config:clear
  sudo -u www-data php8.3 artisan queue:restart
  ```
- Restart the queue worker (`pteroq.service`) whenever mail settings change; the Admin form does this automatically. You can also run `sudo systemctl restart pteroq`.

## Troubleshooting

- **Still seeing "This interface is limited to instances using SMTP..."**: `MAIL_MAILER` is not `smtp` (commonly still `log`). Set `MAIL_MAILER=smtp` in `.env` and run `php artisan config:clear`. Verify with:
  ```bash
  cd /var/www/pterodactyl
  sudo grep -E '^MAIL_(MAILER|DRIVER)=' .env
  ```
  `MAIL_MAILER=smtp` should be present; if both `MAIL_MAILER=log` and `MAIL_DRIVER=smtp` exist, `MAIL_MAILER` wins and must be changed to `smtp` (or removed).
- **Gmail "Username and Password not accepted" / 535 authentication failed**: Use a Google **App Password**, not your Google login password; confirm 2-Step Verification is on and the username is the full Gmail address. Remove spaces from the app password if copied with spaces.
- **Connection timeout / cannot connect to SMTP**: Ensure outbound TCP port `587` (TLS) or `465` (SSL) is open from the VPS firewall/provider security group.
- **Test email not received**: Check the admin account email address in **Admin → Users**, spam folders, and the Panel log at `/var/www/pterodactyl/storage/logs/laravel-YYYY-MM-DD.log`; also check `journalctl -u pteroq -n 50 --no-pager` and retry.
- **Sending from your own domain (e.g. `panel@yourdomain.com`)**: Set `MAIL_FROM_ADDRESS` to an address your SMTP provider allows, and configure SPF/DKIM in your domain DNS or use your provider's SMTP relay. For Gmail, the From address must be your Gmail address or a verified "Send mail as" alias.
- **Admin Save Changes succeeds but mail still uses old settings**: Restart the queue worker (`sudo systemctl restart pteroq`) and confirm the settings were saved under **Admin → Settings → Mail**.
