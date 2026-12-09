"""Brand sets: logos, colours and fonts in one place, several per account, shared at ``read`` or ``edit``.

- **Who does what:** the owner everything; ``edit`` changes contents, renames and uploads fonts; ``read`` only uses the
  set in the workbench. Only the owner shares (the module's dialog, levels ``read`` and ``edit``), moves
  the set into the trash and back.
- **Designs never point at a set**: the workbench copies a colour, an image id or a font family into the
  document. A set may change, rest in the trash or go for good, and every design stays as it was.
- **Uploaded fonts**: TTF, OTF and WOFF2 up to 20 MB a file. A font is a family of its own named
  ``nd-<id>`` in documents, with one file per weight and style; files of the same family (the name inside the file)
  join one font. The files stay on the server when the font leaves its set, so designs keep drawing with it; its
  address is the font's random id, which only a set or a design that uses it gives away.
- **The trash** is the one of designs (``designs.TRASH_KINDS``): the same period, "Wiederherstellen" brings the set
  back with every share.
"""

from __future__ import annotations

import hashlib
import io
import logging
import re
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..errors import error
from ..models import Account, utcnow
from ..models_brands import BrandFont, BrandFontFile, BrandItem, BrandSet, BrandUse
from ..models_sharing import DesignShare
from . import designs, document, fonts, images, sharing

logger = logging.getLogger("nexdesign.brands")

NAME_MAX = 120
FONT_NAME_MAX = 120
#: The largest font file.
FONT_MAX_BYTES = 20 * 1024 * 1024
KINDS = ("logo", "color", "font")
ROLES = ("heading", "subheading", "body", "")
UPLOADED = "nd-"
_COLOR = re.compile(r"#[0-9a-f]{6}")
_FONT_ID = re.compile(r"[0-9a-f]{32}")
MEDIA = {"ttf": "font/ttf", "otf": "font/otf", "woff2": "font/woff2"}
_MAGIC = {b"\x00\x01\x00\x00": "ttf", b"true": "ttf", b"OTTO": "otf", b"wOF2": "woff2"}


def font_family(font_id: str) -> str:
    return UPLOADED + font_id


def font_id_of(family: str) -> str | None:
    """The id of an uploaded font from its family, None for any other family."""
    if family.startswith(UPLOADED) and _FONT_ID.fullmatch(family[len(UPLOADED):]):
        return family[len(UPLOADED):]
    return None


# ---- Reading font files ----------------------------------------------------------------------------------------------


def font_refused(name: str) -> Exception:
    """The same sentence for every reason: no font, damaged, another kind (TTC, WOFF) or too large."""
    return error("font_refused", "This file does not work: nexdesign takes TTF, OTF and WOFF2 up to 20 MB.", 422,
                 name=name)


@dataclass(frozen=True)
class FontFile:
    format: str
    family: str
    weight: int
    style: str


def read_font(data: bytes, name: str) -> FontFile:
    """The kind, family, weight and style of a font file; ``font_refused`` for anything else."""
    if not data or len(data) > FONT_MAX_BYTES:
        raise font_refused(name)
    kind = _MAGIC.get(data[:4])
    if kind is None:
        raise font_refused(name)
    try:
        from fontTools.ttLib import TTFont

        font = TTFont(io.BytesIO(data), lazy=False)
        if (font.flavor or "") not in ("", "woff2") or (font.flavor == "woff2") != (kind == "woff2"):
            raise ValueError("flavor")
        family = (font["name"].getBestFamilyName() or "").strip() if "name" in font else ""
        if not font.getBestCmap():
            raise ValueError("no letters")
        weight = int(font["OS/2"].usWeightClass) if "OS/2" in font else 400
        italic = bool(font["OS/2"].fsSelection & 1) if "OS/2" in font else False
        italic = italic or bool(font["head"].macStyle & 2)
        if "OS/2" not in font and font["head"].macStyle & 1:
            weight = 700
    except Exception as problem:  # noqa: BLE001 - whatever breaks in a file somebody brought: not a font for us
        logger.info("Font file refused name=%r: %s", name[:80], type(problem).__name__)
        raise font_refused(name) from None
    weight = min(900, max(100, round(weight / 100) * 100)) if weight else 400
    family = "".join(char for char in family if char.isprintable())[:200]
    return FontFile(format=kind, family=family, weight=weight, style="italic" if italic else "normal")


