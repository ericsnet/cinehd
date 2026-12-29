#!/usr/bin/env bash
set -euo pipefail
cd /home/eric/proxyhd
rsync -az --delete \
  --exclude node_modules \
  --exclude .next \
  --exclude .env \
  --exclude '*.tsbuildinfo' \
  --exclude proxyhd.pid \
  --exclude proxyhd.log \
  ./ ericsf@192.168.1.250:/home/ericsf/proxyhd/
ssh -o BatchMode=yes ericsf@192.168.1.250 'bash -s' <<'REMOTE'
set -euo pipefail
cd /home/ericsf/proxyhd
KEEP_DIR=/srv/webproxy-data/data/proxyhd/static-history
mkdir -p "$KEEP_DIR"
if [ -d .next/standalone/.next/static ]; then
  cp -rn .next/standalone/.next/static/. "$KEEP_DIR"/ 2>/dev/null || true
fi
LOG_DIR="$(mktemp -d)"
trap 'rm -rf "$LOG_DIR"' EXIT
rm -rf .next
npm ci --no-audit --no-fund >"$LOG_DIR/npm.log" 2>&1
npm run build >"$LOG_DIR/build.log" 2>&1
rm -rf .next/standalone/.next/static .next/standalone/public
mkdir -p .next/standalone/.next/static
cp -r .next/static/. .next/standalone/.next/static/
cp -rn "$KEEP_DIR"/. .next/standalone/.next/static/ 2>/dev/null || true
cp -rn .next/static/. "$KEEP_DIR"/ 2>/dev/null || true
find "$KEEP_DIR" -type f -mmin +43200 -delete 2>/dev/null || true
cp -r public .next/standalone/public
/home/ericsf/proxyhd/restart-proxyhd.sh
sleep 2
curl -fsS -o /dev/null http://127.0.0.1:3046/peliculas
REMOTE
curl -fsS -o /dev/null http://127.0.0.1:3046/peliculas
echo "ProxyHD desplegado en 192.168.1.250"
