"""Designs and folders of an account: make, name, move, copy, search, the trash, formats and pages,
and saving what the workbench changed.

Everything here belongs to one account: every query names its ``owner_id``, and a design or folder of another account
answers like one that is not there. Sharing (``services/sharing.py``) widens reading,
copying and editing to the accounts a design or a folder above it is shared with; moving and deleting stay the
owner's.

Names come from the page in the language it shows: a new design is called like its format, a copy "{Name} (Kopie)",
another format "{Name} ({Format})". The server only checks them.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import and_, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, defer

from ..config import get_settings
from ..db import sort_key
from ..errors import error
from ..models import utcnow
from ..models_designs import Design, DesignFolder, DesignPrefs
from . import document, formats, settings_service, storage
from .symbols import SYMBOLS

FOLDER_NAME_MAX = 60
DESIGN_NAME_MAX = 120
DEFAULT_TRASH_DAYS = 30
TRASH_DAYS = (7, 30, 90, 180, 365)
SORTS = ("updated", "created", "name")
VIEWS = ("tiles", "list")
#: The tools of the workbench, for the one remembered.
TOOLS = ("templates", "text", "shapes", "images", "photos", "brand", "table", "draw", "layers")

#: The twelve colours a folder can carry, by key, as in nexnotes; the page knows the same keys
#: (``frontend/src/designs/palette.ts``). An empty colour is no colour.
FOLDER_COLORS: dict[str, str] = {
    "honey": "#f2c14e",
    "orange": "#fb923c",
    "red": "#fb7185",
    "berry": "#e36fd8",
    "violet": "#a78bfa",
    "blue": "#60a5fa",
    "sky": "#38bdf8",
    "teal": "#2dd4bf",
    "green": "#4ade80",
    "lime": "#a3e635",
    "gray": "#9a9aa8",
    "silver": "#d4d4d8",
}
#: A colour of the folder's own beside the twelve: exactly ``#rrggbb``; short forms and names are refused.
CUSTOM_COLOR = re.compile(r"#[0-9a-f]{6}")


def fold(text: str) -> str:
    return unicodedata.normalize("NFC", text).casefold()


def clean_name(value: str, limit: int) -> str:
    """Umlauts and emoji stay, blanks at the edges go, control characters too; an empty name
    and one past ``limit`` characters are refused."""
    text = "".join(char for char in str(value) if unicodedata.category(char) != "Cc")
    text = unicodedata.normalize("NFC", text).strip()
    if not text:
        raise error("name_empty", "The name is empty.", 422)
    if len(text) > limit:
        raise error("name_too_long", "The name is too long.", 422, limit=limit)
    return text


def folder_color(color: str) -> str:
    """The colour as stored: a key of ``FOLDER_COLORS``, ``#rrggbb`` in lower case, or empty; else 422."""
    if color in ("", *FOLDER_COLORS):
        return color
    lowered = color.lower()
    if CUSTOM_COLOR.fullmatch(lowered):
        return lowered
    raise error("folder_style_unknown", "Choose a color from the list, or one as #rrggbb.", 422)


def folder_icon(icon: str) -> str:
    """A symbol of the kit's catalogue, or empty for the folder symbol; else 422."""
    if icon in ("", *SYMBOLS):
        return icon
    raise error("folder_style_unknown", "Choose a symbol from the list.", 422)


def folder_look(row: DesignFolder) -> dict[str, str]:
    """What a folder carries besides its name, for every place that shows it (sidebar, pages, sharing, trash)."""
    return {"icon": row.icon or "", "color": row.color or ""}


def trash_days(db: Session) -> int:
    value = settings_service.get(db, "trash_days")
    return int(value) if value in TRASH_DAYS else DEFAULT_TRASH_DAYS


def may_write() -> None:
    """Saving waits while the data folder is full; nothing existing is touched."""
    if not storage.may_write(get_settings().data_dir):
        raise error("storage_full", "The data folder is full. Nothing was saved; free some space.", 507)


# ---- Folders ---------------------------------------------------------------------------------------------------------


def _folder(db: Session, owner: int, folder_id: str | None, *, live: bool = True) -> DesignFolder:
    row = db.get(DesignFolder, folder_id) if folder_id else None
    if row is None or row.owner_id != owner or (live and row.trashed_at is not None):
        raise error("not_found", "Not found.", 404)
    return row


