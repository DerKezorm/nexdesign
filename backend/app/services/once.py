"""A value read once and kept, also when many ask for it at the same moment.

``functools.cache`` keeps a value only once it is there: requests that come together before that each make it again.
For the built-in templates that is reading thousands of files, per request, right after a start.
"""

from __future__ import annotations

import threading
from collections.abc import Callable
from functools import cache


class Once[T]:
    """``make`` without arguments, called by the first who asks; the others wait for its value."""

    def __init__(self, make: Callable[[], T]) -> None:
        self.__doc__ = make.__doc__
        self._kept = cache(make)
        self._lock = threading.Lock()

    def __call__(self) -> T:
        with self._lock:
            return self._kept()

    def cache_clear(self) -> None:
        """Make it anew the next time (tests)."""
        with self._lock:
            self._kept.cache_clear()
