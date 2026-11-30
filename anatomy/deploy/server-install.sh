#!/usr/bin/env bash
# One-shot, idempotent install of the Anatomy Explorer on the server that hosts gunninginc.click.
# Nothing is built on the server: the app shell is committed in anatomy/site and the models in
# anatomy/web/public, so this only fetches files and tells the web server about them. No Node, no npm,
# a few megabytes of memory. Run ON THE SERVER as root:
#
#   curl -fsSL https://raw.githubusercontent.com/gunner1976/git_practice/claude/gaussian-splat-body-viewer-ksbgzs/anatomy/deploy/server-install.sh | bash
#
# (Look before you leap: server-check.sh in this directory reports what is running and changes nothing.)
#
# What it does:
#   1. installs git if it is missing (Debian/Ubuntu); nothing else
#   2. fetches anatomy/site, anatomy/web/public and anatomy/deploy of this branch into /opt/anatomy-src
#      (shallow, sparse) and lays them out in /var/www/anatomy, swapping the directory in one step
#   3. serves it at https://anatomy.gunninginc.click with the web server that is already running:
#        - Caddy (systemd): appends a site block to /etc/caddy/Caddyfile (automatic HTTPS)
#        - nginx (systemd): writes sites-available/anatomy.conf, enables it, gets a certificate with certbot
#        - nothing on :80/:443: installs nginx + certbot and proceeds as for nginx
#        - anything else on :80/:443 (for example a container): leaves it alone and prints what to add
#   4. opens 80/443 in ufw if ufw is active
# Re-running updates the files and reloads. Environment overrides:
#   DOMAIN, BRANCH, REPO, SRC_DIR, WEB_ROOT
#   CERT_EMAIL        address for Let's Encrypt expiry notices (nginx only; default: register without one)
#   SKIP_WEBSERVER=1  only fetch and lay out the files
set -euo pipefail
DOMAIN="${DOMAIN:-anatomy.gunninginc.click}"
BRANCH="${BRANCH:-claude/gaussian-splat-body-viewer-ksbgzs}"
REPO="${REPO:-https://github.com/gunner1976/git_practice.git}"
SRC_DIR="${SRC_DIR:-/opt/anatomy-src}"
WEB_ROOT="${WEB_ROOT:-/var/www/anatomy}"
CERT_EMAIL="${CERT_EMAIL:-}"
SKIP_WEBSERVER="${SKIP_WEBSERVER:-0}"
log(){ echo "[anatomy] $*"; }
if [ "$SKIP_WEBSERVER" != 1 ] && [ "$(id -u)" != 0 ]; then echo "run as root (or with sudo)"; exit 1; fi

# 1. prerequisites: git only
if ! command -v git >/dev/null; then
  log "installing git"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq && apt-get install -y -qq git ca-certificates >/dev/null
fi

# 2. files
PATHS="anatomy/site anatomy/web/public anatomy/deploy"
if [ -d "$SRC_DIR/.git" ]; then
  git -C "$SRC_DIR" sparse-checkout set $PATHS
  git -C "$SRC_DIR" fetch -q --depth 1 origin "$BRANCH"
  git -C "$SRC_DIR" checkout -q -B deployed FETCH_HEAD
else
  mkdir -p "$(dirname "$SRC_DIR")"
  git clone -q --depth 1 --filter=blob:none --sparse --branch "$BRANCH" "$REPO" "$SRC_DIR"
  git -C "$SRC_DIR" sparse-checkout set $PATHS