def _live_folders(db: Session, owner: int) -> list[DesignFolder]:
    return list(
        db.scalars(select(DesignFolder).where(DesignFolder.owner_id == owner, DesignFolder.trashed_at.is_(None)))
    )


def _children(rows: list[DesignFolder]) -> dict[str | None, list[DesignFolder]]:
    found: dict[str | None, list[DesignFolder]] = {}
    for row in rows:
        found.setdefault(row.parent_id, []).append(row)
    return found


def _subtree(rows: list[DesignFolder], root: str) -> set[str]:
    children = _children(rows)
    found = {root}
    stack = [root]
    while stack:
        for child in children.get(stack.pop(), []):
            if child.id not in found:
                found.add(child.id)
                stack.append(child.id)
    return found


def _name_taken(db: Session, owner: int, parent_id: str | None, name: str, *, besides: str | None = None) -> bool:
    """Two live folders of the same name at one place do not go, regardless of case."""
    rows = db.scalars(
        select(DesignFolder.name).where(
            DesignFolder.owner_id == owner,
            DesignFolder.trashed_at.is_(None),
            DesignFolder.parent_id.is_(None) if parent_id is None else DesignFolder.parent_id == parent_id,
            DesignFolder.id != (besides or ""),
        )
    )
    wanted = fold(name)
    return any(fold(existing) == wanted for existing in rows)


def _taken_error() -> Exception:
    return error("folder_name_taken", "A folder of this name is already there.", 409)


@dataclass(frozen=True)
class FolderCounts:
    own: int
    total: int


def folder_tree(db: Session, owner: int) -> dict[str, Any]:
    """The live folders with the number of their designs, own and with every folder below ("5 (9)"),
    alphabetically, and the numbers of the sidebar: all designs and the trash."""
    rows = _live_folders(db, owner)
    own: dict[str | None, int] = dict(
        db.execute(
            select(Design.folder_id, func.count())
            .where(Design.owner_id == owner, Design.trashed_at.is_(None))
            .group_by(Design.folder_id)
        ).all()
    )
    children = _children(rows)
    totals: dict[str, int] = {}

    def total(folder_id: str) -> int:
        if folder_id not in totals:
            # A tree of a few hundred folders, at most a few dozen deep: plain recursion is fine.
            totals[folder_id] = own.get(folder_id, 0) + sum(total(child.id) for child in children.get(folder_id, []))
        return totals[folder_id]

    folders = [
        {
            "id": row.id,
            "parent_id": row.parent_id,
            "name": row.name,
            **folder_look(row),
            "designs": own.get(row.id, 0),
            "designs_total": total(row.id),
        }
        for row in sorted(rows, key=lambda row: sort_key(row.name))
    ]
    from . import brands, sharing

    return {
        "folders": folders,
        "designs": sum(own.values()),
        "shared": sharing.shared_count(db, owner),
        "brands": brands.count(db, owner),
        "trash": trash_count(db, owner),
        "trash_days": trash_days(db),
    }


def create_folder(db: Session, owner: int, name: str, parent_id: str | None, *, icon: str = "",
                  color: str = "") -> DesignFolder:
    name = clean_name(name, FOLDER_NAME_MAX)
    icon, color = folder_icon(icon), folder_color(color)
    if parent_id is not None:
        _folder(db, owner, parent_id)
    if _name_taken(db, owner, parent_id, name):
        raise _taken_error()
    row = DesignFolder(id=document.new_id(), owner_id=owner, parent_id=parent_id, name=name, icon=icon, color=color)
    db.add(row)
    db.commit()
    return row


def rename_folder(db: Session, owner: int, folder_id: str, name: str, *, commit: bool = True) -> DesignFolder:
    row = _folder(db, owner, folder_id)
    name = clean_name(name, FOLDER_NAME_MAX)
    if _name_taken(db, owner, row.parent_id, name, besides=row.id):
        raise _taken_error()
    row.name = name
    row.updated_at = utcnow()
    if commit:
        db.commit()
    return row


def change_folder(db: Session, owner: int, folder_id: str, *, name: str | None = None, icon: str | None = None,
                  color: str | None = None) -> DesignFolder:
    """Rename, symbol and colour ("Symbol und Farbe …"); what is not given stays. Nothing is stored when one of them
    is refused."""
    if icon is not None:
        icon = folder_icon(icon)
    if color is not None:
        color = folder_color(color)
    if name is not None:
        row = rename_folder(db, owner, folder_id, name, commit=False)
    else:
        row = _folder(db, owner, folder_id)
    if icon is not None:
        row.icon = icon
    if color is not None:
        row.color = color
    row.updated_at = utcnow()
    db.commit()
    return row


