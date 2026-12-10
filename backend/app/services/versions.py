"""Versions and the lock of the workbench.

Versions: before a save that starts a new work session (another window than the last save, or the last
save more than 30 minutes ago) the state saved so far becomes a version, with the person who made it and the time it was
reached; the same before every restore. So the list holds every earlier state of a session once and never repeats the
current one. Older ones thin out every hour: the last 7 days keep every version, up to 30 days one a day, then one a
week, after a year none (as nexnotes, fixed).

The lock: one window edits a design at a time. The window that opens a design takes the lock when
nobody holds it; it says it is there every minute and whether there was input. A lock ends by itself after 5 minutes
without a sign or 30 minutes without input; the window then gets it back silently if nobody took it meanwhile. A save
from a window without the lock is refused, and so is one that starts from a state somebody else changed since (the
workbench keeps those changes as a copy).
"""

from __future__ import annotations

import json
import logging
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from ..errors import error
from ..models import Account as AccountRow
from ..models_designs import Design, DesignLock, DesignVersion
from . import designs, document

logger = logging.getLogger("nexdesign.versions")

PAUSE = timedelta(minutes=30)
SILENT = timedelta(minutes=5)
IDLE = timedelta(minutes=30)
SESSION_MAX = 64


def _aware(moment: datetime) -> datetime:
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def _active(lock: DesignLock, now: datetime) -> bool:
    return _aware(lock.beat_at) > now - SILENT and _aware(lock.input_at) > now - IDLE


def _session(session: str) -> str:
    session = (session or "").strip()
    if not session or len(session) > SESSION_MAX:
        raise error("invalid_input", "The input is not valid.", 422, fields=["session"])
    return session


def _owner_name(db: Session, row: Design) -> str:
    owner = db.get(AccountRow, row.owner_id)
    return owner.shown_name if owner else ""


def _state(db: Session, row: Design, mode: str, lock: DesignLock | None, me: AccountRow,
           level: str = "owner") -> dict[str, Any]:
    holder = None
    if mode == "view" and lock is not None and level != "read":
        holder = {"name": lock.name, "account_id": lock.account_id, "same": lock.account_id == me.id}
    return {
        "mode": mode,
        "holder": holder,
        "trashed_by": _owner_name(db, row) if row.trashed_at is not None else None,
        "revision": row.revision,
        # The asking account's level: "read" only looks, whoever holds the lock.
        "level": level,
    }


def _take(db: Session, row: Design, me: AccountRow, session: str, now: datetime, lock: DesignLock | None) -> DesignLock:
    if lock is None:
        lock = DesignLock(design_id=row.id)
        db.add(lock)
    lock.account_id = me.id
    lock.name = me.shown_name
    lock.session = session
    lock.beat_at = now
    lock.input_at = now
    return lock


def open_design(db: Session, me: AccountRow, design_id: str, session: str) -> dict[str, Any]:
    """A window opens the workbench: it edits when nobody else does, else it shows "Nur ansehen"."""
    session = _session(session)
    row, level = designs.reach(db, me.id, design_id, live=False)
    now = datetime.now(UTC)
    lock = db.get(DesignLock, row.id)
    if row.trashed_at is not None or level == "read":
        return _state(db, row, "view", lock, me, level)
    if lock is not None and lock.session != session and _active(lock, now):
        return _state(db, row, "view", lock, me, level)
    lock = _take(db, row, me, session, now, lock)
    db.commit()
    return _state(db, row, "edit", lock, me, level)


def beat(db: Session, me: AccountRow, design_id: str, session: str, typed: bool) -> dict[str, Any]:
    """The sign of life of a window, every minute: it keeps (or silently gets back) the lock when it may."""
    session = _session(session)
    row, level = designs.reach(db, me.id, design_id, live=False)
    now = datetime.now(UTC)
    lock = db.get(DesignLock, row.id)
    if row.trashed_at is not None or level == "read":
        return _state(db, row, "view", lock, me, level)
    if lock is not None and lock.session == session:
        lock.beat_at = now
        if typed:
            lock.input_at = now
        db.commit()
        return _state(db, row, "edit", lock, me, level)
    if lock is not None and _active(lock, now):
        return _state(db, row, "view", lock, me, level)
    lock = _take(db, row, me, session, now, lock)
    if not typed:
        # A window that only looks keeps the lock no longer than one that edits without input.
        lock.input_at = now - IDLE + SILENT
    db.commit()
    return _state(db, row, "edit", lock, me, level)