# ---- Who reaches what --------------------------------------------------------------------------------------------


def level_of(db: Session, account_id: int, row: BrandSet) -> str | None:
    """``owner``, ``edit``, ``read`` or None. Others reach no set in the trash or of a deleted owner."""
    if row.owner_id == account_id:
        return sharing.OWNER
    if row.trashed_at is not None or sharing._owner_gone(db, row.owner_id):
        return None
    return db.scalar(select(DesignShare.level).where(DesignShare.account_id == account_id,
                                                     DesignShare.brand_id == row.id))


def reach(db: Session, account_id: int, brand_id: str, need: str = "read") -> tuple[BrandSet, str]:
    row = db.get(BrandSet, brand_id) if brand_id and len(brand_id) <= 32 else None
    if row is None or row.trashed_at is not None:
        raise error("not_found", "Not found.", 404)
    level = level_of(db, account_id, row)
    if level is None:
        raise error("not_found", "Not found.", 404)
    if not sharing.allows(level, need):
        raise error("not_allowed", "You may not do this with this brand set.", 403)
    return row, level


def _own(db: Session, account_id: int, brand_id: str) -> BrandSet:
    row, level = reach(db, account_id, brand_id)
    if level != sharing.OWNER:
        raise error("only_owner", "Only the owner can do this.", 403)
    return row


# ---- Reading -----------------------------------------------------------------------------------------------------


def _name(row: Account | None) -> str:
    return (row.display_name or row.name) if row is not None else ""


def _items(db: Session, brand_ids: list[str]) -> dict[str, list[BrandItem]]:
    found: dict[str, list[BrandItem]] = {key: [] for key in brand_ids}
    if brand_ids:
        for item in db.scalars(select(BrandItem).where(BrandItem.brand_id.in_(brand_ids))
                               .order_by(BrandItem.position, BrandItem.created_at, BrandItem.id)):
            found[item.brand_id].append(item)
    return found


def _uploaded(db: Session, font_ids: list[str]) -> dict[str, tuple[BrandFont, int]]:
    if not font_ids:
        return {}
    cuts = dict(db.execute(select(BrandFontFile.font_id, func.count()).where(BrandFontFile.font_id.in_(font_ids))
                           .group_by(BrandFontFile.font_id)).all())
    return {row.id: (row, int(cuts.get(row.id, 0)))
            for row in db.scalars(select(BrandFont).where(BrandFont.id.in_(font_ids)))}


def _summaries(db: Session, account_id: int, rows: list[tuple[BrandSet, str]]) -> list[dict[str, Any]]:
    ids = [row.id for row, _level in rows]
    items = _items(db, ids)
    uploaded = _uploaded(db, [found for item in (one for many in items.values() for one in many)
                              if item.kind == "font" and (found := font_id_of(item.value))])
    owners = {row.id: row for row in db.scalars(select(Account).where(
        Account.id.in_({row.owner_id for row, _level in rows})))} if rows else {}
    uses = dict(db.execute(select(BrandUse.brand_id, BrandUse.used_at).where(
        BrandUse.account_id == account_id, BrandUse.brand_id.in_(ids))).all()) if ids else {}
    people: dict[str, list[dict[str, str]]] = {}
    own_ids = [row.id for row, level in rows if level == sharing.OWNER]
    if own_ids:
        for brand_id, level, shown, name in db.execute(
            select(DesignShare.brand_id, DesignShare.level, Account.display_name, Account.name)
            .join(Account, Account.id == DesignShare.account_id)
            .where(DesignShare.brand_id.in_(own_ids), Account.deleted_at.is_(None))
            .order_by(DesignShare.created_at, DesignShare.id)
        ):
            people.setdefault(brand_id, []).append({"name": shown or name, "level": level})
    out = []
    for row, level in rows:
        logos, colors, fonts_ = [], [], []
        for item in items[row.id]:
            if item.kind == "logo":
                logos.append({"id": item.id, "image": item.value})
            elif item.kind == "color":
                colors.append({"id": item.id, "value": item.value})
            elif item.kind == "font":
                font_id = font_id_of(item.value)
                entry = {"id": item.id, "family": item.value, "role": item.role, "source": "google",
                         "name": item.value, "file_name": "", "cuts": 0}
                if font_id is not None:
                    found = uploaded.get(font_id)
                    entry.update(source="upload", name=found[0].name if found else item.value,
                                 file_name=found[0].file_name if found else "", cuts=found[1] if found else 0)
                fonts_.append(entry)
        used = uses.get(row.id)
        out.append({
            "id": row.id, "name": row.name, "level": level, "own": level == sharing.OWNER,
            "owner": "" if level == sharing.OWNER else _name(owners.get(row.owner_id)),
            "shared_with": people.get(row.id, []),
            "logos": logos, "colors": colors, "fonts": fonts_,
            "updated_at": row.updated_at.isoformat(), "used_at": used.isoformat() if used else None,
        })
    return out


