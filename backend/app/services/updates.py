"""Whether a newer nexdesign is out: nexdesign's side of the shared module ``vendor/nexupdates`` (updates 0.1.1).

The module asks the public GitHub API for the newest release, at most once a day, and only while the operator wants it
(``update_check``; nothing stored: on). Nothing goes out but the question itself: no names, no designs, no settings,
not even the server's version. Off means "not by itself": the operator's button still asks.

nexdesign has no bell and pairs no devices (so no device of an operator can want new versions): there is no one to tell
in the background, so nothing looks by itself; the question goes out only when an operator opens "Über nexdesign" (once
a day at most) or presses "Jetzt nachsehen". A member sees only the own version. While there is no release, GitHub
answers "not found" and the card says "Noch keine Veröffentlichung gefunden."
"""

from __future__ import annotations

from sqlalchemy.exc import SQLAlchemyError

from .. import __version__
from ..config import get_settings
from ..db import SessionLocal
from ..models import Setting
from ..vendor import nexupdates
from ..vendor.nexupdates import (  # noqa: F401  (the names of before stand here)
    INTERVAL,
    MAX_ANSWER,
    RETRY,
    State,
    at_setup,
    forget,
    is_newer,
    parse,
    state,
)
from . import settings_service

REPO = "DerKezorm/nexdesign"
REPO_URL = f"https://github.com/{REPO}"
RELEASES_URL = f"{REPO_URL}/releases"
#: The project page: nexdesign has none apart from its repository (the about page leaves the row out then).
PROJECT_URL = REPO_URL
#: The setting the switch lives under.
SWITCH = "update_check"


def read_switch() -> bool | None:
    """The switch as stored; None while nothing is stored (the default of ``settings_service`` does not count)."""
    try:
        with SessionLocal() as db:
            row = db.get(Setting, SWITCH)
    except SQLAlchemyError:
        return None
    return None if row is None or row.value is None else bool(row.value)


def write_switch(on: bool) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {SWITCH: bool(on)})


def configure() -> nexupdates.AppConfig:
    """At the start (and again by tests): nexdesign's name, version, repository and switch. No bell."""
    return nexupdates.configure(nexupdates.AppConfig(
        app_name="nexdesign",
        version=lambda: __version__,
        repo=REPO,
        project_url=PROJECT_URL,
        update_url=lambda: get_settings().update_url,
        read_switch=read_switch,
        write_switch=write_switch,
        on_newer=None,
        # No paired devices: no device ever wants new versions, and there is no bell.
        devices_want=None,
        on_devices=None,
    ))


configure()
