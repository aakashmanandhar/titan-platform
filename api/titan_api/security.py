"""Privacy and security middleware: no request-body logging, size limits, rate limiting, headers."""

from __future__ import annotations

import hashlib
import time
from collections import defaultdict, deque

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

MAX_BODY_BYTES = 16_384

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cache-Control": "no-store",
}


class SecurityMiddleware(BaseHTTPMiddleware):
    """Rate limit per client (keyed by a salted hash, never the raw IP) and cap request size."""

    def __init__(self, app, requests_per_minute: int = 60, coach_per_minute: int = 6, salt: str = ""):
        super().__init__(app)
        self.limits = {"default": requests_per_minute, "coach": coach_per_minute}
        self.salt = salt
        self.hits: dict[tuple[str, str], deque] = defaultdict(deque)

    def _client_key(self, request: Request) -> str:
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[0]
        return hashlib.sha256(f"{self.salt}{ip}".encode()).hexdigest()[:16]

    async def dispatch(self, request: Request, call_next):
        if int(request.headers.get("content-length") or 0) > MAX_BODY_BYTES:
            return JSONResponse({"detail": "Request too large"}, status_code=413)
        bucket = "coach" if request.url.path.endswith("/coach") else "default"
        key, now = (self._client_key(request), bucket), time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= self.limits[bucket]:
            return JSONResponse({"detail": "Too many requests, please slow down."}, status_code=429,
                                headers={"Retry-After": "60"})
        q.append(now)
        response = await call_next(request)
        for k, v in SECURITY_HEADERS.items():
            response.headers.setdefault(k, v)
        return response
