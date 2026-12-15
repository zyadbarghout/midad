"""Serialize local models and evict the idle model before loading the other."""
from contextlib import contextmanager
import gc
import threading


class ModelMemory:
    def __init__(self):
        self.lock = threading.RLock()
        self.owner = None
        self.release = None

    @contextmanager
    def use(self, owner, release):
        with self.lock:
            if self.owner is not owner:
                if self.release:
                    self.release()
                    gc.collect()
                    # Lazy import: document-only installs do not require torch.
                    import torch
                    if torch.cuda.is_available():
                        torch.cuda.empty_cache()
                self.owner, self.release = owner, release
            yield


model_memory = ModelMemory()