def take(db: Session, me: AccountRow, design_id: str, session: str) -> dict[str, Any]:
    """"Hier bearbeiten": the same account moves the editing to this window; somebody else's lock stays."""
    session = _session(session)
    row, level = designs.reach(db, me.id, design_id, live=False)
    now = datetime.now(UTC)
    lock = db.get(DesignLock, row.id)
    if row.trashed_at is not None or level == "read":
        return _state(db, row, "view", lock, me, level)
    if lock is not None and lock.account_id != me.id and _active(lock, now):
        return _state(db, row, "view", lock, me, level)
    lock = _take(db, row, me, session, now, lock)
    db.commit()
    return _state(db, row, "edit", lock, me, level)


def release(db: Session, me: AccountRow, design_id: str, session: str) -> None:
    """The window closed or left the workbench: the lock ends at once."""
    session = _session(session)
    row, _level = designs.reach(db, me.id, design_id, live=False)
    lock = db.get(DesignLock, row.id)
    if lock is not None and lock.session == session:
        db.delete(lock)
        db.commit()


def _latest(db: Session, design_id: str) -> DesignVersion | None:
    return db.scalar(select(DesignVersion).where(DesignVersion.design_id == design_id)
                     .order_by(DesignVersion.created_at.desc()).limit(1))


def snapshot(db: Session, row: Design) -> DesignVersion | None:
    """The state saved so far becomes a version, unless the newest version holds it already."""
    latest = _latest(db, row.id)
    if latest is not None and latest.document == row.document:
        return None
    version = DesignVersion(
        id=document.new_id("v"),
        design_id=row.id,
        document=row.document,
        preview=row.preview,
        author_id=row.edited_by if row.edited_by is not None else row.owner_id,
        author_name=row.edited_name or _owner_name(db, row),
        created_at=row.updated_at,
    )
    db.add(version)
    return version


def _hold(db: Session, design_id: str) -> None:
    """The database's write lock, taken before the lock of the workbench and the revision are read: two saves of one
    design (or a save and a restore) then run one after the other, never both on the same state. Whatever the
    request's session still had open ends first, so the next statement starts a transaction that writes."""
    db.commit()
    db.execute(update(Design).where(Design.id == design_id).values(revision=Design.revision))


def _guard(db: Session, row: Design, me: AccountRow, session: str, base: int | None, now: datetime) -> None:
    lock = db.get(DesignLock, row.id)
    if lock is not None and lock.session != session and _active(lock, now):
        raise error("design_locked", "Somebody else edits this design right now.", 423, name=lock.name)
    # Only on the state the server has now, also from the same window: a save that was given up and arrives late must
    # not overwrite the newer one sent after it. The window learns the revision there is now and whether it made it.
    if base is not None and row.revision != base:
        raise error("design_changed", "Somebody else changed this design meanwhile.", 409, name=row.edited_name,
                    revision=row.revision, mine=row.edited_session == session)
    _take(db, row, me, session, now, lock)


def save(db: Session, me: AccountRow, design_id: str, doc: Any, session: str, base: int,
         source: str | None = None) -> Design:
    """Saving from the workbench: only from the window with the lock and on the revision it last saw; a version
    where a session begins."""
    session = _session(session)
    # The document's own checks need no locked state: done before the lock, which other windows wait for.
    doc = document.check(doc)
    _hold(db, design_id)
    row, _level = designs.reach(db, me.id, design_id, "edit", live=False)
    now = datetime.now(UTC)
    _guard(db, row, me, session, base, now)
    new_session = row.edited_session != session or _aware(row.updated_at) < now - PAUSE
    if new_session and row.revision > 1:
        snapshot(db, row)
    row.edited_by = me.id
    row.edited_name = me.shown_name
    row.edited_session = session
    return designs.save_document(db, me.id, design_id, doc, source, checked=True)


def _preview(text: str) -> Any:
    try:
        return json.loads(text) if text else None
    except ValueError:
        return None


def _out(row: DesignVersion) -> dict[str, Any]:
    return {"id": row.id, "created_at": _aware(row.created_at).isoformat(), "author": row.author_name,
            "preview": _preview(row.preview)}