def move_folder(db: Session, owner: int, folder_id: str, parent_id: str | None) -> DesignFolder:
    """With all its folders and designs; never into itself or a folder below it. A folder trashed
    meanwhile in another window is not found: nothing moves, nothing is lost."""
    row = _folder(db, owner, folder_id)
    if parent_id is not None:
        _folder(db, owner, parent_id)
        if parent_id in _subtree(_live_folders(db, owner), row.id):
            raise error("folder_into_itself", "A folder cannot go into itself or a folder below it.", 409)
    if row.parent_id == parent_id:
        return row
    if _name_taken(db, owner, parent_id, row.name, besides=row.id):
        raise _taken_error()
    row.parent_id = parent_id
    row.updated_at = utcnow()
    db.commit()
    return row


def folder_impact(db: Session, owner: int, folder_id: str) -> dict[str, int]:
    """What goes into the trash with a folder: its folders and designs below it (the question before it goes)."""
    row = _folder(db, owner, folder_id)
    inside = _subtree(_live_folders(db, owner), row.id)
    designs = db.scalar(
        select(func.count())
        .select_from(Design)
        .where(Design.owner_id == owner, Design.trashed_at.is_(None), Design.folder_id.in_(inside))
    )
    return {"folders": len(inside) - 1, "designs": int(designs or 0), "trash_days": trash_days(db)}


def trash_folder(db: Session, owner: int, folder_id: str) -> dict[str, int]:
    """The folder with everything below it as one entry of the trash."""
    row = _folder(db, owner, folder_id)
    inside = _subtree(_live_folders(db, owner), row.id)
    now = utcnow()
    db.execute(
        update(DesignFolder)
        .where(DesignFolder.owner_id == owner, DesignFolder.id.in_(inside))
        .values(trashed_at=now, trash_root=row.id)
    )
    moved = db.execute(
        update(Design)
        .where(Design.owner_id == owner, Design.trashed_at.is_(None), Design.folder_id.in_(inside))
        .values(trashed_at=now, trash_root=row.id)
    )
    db.commit()
    return {"folders": len(inside) - 1, "designs": int(moved.rowcount or 0)}  # type: ignore[attr-defined]


# ---- Designs ---------------------------------------------------------------------------------------------------------


def _design(db: Session, owner: int, design_id: str, *, live: bool = True) -> Design:
    row = db.get(Design, design_id)
    if row is None or row.owner_id != owner or (live and row.trashed_at is not None):
        raise error("not_found", "Not found.", 404)
    return row


#: For a list of designs: the whole document (up to 8 MB each) and the words to search stay in the database; a tile
#: shows the preview. Read anyway, they would be loaded one design at a time.
WITHOUT_DOCUMENT = (defer(Design.document), defer(Design.search_text))


