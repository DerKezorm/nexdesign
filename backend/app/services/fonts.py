"""Fonts: every Google font, served by this server so that browsers never ask Google themselves.

* The list ships with the app (``fonts.json``, written by ``scripts/fonts_catalog.py``), so choosing works without
  internet; ``online`` says whether new fonts can be fetched right now.
* ``faces`` gives the files of a family (weights 400 and 700, upright and italic, as far as the font has them). The
  first time, the server asks Google for the family's CSS and keeps the list; each file comes from Google the first
  time a browser wants it and is kept in the database for good. A design shows its fonts later on, also after Google
  dropped one, and from a backup on a server without internet.
* ``preview`` is the font's own name written in it, as a tiny file (for the list of fonts).
* ``recent`` keeps the 8 fonts an account set last.

Unused fonts stay out of backups (``keep_out`` below); the server fetches them again when somebody needs them.
"""

from __future__ import annotations

import json
import logging
import re
import sqlite3
import threading
from functools import cache
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..errors import error
from ..models import utcnow
from ..models_media import FontFace, FontPreview, FontRecent
from . import backup_hooks, outside

logger = logging.getLogger("nexdesign.fonts")

CATALOG = Path(__file__).with_name("fonts.json")
CSS_URL = "https://fonts.googleapis.com/css2"
FILE_HOST = "https://fonts.gstatic.com/"
#: Google sends woff2 files cut by script only to browsers it knows.
AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"
TIMEOUT = httpx.Timeout(10.0, connect=4.0)
RECENT = 8
FAMILY_MAX = 120
FILE_MAX = 8 * 1024 * 1024

_FACE = re.compile(r"@font-face\s*\{(?P<body>[^}]*)\}", re.DOTALL)
_PROP = re.compile(r"(?P<key>[a-z-]+)\s*:\s*(?P<value>[^;]+);")
_URL = re.compile(r"url\((?P<url>[^)]+)\)")

_fetching = threading.Lock()


@cache
def catalog() -> list[list[Any]]:
    """``[family, kind, normal weights, italic weights]`` of every font, by name."""
    return json.loads(CATALOG.read_text(encoding="utf-8"))


@cache
def _by_family() -> dict[str, list[Any]]:
    return {entry[0]: entry for entry in catalog()}


def _client() -> httpx.Client:
    return httpx.Client(timeout=TIMEOUT, headers={"User-Agent": AGENT}, follow_redirects=False)


def _nearest(weights: list[int], wanted: int) -> int | None:
    return min(weights, key=lambda weight: (abs(weight - wanted), weight)) if weights else None


def _axis(entry: list[Any]) -> str:
    """The ``ital,wght@…`` part of the CSS address: regular and bold of both styles, as far as the font has them."""
    pairs: set[tuple[int, int]] = set()
    for italic, weights in ((0, entry[2]), (1, entry[3])):
        for wanted in (400, 700):
            found = _nearest(weights, wanted)
            if found is not None:
                pairs.add((italic, found))
    return "ital,wght@" + ";".join(f"{italic},{weight}" for italic, weight in sorted(pairs))


def _parse(css: str) -> list[dict[str, Any]]:
    faces = []
    for match in _FACE.finditer(css):
        props = {found["key"]: found["value"].strip() for found in _PROP.finditer(match["body"])}
        url = _URL.search(props.get("src", ""))
        if not url:
            continue
        source = url["url"].strip("'\"")
        if not source.startswith(FILE_HOST):
            continue
        faces.append({
            "style": "italic" if props.get("font-style") == "italic" else "normal",
            "weight": int(re.sub(r"\D", "", props.get("font-weight", "400")) or 400),
            "unicode_range": props.get("unicode-range", ""),
            "source_url": source,
        })
    return faces


def _offline() -> Exception:
    return error("fonts_offline", "New fonts cannot be loaded right now.", 503)


def _check_family(family: str) -> str:
    family = family.strip()
    if not family or len(family) > FAMILY_MAX:
        raise error("not_found", "Not found.", 404)
    return family


