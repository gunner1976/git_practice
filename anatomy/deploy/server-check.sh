#!/usr/bin/env bash
# Read-only look at the server before installing the Anatomy Explorer. Changes nothing.
#
#   curl -fsSL https://raw.githubusercontent.com/gunner1976/git_practice/claude/gaussian-splat-body-viewer-ksbgzs/anatomy/deploy/server-check.sh | bash
#
# It reports: memory and what is using it, disk space, what answers on ports 80/443 (nginx, Caddy, Docker, other),
# whether the site name already has a config, and whether the name resolves to this machine.
set -uo pipefail
DOMAIN="${DOMAIN:-anatomy.gunninginc.click}"
WEB_ROOT="${WEB_ROOT:-/var/www/anatomy}"
h(){ printf '\n== %s ==\n' "$*"; }

h "system"
( . /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-unknown OS}" ); echo "kernel $(uname -r), $(nproc) cores, up since $(uptime -s 2>/dev/null)"

h "memory"
free -h
echo "top processes by memory:"
ps -eo rss,comm --sort=-rss | head -6 | awk 'NR==1{print "   MB  process"; next} {printf "%5d  %s\n", $1/1024, $2}'
kills=$( (journalctl -k --since "-7 days" 2>/dev/null || dmesg 2>/dev/null) | grep -ci "out of memory" )
echo "out-of-memory kills in the kernel log (7 days): ${kills:-0}"

h "disk"
df -h / /var 2>/dev/null | awk '!seen[$0]++'

h "ports 80 / 443"
ss -ltnpH 2>/dev/null | awk '$4 ~ /:(80|443)$/ {print $4, $NF}' | sort -u
for s in nginx caddy apache2 docker; do st=$(systemctl is-active "$s" 2>/dev/null); printf '%-8s %s\n' "$s" "${st:-absent}"; done
if command -v docker >/dev/null; then
  echo "containers publishing 80/443:"
  docker ps --format '   {{.Names}}  ({{.Image}})  {{.Ports}}' 2>/dev/null | grep -E ':(80|443)->' || echo "   none"
fi

h "existing configuration for $DOMAIN"
found=0
for f in /etc/caddy/Caddyfile /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*; do
  [ -f "$f" ] && grep -l "$DOMAIN" "$f" 2>/dev/null && found=1
done
[ $found = 0 ] && echo "none"
[ -d "$WEB_ROOT" ] && echo "$WEB_ROOT exists ($(du -sh "$WEB_ROOT" 2>/dev/null | cut -f1))" || echo "$WEB_ROOT does not exist yet"

h "name resolution"
mine=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
dns=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}')
echo "$DOMAIN -> ${dns:-does not resolve}; this machine: ${mine:-unknown}"
[ -n "$dns" ] && [ "$dns" = "$mine" ] && echo "ok: the name points here" || echo "note: the name does not point at this machine's address (fine if a proxy or floating IP sits in front)"

h "tools"
for t in git curl certbot; do printf '%-8s %s\n' "$t" "$(command -v "$t" || echo missing)"; done
echo
echo "Nothing was changed."
