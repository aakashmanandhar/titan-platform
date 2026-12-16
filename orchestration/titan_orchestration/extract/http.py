"""Polite HTTP client: identifies itself, retries with exponential backoff, respects rate limits."""

from __future__ import annotations

import time

import requests
from tenacity import Retrying, retry_if_exception_type, stop_after_attempt, wait_exponential


class RateLimitedSession:
    def __init__(self, user_agent: str, min_interval_s: float = 1.0, timeout_s: float = 60.0,
                 max_attempts: int = 5, max_backoff_s: float = 60.0):
        self._session = requests.Session()
        self._session.headers.update({"User-Agent": user_agent})
        self._min_interval = min_interval_s
        self._timeout = timeout_s
        self._max_attempts = max_attempts
        self._max_backoff = max_backoff_s
        self._last_call = 0.0

    def _throttle(self) -> None:
        wait = self._min_interval - (time.monotonic() - self._last_call)
        if wait > 0:
            time.sleep(wait)
        self._last_call = time.monotonic()

    def _get_once(self, url: str, params: dict | None, headers: dict | None) -> requests.Response:
        self._throttle()
        resp = self._session.get(url, params=params, headers=headers, timeout=self._timeout)
        if resp.status_code == 429 or resp.status_code >= 500:
            raise RuntimeError(f"Retryable HTTP {resp.status_code} from {url}")
        resp.raise_for_status()
        return resp

    def get(self, url: str, params: dict | None = None, headers: dict | None = None) -> requests.Response:
        retrying = Retrying(
            reraise=True,
            stop=stop_after_attempt(self._max_attempts),
            wait=wait_exponential(multiplier=2, min=2, max=self._max_backoff),
            retry=retry_if_exception_type((requests.ConnectionError, requests.Timeout, RuntimeError)),
        )
        return retrying(self._get_once, url, params, headers)

    def get_json(self, url: str, params: dict | None = None) -> dict:
        return self.get(url, params=params, headers={"Accept": "application/json"}).json()