fi
REV="$(git -C "$SRC_DIR" rev-parse --short HEAD)"
[ -f "$SRC_DIR/anatomy/site/index.html" ] || { log "anatomy/site is missing from $BRANCH@$REV: nothing to serve"; exit 1; }
[ -f "$SRC_DIR/anatomy/web/public/assets/manifest.json" ] || { log "the model files are missing from $BRANCH@$REV"; exit 1; }
STAGE="$WEB_ROOT.new"
rm -rf "$STAGE" && mkdir -p "$STAGE"
cp -a "$SRC_DIR/anatomy/site/." "$STAGE/"
cp -a "$SRC_DIR/anatomy/web/public/." "$STAGE/"
echo "$REV" > "$STAGE/version.txt"
chown -R www-data:www-data "$STAGE" 2>/dev/null || true
chmod -R a+rX "$STAGE"
rm -rf "$WEB_ROOT.old"
[ -d "$WEB_ROOT" ] && mv "$WEB_ROOT" "$WEB_ROOT.old"
mv "$STAGE" "$WEB_ROOT"
rm -rf "$WEB_ROOT.old"
log "version $REV in $WEB_ROOT ($(du -sh "$WEB_ROOT" | cut -f1))"
if [ "$SKIP_WEBSERVER" = 1 ]; then log "files only, as asked"; exit 0; fi

# 3. web server
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; log "ufw: 80/443 allowed"
fi
have_caddy=0; have_nginx=0
systemctl is-active --quiet caddy 2>/dev/null && have_caddy=1
systemctl is-active --quiet nginx 2>/dev/null && have_nginx=1
if [ $have_caddy = 1 ]; then
  CF=/etc/caddy/Caddyfile
  if ! grep -q "^$DOMAIN" "$CF"; then
    cp -a "$CF" "$CF.before-anatomy"
    cat >> "$CF" <<CADDY

$DOMAIN {
    root * $WEB_ROOT
    file_server
    encode zstd gzip
    @models path *.glb *.webp
    header @models Cache-Control "public, max-age=3600"
}
CADDY
    if ! caddy validate --config "$CF" --adapter caddyfile >/dev/null 2>&1; then
      cp -a "$CF.before-anatomy" "$CF"
      log "caddy rejected the new site block; $CF was restored unchanged. Add the block from anatomy/deploy/Caddyfile-anatomy by hand."; exit 1
    fi
  fi
  systemctl reload caddy
  log "caddy: $DOMAIN configured (automatic HTTPS; the first request may take a few seconds while the certificate is issued)"
else
  if [ $have_nginx = 0 ]; then
    if ss -ltn | grep -qE ':(80|443) '; then
      log "something other than nginx or Caddy answers on 80/443 (a container?). It was left alone."
      log "The files are ready in $WEB_ROOT: point a static site for $DOMAIN at that directory (see $SRC_DIR/anatomy/deploy/)."
      exit 0
    fi
    log "installing nginx + certbot"
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq && apt-get install -y -qq nginx certbot python3-certbot-nginx >/dev/null
    systemctl enable --now nginx
  fi
  cat > /etc/nginx/sites-available/anatomy.conf <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    root $WEB_ROOT;
    index index.html;
    types { text/html html; text/css css; application/javascript js; application/json json; model/gltf-binary glb; application/wasm wasm; image/webp webp; image/png png; image/svg+xml svg; text/plain txt; }
    location / { try_files \$uri \$uri/ /index.html; }
    location ~* \.(glb|webp|wasm)$ { expires 1h; add_header Cache-Control "public"; }
    location ~* \.(js|css)$ { expires 7d; add_header Cache-Control "public"; }
    gzip on; gzip_types application/javascript text/css application/json image/svg+xml;
}
NGINX
  ln -sf /etc/nginx/sites-available/anatomy.conf /etc/nginx/sites-enabled/anatomy.conf
  if ! nginx -t 2>/dev/null; then
    rm -f /etc/nginx/sites-enabled/anatomy.conf
    log "nginx rejected the new site; it was disabled again and nginx was not reloaded. Run 'nginx -t' to see why."; exit 1
  fi
  systemctl reload nginx
  if command -v certbot >/dev/null || apt-get install -y -qq certbot python3-certbot-nginx >/dev/null; then
    if [ -n "$CERT_EMAIL" ]; then who="-m $CERT_EMAIL"; else who="--register-unsafely-without-email"; fi
    certbot --nginx -n --agree-tos $who -d "$DOMAIN" --redirect || log "certbot failed; the site is up on http://$DOMAIN. Retry: certbot --nginx -d $DOMAIN"
  fi
  log "nginx: $DOMAIN configured"
fi
log "done: https://$DOMAIN"
