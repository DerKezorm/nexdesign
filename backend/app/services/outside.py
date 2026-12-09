"""Whether the server reaches the internet, for the card "Ohne Internet" under Server › Dienste.

Without a way out Google Fonts, stock photos and the update check pause; everything else goes on, and nothing shows an
error for it. The question is a plain TCP connection to the Google Fonts host on port 443 (nothing is sent), answered
from memory for a few minutes so that opening the area again does not wait.
"""

from __future__ import annotations

import socket
import threading
import time

#: The host asked: the one nexdesign needs first from outside.
HOST = "fonts.googleapis.com"
PORT = 443
TIMEOUT_SECONDS = 3.0
#: How long an answer is kept.
KEEP_SECONDS = 300.0

_lock = threading.Lock()
_known: tuple[float, bool] | None = None


def _ask() -> bool:
    try:
        with socket.create_connection((HOST, PORT), timeout=TIMEOUT_SECONDS):
            return True
    except OSError:
        return False


def reachable() -> bool:
    """Whether the way out is open, at most ``KEEP_SECONDS`` old."""
    global _known
    with _lock:
        now = time.monotonic()
        if _known is None or now - _known[0] > KEEP_SECONDS:
            _known = (now, _ask())
        return _known[1]


def forget() -> None:
    """The next question asks again (tests)."""
    global _known
    with _lock:
        _known = None