def summary(row: Design, folders: dict[str, str] | None = None,
            badges: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    """What a tile and a row of the list show, with the owner's badges of sharing."""
    badge = (badges or {}).get(row.id, {})
    return {
        "id": row.id,
        "name": row.name,
        "folder_id": row.folder_id,
        "folder_name": (folders or {}).get(row.folder_id or "", None),
        "format_key": row.format_key,
        "format_group": row.format_group,
        "width": row.width,
        "height": row.height,
        "unit": row.unit,
        "pages": row.pages,
        "source": row.source,
        "created_at": row.created_at.isoformat(),
        "updated_at": row.updated_at.isoformat(),
        "preview": json.loads(row.preview) if row.preview else None,
        "shared_with": badge.get("shared_with", []),
        "guest_link": bool(badge.get("guest_link", False)),
    }


def full(row: Design, level: str = "owner", badges: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    """The design for the workbench, with the asking account's level and, given its badges, whether it
    has a link for guests ("Link für Gäste kopieren" on a phone)."""
    return {**summary(row, badges=badges), "document": document.loads(row.document), "revision": row.revision,
            "level": level}


def _like(text: str) -> str:
    return "%" + fold(text).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def list_designs(
    db: Session,
    owner: int,
    *,
    folder_id: str | None = None,
    query: str = "",
    group: str = "",
    sort: str = "updated",
    offset: int = 0,
    limit: int = 60,
    favorites_only: bool = False,
) -> dict[str, Any]:
    """All own designs ("Meine Designs") or those of one folder, found by name and text, of one
    group of formats, in the chosen order; a page of them and how many there are. Each says whether it
    is one of the account's favourites; ``favorites_only`` keeps just those."""
    from . import favorites

    where = [Design.owner_id == owner, Design.trashed_at.is_(None)]
    if favorites_only:
        where.append(Design.id.in_(favorites.ids_of(owner, "design")))
    if folder_id is not None:
        _folder(db, owner, folder_id)
        where.append(Design.folder_id == folder_id)
    if query.strip():
        needle = _like(query.strip())
        where.append(
            or_(func.nx_fold(Design.name).like(needle, escape="\\"), Design.search_text.like(needle, escape="\\"))
        )
    if group:
        where.append(Design.format_group == group)
    order = {
        "updated": (Design.updated_at.desc(), Design.id),
        "created": (Design.created_at.desc(), Design.id),
        "name": (func.nx_sort(Design.name), Design.id),
    }[sort if sort in SORTS else "updated"]
    total = db.scalar(select(func.count()).select_from(Design).where(*where)) or 0
    rows = db.scalars(select(Design).options(*WITHOUT_DOCUMENT).where(*where).order_by(*order)
                      .offset(max(offset, 0)).limit(limit)).all()
    names = {row.id: row.name for row in _live_folders(db, owner)} if folder_id is None else {}
    from . import sharing

    found = sharing.badges(db, [row.id for row in rows])
    starred = favorites.ids(db, owner, "design")
    return {"items": [{**summary(row, names, found), "favorite": row.id in starred} for row in rows],
            "total": int(total)}


def _store(row: Design, doc: dict[str, Any]) -> None:
    row.document = document.dumps(doc)
    row.pages = len(doc["pages"])
    row.search_text = fold(document.texts(doc))
    row.preview = json.dumps(document.preview(doc), ensure_ascii=False, separators=(",", ":"))


def _same_request(db: Session, owner: int, request_id: str | None) -> Design | None:
    if not request_id:
        return None
    return db.scalar(select(Design).where(Design.owner_id == owner, Design.request_id == request_id))


def _add(db: Session, row: Design, request_id: str | None) -> Design:
    """One design for one request, also when a double click sends it twice at once."""
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        again = _same_request(db, row.owner_id, request_id)
        if again is None:
            raise
        return again
    return row


def create_design(
    db: Session,
    owner: int,
    *,
    name: str,
    folder_id: str | None,
    format_key: str | None,
    width: float | None,
    height: float | None,
    unit: str | None,
    request_id: str | None,
    elements: list[dict[str, Any]] | None = None,
) -> Design:
    """A new design with one page in the open folder, else at the top, in a format or an own size; the page empty or
    with ``elements``."""
    earlier = _same_request(db, owner, request_id)
    if earlier is not None:
        return earlier
    name = clean_name(name, DESIGN_NAME_MAX)
    fmt, group = formats.resolve(format_key, width, height, unit)
    if folder_id is not None:
        _folder(db, owner, folder_id)
    may_write()
    row = Design(
        id=document.new_id(),
        owner_id=owner,
        folder_id=folder_id,
        name=name,
        format_key=fmt["key"],
        format_group=group,
        width=fmt["width"],
        height=fmt["height"],
        unit=fmt["unit"],
        request_id=request_id or None,
    )
    doc = document.new_document(fmt)
    if elements:
        doc["pages"][0]["elements"] = elements
        doc = document.check(doc)
    _store(row, doc)
    return _add(db, row, request_id)


def get_design(db: Session, owner: int, design_id: str) -> Design:
    return _design(db, owner, design_id)


def reach(db: Session, account: int, design_id: str, need: str = "read", *, live: bool = True) -> tuple[Design, str]:
    """A design of the account or one shared with it, as ``need`` asks, and its level."""
    from . import sharing

    return sharing.reach_design(db, account, design_id, need, live=live)


def _own(db: Session, owner: int, design_id: str) -> Design:
    """Only the owner moves and deletes a design; others with access are refused as such."""
    row, level = reach(db, owner, design_id)
    if level != "owner":
        raise error("only_owner", "Only the owner can do this.", 403)
    return row


def rename_design(db: Session, owner: int, design_id: str, name: str) -> Design:
    row, _level = reach(db, owner, design_id, "edit")
    row.name = clean_name(name, DESIGN_NAME_MAX)
    row.updated_at = utcnow()
    db.commit()
    return row


def move_design(db: Session, owner: int, design_id: str, folder_id: str | None) -> Design:
    row = _own(db, owner, design_id)
    if folder_id is not None:
        _folder(db, owner, folder_id)
    row.folder_id = folder_id
    db.commit()
    return row


def _copy(db: Session, source: Design, *, name: str, doc: dict[str, Any], group: str, request_id: str | None,
          owner: int | None = None) -> Design:
    """A new design from ``source``: next to it for its owner, at the top of "Meine Designs" for anybody else it is
    shared with."""
    owner = source.owner_id if owner is None else owner
    earlier = _same_request(db, owner, request_id)
    if earlier is not None:
        return earlier
    may_write()
    fmt = doc["format"]
    row = Design(
        id=document.new_id(),
        owner_id=owner,
        folder_id=source.folder_id if owner == source.owner_id else None,
        name=clean_name(name, DESIGN_NAME_MAX),
        format_key=fmt["key"],
        format_group=group,
        width=fmt["width"],
        height=fmt["height"],
        unit=fmt["unit"],
        source=source.source,
        request_id=request_id or None,
    )
    _store(row, doc)
    return _add(db, row, request_id)


def copy_design(db: Session, owner: int, design_id: str, name: str, request_id: str | None,
                doc_in: Any = None) -> Design:
    """"Kopie anlegen": in the same folder as the original. With a document of the workbench, that one: the
    changes of a window that lost the design to somebody else land in the copy. A design in the
    trash can still be copied from the workbench that has it open."""
    row, _level = reach(db, owner, design_id, live=False)
    group = row.format_group
    if doc_in is None:
        doc = document.loads(row.document)
    else:
        # The workbench's own state may be in another format ("Im Design ändern"): its format as a save takes it.
        doc = document.check(doc_in)
        doc["format"], group = _format_of(doc["format"])
    for page in doc["pages"]:
        page["id"] = document.new_id("p")
    return _copy(db, row, name=name, doc=doc, group=group, request_id=request_id, owner=owner)


def reformat_design(
    db: Session,
    owner: int,
    design_id: str,
    *,
    name: str,
    format_key: str | None,
    width: float | None,
    height: float | None,
    unit: str | None,
    request_id: str | None,
) -> Design:
    """"Format ändern": an adapted copy in the new format next to the original, which stays as it is. The copy is
    made in one transaction: all of it or nothing."""
    row, _level = reach(db, owner, design_id)
    fmt, group = formats.resolve(format_key, width, height, unit)
    doc = document.adapt(document.loads(row.document), fmt)
    return _copy(db, row, name=name, doc=doc, group=group, request_id=request_id, owner=owner)


def adapted(db: Session, owner: int, design_id: str, doc: Any, format_key: str | None, width: float | None,
            height: float | None, unit: str | None) -> dict[str, Any]:
    """"Format ändern › Im Design ändern": the workbench's document adapted to another format, for the
    workbench to take as one step it can undo. Nothing is stored here."""
    reach(db, owner, design_id, "edit", live=False)
    checked = document.check(doc)
    fmt, _group = formats.resolve(format_key, width, height, unit)
    return document.adapt(checked, fmt)


def _format_of(fmt: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """The format a document of the workbench names, and its group: a predefined one only when its size is that
    format's, else an own size (``invalid_size`` outside the bounds)."""
    known = formats.by_key(fmt["key"]) if fmt.get("key") else None
    same = known is not None and (known["width"], known["height"], known["unit"]) == \
        (fmt["width"], fmt["height"], fmt["unit"])
    return formats.resolve(fmt["key"] if same else None, fmt["width"], fmt["height"], fmt["unit"])


def save_document(db: Session, owner: int, design_id: str, doc: Any, source: str | None = None, *,
                  checked: bool = False) -> Design:
    """What the workbench changed. A document in another format changes the design's format: "Format ändern › Im
    Design ändern" and its undo. A design put into the trash meanwhile still takes what was waiting. Something pasted
    from Canva marks the design for good, also once those elements are gone. ``checked``: the caller ran
    ``document.check`` already."""
    row, _level = reach(db, owner, design_id, "edit", live=False)
    checked_doc = doc if checked else document.check(doc)
    fmt = checked_doc["format"]
    if (fmt["width"], fmt["height"], fmt["unit"]) != (row.width, row.height, row.unit):
        resolved, group = _format_of(fmt)
        row.format_key, row.format_group = resolved["key"], group
        row.width, row.height, row.unit = resolved["width"], resolved["height"], resolved["unit"]
        checked_doc["format"] = resolved
    may_write()
    _store(row, checked_doc)
    if source == "canva":
        row.source = "canva"
    row.revision += 1
    row.updated_at = utcnow()
    db.commit()
    return row


def trash_design(db: Session, owner: int, design_id: str) -> Design:
    """Into the trash without a question; only by the owner."""
    row = _own(db, owner, design_id)
    row.trashed_at = utcnow()
    row.trash_root = None
    db.commit()
    return row


# ---- Trash -----------------------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class TrashKind:
    """Another kind of entry in the same trash with the same period (brand sets)."""

    entries: Callable[[Session, int, int], list[dict[str, Any]]]
    count: Callable[[Session, int], int]
    restore: Callable[[Session, int, str], dict[str, Any]]
    #: Removes for good without committing.
    purge: Callable[[Session, int, str], None]
    empty: Callable[[Session, int], int]
    expire: Callable[[Session, datetime], int]


TRASH_KINDS: dict[str, TrashKind] = {}


def _entries(db: Session, owner: int) -> tuple[list[Design], list[DesignFolder]]:
    designs = list(
        db.scalars(
            select(Design).options(*WITHOUT_DOCUMENT)
            .where(Design.owner_id == owner, Design.trashed_at.is_not(None), Design.trash_root.is_(None))
        )
    )
    folders = list(
        db.scalars(
            select(DesignFolder).where(
                DesignFolder.owner_id == owner,
                DesignFolder.trashed_at.is_not(None),
                DesignFolder.trash_root == DesignFolder.id,
            )
        )
    )
    return designs, folders


def trash_count(db: Session, owner: int) -> int:
    designs = db.scalar(
        select(func.count())
        .select_from(Design)
        .where(Design.owner_id == owner, Design.trashed_at.is_not(None), Design.trash_root.is_(None))
    )
    folders = db.scalar(
        select(func.count())
        .select_from(DesignFolder)
        .where(
            DesignFolder.owner_id == owner,
            DesignFolder.trashed_at.is_not(None),
            DesignFolder.trash_root == DesignFolder.id,
        )
    )
    return int(designs or 0) + int(folders or 0) + sum(kind.count(db, owner) for kind in TRASH_KINDS.values())


def days_left(trashed_at: datetime, days: int, now: datetime | None = None) -> int:
    """Whole days until the entry goes, by the server's clock; 0 on its last day."""
    now = now or datetime.now(UTC)
    remaining = (trashed_at + timedelta(days=days) - now).total_seconds() / 86400
    return max(0, math.ceil(remaining) - 1) if remaining > 0 else 0


def _origin(db: Session, owner: int, parent_id: str | None, origin_name: str | None = None) -> dict[str, Any]:
    """Where an entry comes back to: its folder, or the top when there is none or it is gone."""
    if parent_id is None:
        return {"name": origin_name, "gone": origin_name is not None}
    row = db.get(DesignFolder, parent_id)
    if row is None or row.owner_id != owner:
        return {"name": None, "gone": True}
    return {"name": row.name, "gone": row.trashed_at is not None}


def trash_list(db: Session, owner: int) -> dict[str, Any]:
    days = trash_days(db)
    designs, folders = _entries(db, owner)
    entries: list[dict[str, Any]] = []
    for row in designs:
        assert row.trashed_at is not None
        entries.append(
            {
                "kind": "design",
                **summary(row),
                "trashed_at": row.trashed_at.isoformat(),
                "days_left": days_left(row.trashed_at, days),
                "origin": _origin(db, owner, row.folder_id, row.origin_name),
            }
        )
    for folder in folders:
        assert folder.trashed_at is not None
        inside = db.scalar(
            select(func.count()).select_from(Design).where(Design.owner_id == owner, Design.trash_root == folder.id)
        )
        entries.append(
            {
                "kind": "folder",
                "id": folder.id,
                "name": folder.name,
                **folder_look(folder),
                "designs": int(inside or 0),
                "trashed_at": folder.trashed_at.isoformat(),
                "days_left": days_left(folder.trashed_at, days),
                "origin": _origin(db, owner, folder.parent_id, folder.origin_name),
            }
        )
    for kind in TRASH_KINDS.values():
        entries.extend(kind.entries(db, owner, days))
    entries.sort(key=lambda entry: entry["trashed_at"], reverse=True)
    return {"entries": entries, "trash_days": days}


def _free_name(db: Session, owner: int, parent_id: str | None, name: str, besides: str) -> str:
    """A folder that comes back to a place with one of its name gets "(2)", "(3)" ...."""
    if not _name_taken(db, owner, parent_id, name, besides=besides):
        return name
    number = 2
    while True:
        suffix = f" ({number})"
        candidate = name[: FOLDER_NAME_MAX - len(suffix)] + suffix
        if not _name_taken(db, owner, parent_id, candidate, besides=besides):
            return candidate
        number += 1


def _live_parent(db: Session, owner: int, parent_id: str | None) -> str | None:
    if parent_id is None:
        return None
    row = db.get(DesignFolder, parent_id)
    return parent_id if row is not None and row.owner_id == owner and row.trashed_at is None else None


def restore(db: Session, owner: int, kind: str, entry_id: str) -> dict[str, Any]:
    """An entry back at its place, a folder with everything in it; its place gone, at the top. Twice in
    a row it comes back once."""
    if kind in TRASH_KINDS:
        return TRASH_KINDS[kind].restore(db, owner, entry_id)
    if kind == "design":
        row = db.get(Design, entry_id)
        if row is None or row.owner_id != owner:
            raise error("not_found", "Not found.", 404)
        if row.trashed_at is None:
            return {"kind": kind, "id": row.id, "folder_id": row.folder_id}
        if row.trash_root is not None:
            raise error("not_found", "Not found.", 404)
        row.folder_id = _live_parent(db, owner, row.folder_id)
        row.trashed_at = None
        row.origin_name = None
        db.commit()
        return {"kind": kind, "id": row.id, "folder_id": row.folder_id}
    if kind != "folder":
        raise error("not_found", "Not found.", 404)
    folder = db.get(DesignFolder, entry_id)
    if folder is None or folder.owner_id != owner:
        raise error("not_found", "Not found.", 404)
    if folder.trashed_at is None:
        return {"kind": kind, "id": folder.id, "folder_id": folder.parent_id, "name": folder.name}
    if folder.trash_root != folder.id:
        raise error("not_found", "Not found.", 404)
    parent = _live_parent(db, owner, folder.parent_id)
    folder.parent_id = parent
    folder.origin_name = None
    folder.name = _free_name(db, owner, parent, folder.name, folder.id)
    db.execute(
        update(DesignFolder)
        .where(DesignFolder.owner_id == owner, DesignFolder.trash_root == folder.id)
        .values(trashed_at=None, trash_root=None)
    )
    db.execute(
        update(Design)
        .where(Design.owner_id == owner, Design.trash_root == folder.id)
        .values(trashed_at=None, trash_root=None)
    )
    db.commit()
    return {"kind": kind, "id": folder.id, "folder_id": parent, "name": folder.name}


def _purge_folder(db: Session, owner: int, root: str) -> None:
    # Entries of their own that lay in one of these folders keep its name.
    gone = {row.id: row.name for row in db.scalars(
        select(DesignFolder).where(DesignFolder.owner_id == owner, DesignFolder.trash_root == root))}
    if gone:
        for row in db.scalars(select(Design).where(Design.owner_id == owner, Design.folder_id.in_(gone),
                                                   or_(Design.trash_root.is_(None), Design.trash_root != root))):
            row.origin_name = gone[row.folder_id or ""]
        for folder in db.scalars(select(DesignFolder).where(DesignFolder.owner_id == owner,
                                                            DesignFolder.parent_id.in_(gone),
                                                            DesignFolder.trash_root != root)):
            folder.origin_name = gone[folder.parent_id or ""]
        db.flush()
    db.execute(delete(Design).where(Design.owner_id == owner, Design.trash_root == root))
    # Children before parents is not needed: the parent column of the others empties itself (SET NULL).
    db.execute(delete(DesignFolder).where(DesignFolder.owner_id == owner, DesignFolder.trash_root == root))


def purge(db: Session, owner: int, kind: str, entry_id: str) -> None:
    """"Endgültig löschen": not to be undone."""
    if kind == "design":
        row = db.get(Design, entry_id)
        if row is None or row.owner_id != owner or row.trashed_at is None or row.trash_root is not None:
            raise error("not_found", "Not found.", 404)
        db.delete(row)
    elif kind == "folder":
        folder = db.get(DesignFolder, entry_id)
        if folder is None or folder.owner_id != owner or folder.trash_root != folder.id:
            raise error("not_found", "Not found.", 404)
        _purge_folder(db, owner, folder.id)
    elif kind in TRASH_KINDS:
        TRASH_KINDS[kind].purge(db, owner, entry_id)
    else:
        raise error("not_found", "Not found.", 404)
    db.commit()


def empty_trash(db: Session, owner: int) -> int:
    designs, folders = _entries(db, owner)
    for folder in folders:
        _purge_folder(db, owner, folder.id)
    for row in designs:
        db.delete(row)
    others = sum(kind.empty(db, owner) for kind in TRASH_KINDS.values())
    db.commit()
    return len(designs) + len(folders) + others


def purge_expired(db: Session, now: datetime | None = None) -> int:
    """Entries older than the operator's period, of every account, go for good, by the server's
    clock."""
    limit = (now or datetime.now(UTC)) - timedelta(days=trash_days(db))
    gone = 0
    for folder in db.scalars(
        select(DesignFolder).where(
            DesignFolder.trashed_at.is_not(None),
            DesignFolder.trash_root == DesignFolder.id,
            DesignFolder.trashed_at <= limit,
        )
    ).all():
        _purge_folder(db, folder.owner_id, folder.id)
        gone += 1
    result = db.execute(
        delete(Design).where(
            and_(Design.trashed_at.is_not(None), Design.trash_root.is_(None), Design.trashed_at <= limit)
        )
    )
    gone += int(result.rowcount or 0)  # type: ignore[attr-defined]
    for kind in TRASH_KINDS.values():
        gone += kind.expire(db, limit)
    db.commit()
    return gone


# ---- What an account chose -------------------------------------------------------------------------------------------


def prefs(db: Session, owner: int) -> DesignPrefs:
    row = db.get(DesignPrefs, owner)
    return row or DesignPrefs(account_id=owner, sort="updated", view="tiles", tool="")


def save_prefs(db: Session, owner: int, changes: dict[str, Any]) -> DesignPrefs:
    row = db.get(DesignPrefs, owner)
    if row is None:
        row = DesignPrefs(account_id=owner, sort="updated", view="tiles", tool="")
        db.add(row)
    for key, allowed in (("sort", SORTS), ("view", VIEWS), ("tool", TOOLS)):
        value = changes.get(key)
        if value is None:
            continue
        if value not in allowed:
            raise error("invalid_input", "The input is not valid.", 422, fields=[key])
        setattr(row, key, value)
    if changes.get("single_keys") is not None:
        row.single_keys = bool(changes["single_keys"])
    db.commit()
    return row


# ---- For the accounts side -------------------------------------------------------------------------------------------


def counts(db: Session, owner: int) -> tuple[int, int, int]:
    """Designs and folders an account has (live and in the trash: deleting the account takes both) and the bytes of
    their documents, the earlier versions of them included."""
    from ..models_designs import DesignVersion

    designs, size = db.execute(
        select(func.count(), func.coalesce(func.sum(func.length(Design.document) + func.length(Design.preview)), 0))
        .where(Design.owner_id == owner)
    ).one()
    kept = db.scalar(
        select(func.coalesce(func.sum(func.length(DesignVersion.document) + func.length(DesignVersion.preview)), 0))
        .join(Design, Design.id == DesignVersion.design_id).where(Design.owner_id == owner)
    )
    folders = db.scalar(select(func.count()).select_from(DesignFolder).where(DesignFolder.owner_id == owner))
    return int(designs), int(folders or 0), int(size) + int(kept or 0)


_installed = False


# Public names for "Design als Datei" and the gallery.
folder_of = _folder
store = _store
add = _add
same_request = _same_request


def _purge_job() -> None:
    from ..db import SessionLocal

    with SessionLocal() as db:
        purge_expired(db)


def _counter(db: Session, account_id: int) -> Any:
    from .account_cleanup import Counts

    designs, folders, size = counts(db, account_id)
    return Counts(designs=designs, folders=folders, bytes=size)


def install() -> None:
    """The trash empties itself after the operator's period; the accounts side learns the numbers."""
    global _installed
    if _installed:
        return
    _installed = True
    from . import account_cleanup, cleanup

    cleanup.register("design-trash", _purge_job, every=3600)
    account_cleanup.register_counter(_counter)