def _visible(db: Session, account_id: int) -> list[tuple[BrandSet, str]]:
    own = [(row, sharing.OWNER) for row in db.scalars(
        select(BrandSet).where(BrandSet.owner_id == account_id, BrandSet.trashed_at.is_(None)))]
    shared = [(row, level) for row, level in db.execute(
        select(BrandSet, DesignShare.level)
        .join(DesignShare, DesignShare.brand_id == BrandSet.id)
        .join(Account, Account.id == BrandSet.owner_id)
        .where(DesignShare.account_id == account_id, BrandSet.trashed_at.is_(None), Account.deleted_at.is_(None))
    ).all()]
    rows = own + shared
    rows.sort(key=lambda pair: (designs.fold(pair[0].name), pair[0].created_at))
    return rows


def listing(db: Session, account_id: int) -> dict[str, Any]:
    """Every set the account sees, own and shared, each with its contents (the workbench)."""
    return {"sets": _summaries(db, account_id, _visible(db, account_id))}


def count(db: Session, account_id: int) -> int:
    """The number in the sidebar."""
    return len(_visible(db, account_id))


def get(db: Session, account_id: int, brand_id: str) -> dict[str, Any]:
    row, level = reach(db, account_id, brand_id)
    return _summaries(db, account_id, [(row, level)])[0]


# ---- Changing ----------------------------------------------------------------------------------------------------


def _touch(row: BrandSet) -> None:
    row.updated_at = utcnow()


def create(db: Session, account_id: int, name: str) -> dict[str, Any]:
    designs.may_write()
    row = BrandSet(id=document.new_id(), owner_id=account_id, name=designs.clean_name(name, NAME_MAX))
    db.add(row)
    db.commit()
    logger.info("Brand set made id=%s", row.id)
    return get(db, account_id, row.id)


def rename(db: Session, account_id: int, brand_id: str, name: str) -> dict[str, Any]:
    row, _level = reach(db, account_id, brand_id, "edit")
    row.name = designs.clean_name(name, NAME_MAX)
    _touch(row)
    db.commit()
    return get(db, account_id, brand_id)


def _next_position(db: Session, brand_id: str) -> int:
    return int(db.scalar(select(func.coalesce(func.max(BrandItem.position), -1)).where(
        BrandItem.brand_id == brand_id)) or 0) + 1


def _same(db: Session, brand_id: str, kind: str, value: str) -> BrandItem | None:
    return db.scalar(select(BrandItem).where(BrandItem.brand_id == brand_id, BrandItem.kind == kind,
                                             BrandItem.value == value))


