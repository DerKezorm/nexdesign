from __future__ import annotations

import logging
import time

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field
from sqlalchemy import text

from .. import __version__
from ..config import get_settings
from ..services import storage

router = APIRouter(prefix="/api/health", tags=["health"])
logger = logging.getLogger("nexdesign.clock")

#: Browsers whose clock is further off than this make the log warn about the server's clock.
DRIFT_WARN_SECONDS = 300
#: One warning per this many seconds is enough.
WARN_EVERY_SECONDS = 3600
_last_warning = 0.0


class BrowserClockIn(BaseModel):
    #: The browser's time in milliseconds since 1970.
    now: int = Field(ge=0, le=10**14)


def _problems() -> tuple[list[str], list[str]]:
    """What keeps nexdesign from working (the database does not answer, the data folder is full) and what the operator
    should see to soon (the data folder nearly full)."""
    from ..db import SessionLocal

    problems: list[str] = []
    warnings: list[str] = []
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT count(*) FROM settings")).scalar()
    except Exception as exc:  # noqa: BLE001  (whatever it is, the database does not answer)
        logger.error("The health check found the database not answering: %s", type(exc).__name__)
        problems.append("database")
    try:
        room = storage.space(get_settings().data_dir)
    except OSError:
        problems.append("storage")
    else:
        if room.full:
            problems.append("storage_full")
        elif room.nearly_full:
            warnings.append("storage_nearly_full")
    return problems, warnings


@router.get("", summary="Is nexdesign running? 503 when the database does not answer or the data folder is full")
def health(response: Response) -> dict[str, object]:
    # ``app`` tells an app that nexdesign answers at this address.
    problems, warnings = _problems()
    found: dict[str, object] = {"status": "error" if problems else "ok", "app": "nexdesign", "version": __version__}
    if problems:
        # A monitor (the container's health check, Uptime Kuma) sees it in the status code.
        response.status_code = 503
        found["problems"] = problems
    if warnings:
        found["warnings"] = warnings
    return found


@router.get("/clock", summary="The server's time in milliseconds")
def clock() -> dict[str, int]:
    return {"now": int(time.time() * 1000)}


@router.post("/clock", summary="A browser tells its time; the log warns when the server's clock is far off")
def compare_clock(body: BrowserClockIn) -> dict[str, int]:
    """Deadlines (trash, history, read links) always follow the server's clock. A browser's time only tells whether
    that clock is far off, which the operator should know: the log says it, once an hour at most."""
    global _last_warning
    server = time.time()
    drift = int(server - body.now / 1000)
    if abs(drift) > DRIFT_WARN_SECONDS and server - _last_warning > WARN_EVERY_SECONDS:
        _last_warning = server
        logger.warning("The server's clock differs from a browser's by %s seconds; deadlines follow the server's "
                       "clock. Check the time of the server.", drift)
    return {"now": int(server * 1000), "drift": drift}


def forget() -> None:
    global _last_warning
    _last_warning = 0.0
