# Deployment (VPS)

Same VPS as Aurora and Odyssey, behind the existing nginx and Cloudflare.

## Serving (what runs in production)

The pipeline runs on the Mac (`scripts/local_refresh.sh`); the VPS only serves the result.

| Container | Port | Notes |
|---|---|---|
| titan-web | 127.0.0.1:8023 | nginx with the built app; `/titan/data/` from `/srv/titan/data` (read-only); forwards `/titan/api/` to titan-api |
| titan-api | none (internal) | Stateless FastAPI: body-fat model, coach. Read-only filesystem, no access logs, 384 MB limit |

```bash
# on the Mac, after a refresh
scripts/sync_to_server.sh root@<server>
# on the server, first time: clone into ~/titan-platform, add infra/docker/nginx-titan.conf to the site, reload nginx
scripts/deploy-web.sh
```
`api/constraints.txt` pins scikit-learn, numpy and joblib to the versions the model is trained with.
An optional `.env` beside `compose.web.yaml` can set `GEMINI_API_KEY` for generated coach answers; without it the
coach answers extractively from its sources.

## Full stack (optional, not used on the shared VPS)

The pipeline stack below needs about 2.3 GB of memory and its own Postgres; it suits a dedicated machine.

| Service | Port (localhost only) | Notes |
|---|---|---|
| postgres (pgvector) | 5433 | Dagster storage + RAG vectors; password from a Docker secret |
| dagster-webserver | 3300 | UI at `/titan/dagster` (protect with nginx basic auth or keep private) |
| dagster-daemon | none | Schedules, sensors, the self-healing agent; one run at a time |
| api | 8300 | Stateless FastAPI, read-only filesystem, no access logs |
| mcp | 8765 | MCP server (streamable HTTP), read-only |

```bash
mkdir -p secrets && openssl rand -base64 24 > secrets/pg_password.txt   # gitignored
cp .env.example .env                                                     # fill in; gitignored
docker compose -f infra/docker/docker-compose.yml up -d --build
```
Add `nginx-titan.conf` to the site's server block, then `nginx -t && systemctl reload nginx`.
Memory limits are set per container to fit alongside the other platforms.
