# Titan API

Stateless FastAPI service. No database, no cookies, no access logs, no request bodies stored.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Liveness + which models are loaded |
| `POST /v1/body-fat` | Body-fat % with a 10-90% band, BMI, waist-to-height |
| `POST /v1/plan` | Calorie/protein targets + week-by-week projection |
| `POST /v1/phenotype` | Body-composition phenotype and program focus |
| `POST /v1/coach` | Opt-in RAG coach (guardrails, citations, tools) |

Security: strict Pydantic ranges, 16 KB body limit, per-client rate limits keyed by a salted hash
(raw IPs are never stored), CORS allow-list, security headers, non-root read-only container.
