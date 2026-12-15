"""Explicit hosted mode. Local development keeps its existing defaults."""
import os
import threading
import time
from collections import OrderedDict, deque
from urllib.parse import urlparse

SERVER_MODE = os.getenv('MIDAD_DEPLOYMENT', 'local') == 'server'
PUBLIC_ORIGIN = os.getenv('MIDAD_PUBLIC_ORIGIN', '').rstrip('/')
SIGNUP_CODE = os.getenv('MIDAD_SIGNUP_CODE', '')


def validate():
    if os.getenv('MIDAD_DEPLOYMENT','local') not in {'local','server'}:
        raise RuntimeError('MIDAD_DEPLOYMENT must be local or server.')
    if not SERVER_MODE: return
    url = urlparse(PUBLIC_ORIGIN)
    if url.scheme != 'https' or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
        raise RuntimeError('Server mode requires MIDAD_PUBLIC_ORIGIN=https://your-domain with no path.')
    if len(SIGNUP_CODE) < 24:
        raise RuntimeError('Server mode requires a private MIDAD_SIGNUP_CODE of at least 24 characters.')


class RateLimiter:
    """Bounded, process-local limits for the single-instance private pilot."""
    def __init__(self): self.entries = OrderedDict(); self.lock = threading.Lock()

    def allow(self, bucket, key, limit, seconds=60):
        now = time.monotonic()
        with self.lock:
            identity = (bucket, key)
            values = self.entries.setdefault(identity, deque())
            self.entries.move_to_end(identity)
            while values and values[0] <= now-seconds: values.popleft()
            allowed = len(values) < limit
            if allowed: values.append(now)
            while len(self.entries) > 10000: self.entries.popitem(last=False)
            return allowed


limiter = RateLimiter()
