"""Operator settings in the database, with defaults."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import Setting
from ..vendor.nexoidc import flow

DEFAULTS: dict[str, Any] = {
    #: The version that ran last on this data: a different one at the start makes a backup first.
    "running_version": "",
    #: The full versions of images nobody needs any more are gone (services/image_tidy); a backup of before brings them
    #: back together with this being off.
    "images_tidied": False,
    "log_mode": "normal",
    "log_mode_until": None,
    #: off | daily | weekly | monthly (the shared module sicherung). Daily in the night unless the operator decides
    #: otherwise, at 03:00 in the server's zone; 7 kept.
    "backup_schedule": "daily",
    "backup_time": "03:00",
    "backup_keep": 7,
    #: AI tools (MCP, the shared module nexmcp): members may make MCP keys and programs may connect. Off on every
    #: installation until the operator switches it on.
    "mcp_enabled": False,
    #: The operator's settings of the AI tools (the shared module nexmcp): programs may connect by OAuth, the highest
    #: level of a key, the tools blocked for every account. ``None``: the module's default (on, write, none).
    "mcp_programs": None,
    "mcp_max_level": None,
    "mcp_blocked_tools": None,
    #: Members may make API keys and programs may ask under ``/api/v1/``. On from the start; the MCP switch stays its
    #: own.
    "api_enabled": True,
    #: Other nex apps (module verbinden): may nexdesign ask addresses in the own network (the operator's
    #: tick "Verbindungen ins eigene Netz" in the card "Andere nex-Apps"). Off from the start, as in every app.
    "connections_local_network": False,
    #: The address people use to reach nexdesign: invitation links, the OIDC redirect. Empty means
    #: ``NEXDESIGN_PUBLIC_URL``, and without that the request's own.
    "public_url": "",
    #: Members may sign in with a password. The operator always may: the emergency exit when OIDC fails.
    "password_login": True,
    #: Every account that signs in with a password needs a second factor; until it has one, it reaches only its
    #: account page. Accounts from OIDC bring their provider's.
    "two_factor_required": False,
    #: Ask GitHub once a day whether a newer nexdesign is out (services/updates). Only the question goes out, so on.
    "update_check": True,
    #: Invitation mail: without a host nothing is sent, the link to copy is enough.
    "smtp_host": "",
    "smtp_port": 587,
    #: starttls | tls | none
    "smtp_security": "starttls",
    "smtp_user": "",
    "smtp_password_enc": "",
    "smtp_from": "",
    #: The name the system mail goes out under; empty: "nexdesign" (the shared post module).
    "smtp_sender_name": "",
    #: The last mail that went out, the last error and when (the operator's mail card; the shared post module).
    "mail_last_ok_at": "",
    "mail_last_error": "",
    "mail_last_error_at": "",
    #: Passkeys may be added and used to sign in (the shared account module, part 2): on from the start.
    "passkeys_allowed": True,
    #: Days a design or folder stays in the trash before it goes for good: 7, 30, 90, 180 or 365.
    "trash_days": 30,
    #: Accounts may make links for guests to their designs: on from the start.
    "guest_links": True,
    #: Immich for all (the shared module immich): off on a new server, the one address of the operator.
    "immich_allowed": False,
    "immich_address": "",
    #: Keys of the stock services, sealed: {service: {key, state, checked_at}}; Openverse needs none.
    "stock_keys": {},
}


def get(db: Session, key: str) -> Any:
    row = db.get(Setting, key)
    if row is None:
        return DEFAULTS.get(key)
    return row.value


def get_all(db: Session) -> dict[str, Any]:
    values = dict(DEFAULTS)
    for row in db.scalars(select(Setting)):
        values[row.key] = row.value
    return values


def save(db: Session, changes: dict[str, Any], *, commit: bool = True) -> None:
    for key, value in changes.items():
        if key not in DEFAULTS:
            raise KeyError(key)
        row = db.get(Setting, key)
        if row is None:
            db.add(Setting(key=key, value=value))
        else:
            row.value = value
    if commit:
        db.commit()
    else:
        db.flush()


def normalize_public_url(value: str) -> str:
    """``scheme://host[:port]`` and nothing else, or empty. ``ValueError`` for anything people could not type into
    a browser: no other schemes, no credentials, no path, no query, nothing the shared sign-in module refuses."""
    text = value.strip()
    if not text:
        return ""
    parts = urlsplit(text)
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        raise ValueError("scheme or host")
    if parts.username or parts.password or parts.query or parts.fragment or parts.path not in ("", "/"):
        raise ValueError("path, query or credentials")
    try:
        parts.port  # noqa: B018 - raises ValueError when the port is not a number
    except ValueError as exc:
        raise ValueError("port") from exc
    # Never more than the sign-in module takes (the host's letters, at most 199 characters): what it refuses is no
    # address here either, or the authentik card and the sign-in would disagree about it.
    return flow.clean_public_url(f"{parts.scheme.lower()}://{parts.netloc}")


def public_url(db: Session) -> str:
    """The public address without a trailing slash: the setting, otherwise the environment, otherwise empty."""
    stored = str(get(db, "public_url") or "").strip().rstrip("/")
    return stored or get_settings().public_url.strip().rstrip("/")
