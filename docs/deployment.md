# Install on Debian ARM64

Run host commands manually in Bash as a regular SSH user with sudo.
Replace `debugstube` with your SSH alias. Check the current HTTPS site,
Basic Auth rules and Actual port first. Expect arm64, a free port 3080
and a working Actual instance. Install any missing Git, curl, gzip, tar,
OpenSSH client and CA certificates. Use the existing fnm installation.

```bash
dpkg --print-architecture
ss -ltn 'sport = :3080'
sudo apache2ctl -S
sudo apache2ctl -M
curl -fsS http://127.0.0.1:5006/ -o /dev/null
```

## First installation only

Check that the following paths are unused. The empty configuration file
creation would erase an existing configuration. Leave Actual's own runtime
and data untouched.

```bash
sudo useradd --system --user-group --home-dir /srv/actualdashboard/data --no-create-home --shell /usr/sbin/nologin actualdashboard
sudo install -d -m 755 /srv/actualdashboard{,/releases}
sudo install -d -m 700 -o actualdashboard -g actualdashboard /srv/actualdashboard/data
sudo install -d -m 700 -o "$(id -un)" -g "$(id -gn)" /srv/actualdashboard/npm-cache
sudo install -m 600 /dev/null /srv/actualdashboard/config.env
sudoedit /srv/actualdashboard/config.env
```

Use systemd EnvironmentFile syntax. Replace placeholders privately with
the verified Sync ID and Actual server password. Loopback bypasses Apache.
See the [variable list](../README.md#run-locally-with-actual-budget)
for optional account and budget encryption settings.

```ini
ACTUAL_SERVER_URL=http://127.0.0.1:5006
ACTUAL_DATA_DIR=/srv/actualdashboard/data
ACTUAL_SYNC_ID=replace-me
ACTUAL_PASSWORD='replace-me'
```

Copy a dedicated Node 26 runtime on ARM64.

```bash
(
  set -eu
  fnm install 26
  executable=$(fnm --log-level quiet exec --using=26 -- node -p 'process.execPath')
  source_dir=$(dirname "$(dirname "$(readlink -f "$executable")")")
  test "$("$source_dir/bin/node" -p 'process.versions.node.split(".")[0]')" = 26
  test -x "$source_dir/bin/npm"
  target=/srv/actualdashboard/runtime
  test ! -e "$target" && test ! -L "$target" || exit 1
  sudo cp -aT "$source_dir" "$target"
  sudo chown -R root:root "$target"
  sudo chmod -R u+rwX,go+rX,go-w "$target"
  PATH="$target/bin:$PATH" "$target/bin/npm" --version
)
```

Use `sudoedit /etc/systemd/system/actualdashboard.service` for this unit.

```ini
[Unit]
Description=Actual account dashboard
After=network.target actualbudget.service

[Service]
User=actualdashboard
Group=actualdashboard
WorkingDirectory=/srv/actualdashboard/app
EnvironmentFile=/srv/actualdashboard/config.env
ExecStart=/srv/actualdashboard/runtime/bin/node /srv/actualdashboard/app/server.js
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/srv/actualdashboard/data
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

From WSL copy the reviewed updater with
`scp scripts/update_actualdashboard.sh debugstube:`.
On the host install it and enable the unit.

```bash
sudo install -o root -g root -m 755 "$HOME/update_actualdashboard.sh" /srv/update_actualdashboard.sh
sudo systemctl daemon-reload
sudo systemctl enable actualdashboard.service
```

Follow the [release steps](updates.md) through local activation before editing Apache.

## Apache HTTPS site

Back up the active site file outside the enabled directories. Check that
proxy, proxy_http, alias, auth_basic and authn_file are enabled.
**Anyone authorized for the dashboard can read every account without
an Actual login.** Share the existing Basic Auth rule only if every user
should have that access. Otherwise restrict dashboard access to named
users before exposing it. Check for overriding Location rules.

Keep TLS and existing headers. This example shows the existing root
authentication and catch-all once, with the new routes in between.
Confirm the password file and realm match the live site.

```apache
<Location />
    AuthType Basic
    AuthName "Actual Budget"
    AuthBasicProvider file
    AuthUserFile /etc/apache2/auth/actualbudget.htpasswd
    Require valid-user
</Location>

ProxyPassMatch "^/custom$" "!"
RedirectMatch 302 "^/custom$" "/custom/"
ProxyPass        /custom/ http://127.0.0.1:3080/custom/
ProxyPassReverse /custom/ http://127.0.0.1:3080/custom/

ProxyPass        / http://127.0.0.1:5006/
ProxyPassReverse / http://127.0.0.1:5006/
```

Run `sudo apache2ctl configtest && sudo systemctl reload apache2`.
Restore the backup and repeat the check and reload if verification fails.

## Verification

From outside the host use the real origin without credentials.
Expect 401 for every request. Restore the previous site immediately
if any protected resource is accessible.

```bash
origin=https://actual.example.com
for path in '' dashboard.css dashboard.js monthly-balances.js chart.umd.min.js api/report; do
  curl -q -sS -o /dev/null -w "%{http_code} $path\n" "$origin/custom/$path"
done
curl -q -sS -o /dev/null -w '%{http_code}\n' -H 'Content-Type: application/json' \
  -d '{"accountIds":[]}' "$origin/custom/api/report"
```

Authenticate and open `/custom`. Confirm redirection to `/custom/`,
styles and scripts, then select an account and compare a known day
with Actual. Check HTTP 200 and `Cache-Control: no-store` on report
responses in browser developer tools. Keep responses private.
Confirm that `/` still opens Actual and that login and normal sync work.
On the host verify `ss -ltn 'sport = :3080'` shows only 127.0.0.1.
