#!/usr/bin/env bash
# Run on the Mac after scripts/local_refresh.sh: copies the data snapshots and model files to the VPS.
#   scripts/sync_to_server.sh root@your-server        (or set TITAN_SERVER once in your shell)
# Only changed files are sent (rsync); files removed locally are removed on the server too.
set -euo pipefail
cd "$(dirname "$0")/.."
SERVER="${1:-${TITAN_SERVER:-}}"
[ -n "$SERVER" ] || { echo "usage: scripts/sync_to_server.sh user@server   (or export TITAN_SERVER=user@server)"; exit 1; }
for d in web/public/data data/artifacts data/serving; do
  [ -d "$d" ] || { echo "missing $d: run scripts/local_refresh.sh first"; exit 1; }
done
[ -f data/artifacts/body_fat_models.joblib ] || { echo "missing the body-fat model: run scripts/local_refresh.sh first"; exit 1; }

ssh "$SERVER" 'mkdir -p /srv/titan/data /srv/titan/model /srv/titan/serving'
rsync -az --delete web/public/data/ "$SERVER:/srv/titan/data/"
rsync -az --delete --exclude mlflow.db data/artifacts/ "$SERVER:/srv/titan/model/"
rsync -az --delete data/serving/ "$SERVER:/srv/titan/serving/"
# the containers run as non-root users: make everything readable, nothing writable
ssh "$SERVER" 'chmod -R a+rX,go-w /srv/titan && du -sh /srv/titan/data /srv/titan/model /srv/titan/serving'
echo "synced to $SERVER:/srv/titan"
