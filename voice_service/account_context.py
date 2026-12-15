"""Request-local identity, also inherited by FastAPI's synchronous route workers."""
from contextvars import ContextVar

current_account=ContextVar('midad_account',default=None)