def listing(db: Session, me: AccountRow, design_id: str, offset: int, limit: int) -> dict[str, Any]:
    row, _level = designs.reach(db, me.id, design_id, live=False)
    where = DesignVersion.design_id == row.id
    rows = db.scalars(select(DesignVersion).where(where).order_by(DesignVersion.created_at.desc(), DesignVersion.id)
                      .offset(offset).limit(limit))
    total = db.scalar(select(func.count()).select_from(DesignVersion).where(where)) or 0
    return {"items": [_out(version) for version in rows], "total": total,
            "now": {"author": row.edited_name or _owner_name(db, row)}}


def _version(db: Session, row: Design, version_id: str) -> DesignVersion:
    version = db.get(DesignVersion, version_id)
    if version is None or version.design_id != row.id:
        raise error("not_found", "Not found.", 404)
    return version


def read(db: Session, me: AccountRow, design_id: str, version_id: str) -> dict[str, Any]:
    row, _level = designs.reach(db, me.id, design_id, live=False)
    version = _version(db, row, version_id)
    return {**_out(version), "document": document.upgrade(document.loads(version.document))}


def restore(db: Session, me: AccountRow, design_id: str, version_id: str, session: str) -> Design:
    """"Diese Fassung zurückholen": the current state stays as a version; twice is once."""
    session = _session(session)
    _hold(db, design_id)
    row, _level = designs.reach(db, me.id, design_id, "edit")
    version = _version(db, row, version_id)
    now = datetime.now(UTC)
    _guard(db, row, me, session, None, now)
    if row.document == version.document:
        db.commit()
        return row
    snapshot(db, row)
    db.flush()
    row.edited_by = me.id
    row.edited_name = me.shown_name
    # No window saved this state: a save of this window still on its way (from before) finds a state not its own
    # and becomes a copy instead of going on top of what was brought back.
    row.edited_session = ""
    return designs.save_document(db, me.id, design_id, document.upgrade(document.loads(version.document)))


def copy(db: Session, me: AccountRow, design_id: str, version_id: str, name: str, request_id: str | None) -> Design:
    """"Als Kopie anlegen": a new design with that state; the original stays."""
    row, _level = designs.reach(db, me.id, design_id, live=False)
    version = _version(db, row, version_id)
    doc = document.upgrade(document.loads(version.document))
    for page in doc["pages"]:
        page["id"] = document.new_id("p")
    return designs._copy(db, row, name=name, doc=doc, group=row.format_group, request_id=request_id, owner=me.id)


#: How many versions one short write transaction deletes while thinning.
THIN_BATCH = 50


def _thinned(rows: list[tuple[str, datetime]], now: datetime) -> list[str]:
    """Of one design's versions (id, time; newest first) those that go."""
    seen: set[tuple[str, Any]] = set()
    going: list[str] = []
    for version_id, created_at in rows:
        moment = _aware(created_at)
        age = now - moment
        if age <= timedelta(days=7):
            continue
        if age <= timedelta(days=30):
            key: tuple[str, Any] = ("day", moment.date())
        elif age <= timedelta(days=365):
            key = ("week", tuple(moment.isocalendar())[:2])
        else:
            going.append(version_id)
            continue
        if key in seen:
            going.append(version_id)
        else:
            seen.add(key)
    return going


def thin(db: Session, now: datetime | None = None) -> int:
    """7 days every version, up to 30 days the newest of a day, up to a year the newest of a week.

    What goes is decided from the ids and times alone (no document is read) and deleted in small steps, each its own
    short transaction: saving in the workbench never waits long behind it."""
    now = now or datetime.now(UTC)
    gone = 0
    design_ids = list(db.scalars(select(DesignVersion.design_id).distinct()))
    db.commit()
    for design_id in design_ids:
        rows = [(row.id, row.created_at) for row in db.execute(
            select(DesignVersion.id, DesignVersion.created_at).where(DesignVersion.design_id == design_id)
            .order_by(DesignVersion.created_at.desc()))]
        db.commit()
        going = _thinned(rows, now)
        for start in range(0, len(going), THIN_BATCH):
            batch = going[start:start + THIN_BATCH]
            db.execute(delete(DesignVersion).where(DesignVersion.id.in_(batch)))
            db.commit()
            gone += len(batch)
    return gone


def _thin_job() -> None:
    from ..db import SessionLocal

    with SessionLocal() as db:
        thin(db)


_installed = False


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import cleanup

    cleanup.register("design-versions", _thin_job, every=3600)

