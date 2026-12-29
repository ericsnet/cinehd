#!/usr/bin/env bash
set -euo pipefail
cd /home/ericsf/proxyhd/.next/standalone
set -a
. /home/ericsf/proxyhd/.env
set +a
export NODE_ENV=production
export PORT=3046
export HOSTNAME=127.0.0.1
export PROXYHD_DATA_DIR=/srv/webproxy-data/data/proxyhd
export NODE_OPTIONS="--dns-result-order=ipv4first"
exec /usr/bin/node /home/ericsf/proxyhd/.next/standalone/server.js
