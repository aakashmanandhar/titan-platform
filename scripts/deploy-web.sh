#!/usr/bin/env bash
# Run on the VPS: pull the latest main, rebuild both containers, and check that the app and API answer.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull -q
docker compose -p titan -f compose.web.yaml up -d --build
docker image prune -f >/dev/null
code=000
for _ in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8023/titan/ || true)
  [ "$code" = "200" ] && break
  sleep 2
done
echo "web: HTTP $code"
for _ in $(seq 1 15); do
  health=$(curl -s http://127.0.0.1:8023/titan/api/health || true)
  case "$health" in *'"status":"ok"'*) break ;; esac
  sleep 2
done
echo "api: ${health:-no answer}"
[ "$code" = "200" ]
