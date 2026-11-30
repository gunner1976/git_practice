# Deploying the Anatomy Explorer to gunninginc.click

The app is a static bundle (`anatomy/web/dist`: HTML, JS, Meshopt glTF, WebP,
EXR). It has no backend and is relocatable, so it runs unchanged at
`https://gunninginc.click/anatomy/` or `https://anatomy.gunninginc.click/`
(the wildcard DNS for `*.gunninginc.click` already resolves to the same
server). Total size is about 110 MB, dominated by the organ-system files that
load on demand (skeleton first, 16 MB).

## Chosen path: the Hetzner server, at anatomy.gunninginc.click

Nothing is built on the server. The app shell (HTML, JS, CSS, environment
maps; 2 MB) is committed in `anatomy/site`, the models in
`anatomy/web/public`, and the installer only fetches those files and tells the
running web server about them. It needs git and a few megabytes of memory: no
Node, no npm.

First, look (read-only, changes nothing). As root on the server:

```
curl -fsSL https://raw.githubusercontent.com/gunner1976/git_practice/claude/gaussian-splat-body-viewer-ksbgzs/anatomy/deploy/server-check.sh | bash
```

It prints memory and what is using it, disk space, what answers on ports
80/443 (nginx, Caddy, a container, something else), whether the name already
has a config, and whether the name resolves to the machine.

Then install:

```
curl -fsSL https://raw.githubusercontent.com/gunner1976/git_practice/claude/gaussian-splat-body-viewer-ksbgzs/anatomy/deploy/server-install.sh | bash
```

`deploy/server-install.sh` fetches `anatomy/site`, `anatomy/web/public` and
`anatomy/deploy` of this branch into `/opt/anatomy-src` (shallow, sparse),
lays them out in `/var/www/anatomy` (swapped in one step, with the commit in
`version.txt`), opens 80/443 in ufw if it is active, and configures whatever
serves the site already:

- Caddy under systemd: a site block appended to `/etc/caddy/Caddyfile`
  (automatic HTTPS). The file is backed up first and restored if Caddy
  rejects the result.
- nginx under systemd: `sites-available/anatomy.conf`, enabled only if
  `nginx -t` passes, then a certificate from certbot.
- nothing on 80/443: installs nginx and certbot, then as above.
- anything else on 80/443 (for example a container): left alone; the files
  are ready in `/var/www/anatomy` and the script says what to point at them.

Re-run the same command to update after a push. Overrides: `DOMAIN`, `BRANCH`,
`WEB_ROOT`, `CERT_EMAIL` (address for Let's Encrypt expiry notices with nginx;
by default it registers without one), `SKIP_WEBSERVER=1` (files only).

To undo: delete `/var/www/anatomy` and `/opt/anatomy-src`, and remove the
`anatomy.gunninginc.click` block from the Caddyfile (or
`/etc/nginx/sites-enabled/anatomy.conf`), then reload the web server.

### Keeping `anatomy/site` current

After changing anything under `anatomy/web/src`, run `npm run build:site` in
`anatomy/web` and commit `anatomy/site` with the change. The server serves
what is committed there, not what a build would produce.

Other paths kept in `deploy/` for reference:

| Path | When | What to run |
|---|---|---|
| **Server over SSH** (`deploy/rsync-to-server.sh`) | gunninginc.click is served by your own box (the domain's IP is a Hetzner server, like the sovereign-fund VPS) | `DEPLOY_HOST=gunninginc.click DEPLOY_USER=<ssh user> DEPLOY_DEST=/var/www/anatomy anatomy/deploy/rsync-to-server.sh`, then add `deploy/nginx-anatomy.conf` (or `deploy/Caddyfile-anatomy`) to the web server and reload it |
| **Vercel** (`deploy/vercel.json`) | you want it next to the SRDE knowledge app on Vercel | import this repo as a Vercel project with root `anatomy/web` (or copy `vercel.json` to the repo root), then add `anatomy.gunninginc.click` as the project domain and create the CNAME Vercel shows |
| **GitHub Pages** (`.github/workflows/deploy-anatomy.yml`) | zero-infrastructure fallback | enable Pages (Settings → Pages → Source: GitHub Actions); the workflow publishes on every push to `anatomy/web`; set repository variable `PAGES_CUSTOM_DOMAIN=anatomy.gunninginc.click` and a CNAME DNS record to `gunner1976.github.io` for the custom domain |

Checklist after any of them: open the URL, the status line should reach
"432,196 triangles in 1 systems" within a few seconds on desktop; the glTF
files must be served with `Content-Type: model/gltf-binary` (the snippets set
it). Model file names are not versioned, so keep their cache lifetime short
(the installer uses one hour) or updates will not reach returning visitors.

The derived assets are CC-BY-SA 4.0 (Z-Anatomy / BodyParts3D); the About panel
in the app carries the required attribution.