def _insert(db: Session, row: BrandSet, kind: str, value: str, role: str = "") -> None:
    """One entry, once: a second of the same, also from a second click at the same moment, adds nothing."""
    if _same(db, row.id, kind, value) is not None:
        return
    db.add(BrandItem(id=document.new_id(), brand_id=row.id, kind=kind, value=value, role=role,
                     position=_next_position(db, row.id)))
    _touch(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


def add_item(db: Session, account_id: int, brand_id: str, kind: str, value: str) -> dict[str, Any]:
    """"Hinzufügen" of a logo (an image of "Eigene Bilder"), a colour (``#rrggbb``) or a Google font."""
    row, _level = reach(db, account_id, brand_id, "edit")
    designs.may_write()
    value = (value or "").strip()
    if kind == "color":
        value = value.lower()
        if len(value) == 4 and re.fullmatch(r"#[0-9a-f]{3}", value):
            value = "#" + "".join(char * 2 for char in value[1:])
        if not _COLOR.fullmatch(value):
            raise error("invalid_input", "The input is not valid.", 422, fields=["value"])
    elif kind == "logo":
        if not re.fullmatch(r"[0-9a-f]{32}", value):
            raise error("not_found", "Not found.", 404)
        images.info(db, value)
    elif kind == "font":
        # Uploaded fonts come in through the upload; here only fonts of the list.
        if value not in fonts._by_family():
            raise error("not_found", "Not found.", 404)
    else:
        raise error("invalid_input", "The input is not valid.", 422, fields=["kind"])
    _insert(db, row, kind, value)
    return get(db, account_id, brand_id)


def _item(db: Session, row: BrandSet, item_id: str) -> BrandItem:
    item = db.get(BrandItem, item_id) if item_id and len(item_id) <= 32 else None
    if item is None or item.brand_id != row.id:
        raise error("not_found", "Not found.", 404)
    return item


def remove_item(db: Session, account_id: int, brand_id: str, item_id: str) -> dict[str, Any]:
    """Out of the set; designs keep it. Removing what another removed a moment before is no error."""
    row, _level = reach(db, account_id, brand_id, "edit")
    item = db.get(BrandItem, item_id) if item_id and len(item_id) <= 32 else None
    if item is not None and item.brand_id == row.id:
        font_id = font_id_of(item.value) if item.kind == "font" else None
        if font_id is not None:
            # The font's files stay for the designs that use it; a new upload of the family starts a new font.
            db.execute(update(BrandFont).where(BrandFont.id == font_id, BrandFont.brand_id == row.id)
                       .values(brand_id=None))
        db.delete(item)
        _touch(row)
        db.commit()
    return get(db, account_id, brand_id)


def set_role(db: Session, account_id: int, brand_id: str, item_id: str, role: str) -> dict[str, Any]:
    """A font's role: "Überschrift", "Zwischenüberschrift", "Fließtext" or none."""
    row, _level = reach(db, account_id, brand_id, "edit")
    item = _item(db, row, item_id)
    if item.kind != "font" or role not in ROLES:
        raise error("invalid_input", "The input is not valid.", 422, fields=["role"])
    item.role = role
    _touch(row)
    db.commit()
    return get(db, account_id, brand_id)


def rename_font(db: Session, account_id: int, brand_id: str, item_id: str, name: str) -> dict[str, Any]:
    """The name of an uploaded font, taken from its file, can change."""
    row, _level = reach(db, account_id, brand_id, "edit")
    item = _item(db, row, item_id)
    font_id = font_id_of(item.value) if item.kind == "font" else None
    font = db.get(BrandFont, font_id) if font_id else None
    if font is None:
        raise error("not_found", "Not found.", 404)
    font.name = designs.clean_name(name, FONT_NAME_MAX)
    _touch(row)
    db.commit()
    return get(db, account_id, brand_id)


def _clean_file_name(name: str) -> str:
    text = "".join(char for char in name if char.isprintable()).strip()
    return text.rsplit("/", 1)[-1].rsplit("\\", 1)[-1][:255] or "Schrift"


def upload_font(db: Session, account_id: int, brand_id: str, file_name: str, data: bytes) -> dict[str, Any]:
    """One font file into the set: it joins the font of its family in this set as a further cut, or
    starts a font named like the family in the file. The same file twice stays once; a refused file changes
    nothing."""
    row, _level = reach(db, account_id, brand_id, "edit")
    file_name = _clean_file_name(file_name)
    found = read_font(data, file_name)
    designs.may_write()
    digest = hashlib.sha256(data).hexdigest()
    twice = db.scalar(select(BrandFontFile.id).join(BrandFont, BrandFont.id == BrandFontFile.font_id)
                      .where(BrandFont.brand_id == row.id, BrandFontFile.digest == digest))
    if twice is not None:
        return get(db, account_id, brand_id)
    font = None
    if found.family:
        for candidate in db.scalars(select(BrandFont).where(BrandFont.brand_id == row.id,
                                                            BrandFont.file_family == found.family)):
            if _same(db, row.id, "font", font_family(candidate.id)) is not None:
                font = candidate
                break
    if font is None:
        stem = file_name.rsplit(".", 1)[0] if "." in file_name else file_name
        name = "".join(char for char in (found.family or stem) if char.isprintable()).strip()[:FONT_NAME_MAX]
        font = BrandFont(id=secrets.token_hex(16), owner_id=row.owner_id, brand_id=row.id, name=name or "Schrift",
                         file_family=found.family, file_name=file_name)
        db.add(font)
        db.flush()
        db.add(BrandItem(id=document.new_id(), brand_id=row.id, kind="font", value=font_family(font.id), role="",
                         position=_next_position(db, row.id)))
    cut = db.scalar(select(BrandFontFile).where(BrandFontFile.font_id == font.id, BrandFontFile.weight == found.weight,
                                                BrandFontFile.style == found.style))
    if cut is None:
        db.add(BrandFontFile(font_id=font.id, weight=found.weight, style=found.style, format=found.format,
                             file_name=file_name, digest=digest, data=data))
    else:
        # A newer file of the same cut takes its place.
        cut.format, cut.file_name, cut.digest, cut.data = found.format, file_name, digest, data
    _touch(row)
    db.commit()
    logger.info("Font uploaded set=%s font=%s weight=%s style=%s", row.id, font.id, found.weight, found.style)
    return get(db, account_id, brand_id)


def use(db: Session, account_id: int, brand_id: str) -> None:
    """The workbench took something from the set: it comes first next time."""
    reach(db, account_id, brand_id)
    found = db.get(BrandUse, (account_id, brand_id))
    if found is None:
        db.add(BrandUse(account_id=account_id, brand_id=brand_id, used_at=utcnow()))
    else:
        found.used_at = utcnow()
    try:
        db.commit()
    except IntegrityError:
        db.rollback()


# ---- Fonts for the browser ---------------------------------------------------------------------------------------


def faces(db: Session, family: str) -> list[dict[str, Any]] | None:
    """The files of an uploaded font for the browser's FontFace, None for any other family. Designs keep drawing with
    a font that left its set or whose set is gone."""
    font_id = font_id_of(family)
    if font_id is None:
        return None
    font = db.get(BrandFont, font_id)
    if font is None:
        raise error("not_found", "Not found.", 404)
    rows = db.execute(select(BrandFontFile.id, BrandFontFile.weight, BrandFontFile.style)
                      .where(BrandFontFile.font_id == font_id).order_by(BrandFontFile.id)).all()
    return [{"id": cut_id, "style": style, "weight": weight, "range": "", "name": font.name,
             "url": f"/api/fonts/uploaded/{font_id}/{cut_id}"} for cut_id, weight, style in rows]


def face_file(db: Session, font_id: str, cut_id: int) -> tuple[bytes, str]:
    if not _FONT_ID.fullmatch(font_id or ""):
        raise error("not_found", "Not found.", 404)
    row = db.get(BrandFontFile, cut_id)
    if row is None or row.font_id != font_id:
        raise error("not_found", "Not found.", 404)
    return row.data, MEDIA.get(row.format, "application/octet-stream")


def names(db: Session, account_id: int) -> list[dict[str, str]]:
    """The uploaded fonts of every set the account sees, for the font picker."""
    found = []
    for summary in listing(db, account_id)["sets"]:
        for font in summary["fonts"]:
            if font["source"] == "upload":
                found.append({"family": font["family"], "name": font["name"], "file_name": font["file_name"]})
    return found


# ---- The trash -----------------------------------------------------------------------------------------------------


def trash(db: Session, account_id: int, brand_id: str) -> dict[str, Any]:
    """Into the trash, gone for everybody it is shared with; shares stay for "Wiederherstellen"."""
    row = _own(db, account_id, brand_id)
    row.trashed_at = utcnow()
    db.commit()
    logger.info("Brand set into the trash id=%s", row.id)
    return {"id": row.id, "name": row.name}


def _trash_entries(db: Session, owner: int, days: int) -> list[dict[str, Any]]:
    out = []
    for row in db.scalars(select(BrandSet).where(BrandSet.owner_id == owner, BrandSet.trashed_at.is_not(None))):
        assert row.trashed_at is not None
        colors = list(db.scalars(select(BrandItem.value).where(BrandItem.brand_id == row.id, BrandItem.kind == "color")
                                 .order_by(BrandItem.position).limit(5)))
        out.append({"kind": "brand", "id": row.id, "name": row.name, "colors": colors,
                    "trashed_at": row.trashed_at.isoformat(), "days_left": designs.days_left(row.trashed_at, days),
                    "origin": {"name": None, "gone": False}})
    return out


def _trash_count(db: Session, owner: int) -> int:
    return int(db.scalar(select(func.count()).select_from(BrandSet).where(
        BrandSet.owner_id == owner, BrandSet.trashed_at.is_not(None))) or 0)


def _restore(db: Session, owner: int, brand_id: str) -> dict[str, Any]:
    """Back with every share; twice in a row is no error."""
    row = db.get(BrandSet, brand_id) if brand_id and len(brand_id) <= 32 else None
    if row is None or row.owner_id != owner:
        raise error("not_found", "Not found.", 404)
    if row.trashed_at is not None:
        row.trashed_at = None
        db.commit()
    return {"kind": "brand", "id": row.id, "name": row.name}


def _remove(db: Session, row: BrandSet) -> None:
    db.execute(update(BrandFont).where(BrandFont.brand_id == row.id).values(brand_id=None))
    db.execute(delete(BrandItem).where(BrandItem.brand_id == row.id))
    db.execute(delete(BrandUse).where(BrandUse.brand_id == row.id))
    db.execute(delete(DesignShare).where(DesignShare.brand_id == row.id))
    db.delete(row)


def _purge(db: Session, owner: int, brand_id: str) -> None:
    row = db.get(BrandSet, brand_id) if brand_id and len(brand_id) <= 32 else None
    if row is None or row.owner_id != owner or row.trashed_at is None:
        raise error("not_found", "Not found.", 404)
    _remove(db, row)


def _empty(db: Session, owner: int) -> int:
    rows = list(db.scalars(select(BrandSet).where(BrandSet.owner_id == owner, BrandSet.trashed_at.is_not(None))))
    for row in rows:
        _remove(db, row)
    return len(rows)


def _expire(db: Session, limit: datetime) -> int:
    rows = list(db.scalars(select(BrandSet).where(BrandSet.trashed_at.is_not(None), BrandSet.trashed_at <= limit)))
    for row in rows:
        _remove(db, row)
    return len(rows)


def expire_now(db: Session, now: datetime | None = None) -> int:
    """For tests: what the hourly job would take away."""
    gone = _expire(db, (now or datetime.now(UTC)) - timedelta(days=designs.trash_days(db)))
    db.commit()
    return gone


# ---- For the accounts side ---------------------------------------------------------------------------------------


def _counter(db: Session, account_id: int) -> Any:
    from .account_cleanup import Counts

    sets = db.scalar(select(func.count()).select_from(BrandSet).where(BrandSet.owner_id == account_id)) or 0
    size = db.scalar(select(func.coalesce(func.sum(func.length(BrandFontFile.data)), 0))
                     .join(BrandFont, BrandFont.id == BrandFontFile.font_id)
                     .where(BrandFont.owner_id == account_id)) or 0
    return Counts(brand_sets=int(sets), bytes=int(size))


_installed = False


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import account_cleanup

    designs.TRASH_KINDS["brand"] = designs.TrashKind(
        entries=_trash_entries, count=_trash_count, restore=_restore, purge=_purge, empty=_empty, expire=_expire)
    account_cleanup.register_counter(_counter)
