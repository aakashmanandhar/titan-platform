# Deployment (VPS)

Same VPS as Aurora and Odyssey, behind the existing nginx and Cloudflare.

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