def faces(db: Session, family: str) -> list[FontFace]:
    """The files of a family, fetching the list from Google the first time."""
    family = _check_family(family)
    rows = list(db.scalars(select(FontFace).where(FontFace.family == family).order_by(FontFace.id)))
    if rows:
        return rows
    entry = _by_family().get(family)
    if entry is None:
        raise error("not_found", "Not found.", 404)
    with _fetching:
        rows = list(db.scalars(select(FontFace).where(FontFace.family == family).order_by(FontFace.id)))
        if rows:
            return rows
        try:
            with _client() as client:
                answer = client.get(CSS_URL, params={"family": f"{family}:{_axis(entry)}", "display": "block"})
                answer.raise_for_status()
        except httpx.HTTPError as exc:
            logger.info("Google Fonts did not answer for %s: %s", family, exc)
            raise _offline() from exc
        found = _parse(answer.text)
        if not found:
            raise _offline()
        rows = [FontFace(family=family, **face) for face in found]
        db.add_all(rows)
        db.commit()
        return rows


def face_file(db: Session, face_id: int) -> bytes:
    """The bytes of one file, fetched from Google the first time."""
    row = db.get(FontFace, face_id)
    if row is None:
        raise error("not_found", "Not found.", 404)
    data = db.scalar(select(FontFace.data).where(FontFace.id == face_id))
    if data:
        return data
    if not row.source_url.startswith(FILE_HOST):
        raise error("not_found", "Not found.", 404)
    try:
        with _client() as client:
            answer = client.get(row.source_url)
            answer.raise_for_status()
    except httpx.HTTPError as exc:
        logger.info("Google Fonts did not send %s: %s", row.source_url, exc)
        raise _offline() from exc
    data = answer.content
    if not data or len(data) > FILE_MAX:
        raise _offline()
    row.data = data
    db.commit()
    return data


def preview(db: Session, family: str) -> bytes:
    """The family's name written in it, as a font file with just those letters."""
    family = _check_family(family)
    data = db.scalar(select(FontPreview.data).where(FontPreview.family == family))
    if data:
        return data
    if family not in _by_family():
        raise error("not_found", "Not found.", 404)
    try:
        with _client() as client:
            answer = client.get(CSS_URL + f"?family={quote(family)}&text={quote(family)}")
            answer.raise_for_status()
            found = _parse(answer.text)
            if not found:
                raise _offline()
            font = client.get(found[0]["source_url"])
            font.raise_for_status()
    except httpx.HTTPError as exc:
        raise _offline() from exc
    data = font.content
    if not data or len(data) > FILE_MAX:
        raise _offline()
    if db.get(FontPreview, family) is None:
        db.add(FontPreview(family=family, data=data))
        db.commit()
    return data


def recent(db: Session, account_id: int) -> list[str]:
    rows = db.scalars(
        select(FontRecent).where(FontRecent.account_id == account_id).order_by(FontRecent.used_at.desc()).limit(RECENT)
    )
    return [row.family for row in rows]


def use(db: Session, account_id: int, family: str) -> list[str]:
    """Puts a font in front of "Zuletzt benutzt"; a ninth pushes out the oldest."""
    family = _check_family(family)
    row = db.get(FontRecent, (account_id, family))
    if row is None:
        db.add(FontRecent(account_id=account_id, family=family, used_at=utcnow()))
    else:
        row.used_at = utcnow()
    db.flush()
    keep = [row.family for row in db.scalars(
        select(FontRecent).where(FontRecent.account_id == account_id).order_by(FontRecent.used_at.desc())
    )]
    if len(keep) > RECENT:
        db.execute(delete(FontRecent).where(FontRecent.account_id == account_id,
                                            FontRecent.family.in_(keep[RECENT:])))
    db.commit()
    return keep[:RECENT]


def listing(db: Session, account_id: int) -> dict[str, Any]:
    return {"fonts": catalog(), "online": outside.reachable(), "recent": recent(db, account_id)}


# ---- Backups ----

def families_in(document: Any, found: set[str]) -> None:
    """Every font named in a design document (``font`` keys anywhere)."""
    if isinstance(document, dict):
        for key, value in document.items():
            if key == "font" and isinstance(value, str):
                found.add(value)
            else:
                families_in(value, found)
    elif isinstance(document, list):
        for value in document:
            families_in(value, found)


@backup_hooks.keep_out
def _unused_fonts(connection: sqlite3.Connection) -> None:
    """Previews and the files of fonts no design and no version uses stay out of a backup."""
    connection.execute("DELETE FROM font_previews")
    used: set[str] = set()
    for query in ("SELECT document FROM designs", "SELECT document FROM design_versions"):
        try:
            for (text,) in connection.execute(query):
                try:
                    families_in(json.loads(text), used)
                except ValueError:
                    continue
        except sqlite3.OperationalError:
            continue
    for (family,) in list(connection.execute("SELECT DISTINCT family FROM font_faces")):
        if family not in used:
            connection.execute("DELETE FROM font_faces WHERE family = ?", (family,))
