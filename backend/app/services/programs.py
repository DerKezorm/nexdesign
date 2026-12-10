"""What programs do with nexdesign: search designs and templates, read one, export it, make a design from a
template with new texts and images. The routes under ``/api/v1`` (``routers/api_v1.py``, API keys) and the MCP tools
(``services/mcp_tools.py``) both go through here, and from here through the services the interface uses: same rights,
same limits.

**What a key sees:** a key without areas sees what its account sees, its own designs,
the designs shared with it and every template of the gallery. A key with areas (folders, each with its subfolders) sees
only its own designs in them, never the shared ones; the gallery it sees all the same. Whatever a key does not see
answers "Not found.", the same for a design that is not there.

**Pictures:** a program gets previews and exported files as links under ``/api/v1/files/…``. A link is signed by the
server, holds for ``LINK_MINUTES`` and only while its key does; a person may click it in the program's answer. Export
files are drawn when asked (the tool's answer says whether it worked) and kept until the link runs out; previews are
drawn when the link is first opened and kept per revision (``renderer.kept_picture``).
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import re
import secrets
import time
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..errors import error
from ..models import Account
from ..models_designs import Design, DesignFolder
from ..models_media import DesignImage
from . import builtin, designs, document, images, renderer, sharing, templates

#: Minutes a link to a preview or an exported file holds.
LINK_MINUTES = 30
#: Width of a preview in pixels.
PREVIEW_WIDTH = 480
#: The most a search answers at once (like a page of "Meine Designs").
PAGE_MAX = 60
#: The most characters of one new text (a text field holds far less on any page; it is kept whole).
TEXT_MAX = 10_000
#: The most text and image fields one call fills.
FIELDS_MAX = 200
#: The kinds of exported files.
KINDS = renderer.KINDS
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f  ]")


@dataclass
class Scope:
    """Who asks: the account, the key's folders (None: all, shared designs too), whether it may write, and the name
    the versions show."""

    account: Account
    areas: list[str] | None
    write: bool
    key_id: int
    key_name: str
    kind: str = "mcp"
    approved_by: str = ""
    _inside: set[str] | None = field(default=None, repr=False)

    @property
    def account_id(self) -> int:
        return int(self.account.id)


def not_found() -> Exception:
    return error("not_found", "Not found.", 404)


def lang_of(db: Session, account: Account) -> str:
    from .mailer import language_for

    return language_for(db, account)


# ---- What a key sees -------------------------------------------------------------------------------------------------


def inside(db: Session, scope: Scope) -> set[str]:
    """The live own folders a key with areas reaches: its folders and every folder below them."""
    if scope._inside is None:
        rows = designs._live_folders(db, scope.account_id)
        known = {row.id for row in rows}
        found: set[str] = set()
        for area in scope.areas or []:
            if area in known:
                found |= designs._subtree(rows, area)
        scope._inside = found
    return scope._inside


def folder_paths(db: Session, owner: int) -> dict[str, str]:
    """Every live folder of an account by id: its path from the top, "Kunden / Bäckerei Rot"."""
    rows = {row.id: row for row in designs._live_folders(db, owner)}
    paths: dict[str, str] = {}

    def path(folder_id: str, depth: int = 0) -> str:
        if folder_id in paths:
            return paths[folder_id]
        row = rows[folder_id]
        parent = row.parent_id if row.parent_id in rows and depth < 64 else None
        paths[folder_id] = f"{path(parent, depth + 1)} / {row.name}" if parent else row.name
        return paths[folder_id]

    for folder_id in rows:
        path(folder_id)
    return paths


def _shared_ids(db: Session, scope: Scope) -> tuple[list[str], list[str]]:
    """The designs shared with the account directly and the folders (with every folder below) shared with it."""
    direct = [row.id for _share, row, _owner in sharing._visible_design_shares(db, scope.account_id)]
    folders: set[str] = set()
    for _share, folder, _owner in sharing._visible_folder_shares(db, scope.account_id):
        rows = designs._live_folders(db, folder.owner_id)
        folders |= designs._subtree(rows, folder.id)
    return direct, sorted(folders)


def reach(db: Session, scope: Scope, design_id: str) -> tuple[Design, str]:
    """A design the key may read, and the account's level; anything else "Not found."."""
    try:
        row, level = designs.reach(db, scope.account_id, design_id, "read")
    except HTTPException:
        raise not_found() from None
    if scope.areas is not None and (row.owner_id != scope.account_id or row.folder_id not in inside(db, scope)):
        raise not_found()
    return row, level


def _format(row: Any) -> dict[str, Any]:
    return {"key": row.format_key or None, "width": row.width, "height": row.height, "unit": row.unit,
            "group": row.format_group or None}


# ---- Signed links ----------------------------------------------------------------------------------------------------


def _key() -> bytes:
    return hashlib.sha256(b"nexdesign-files-v1:" + get_settings().resolved_secret_key().encode()).digest()


def _sign(payload: dict[str, Any]) -> str:
    raw = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).rstrip(b"=")
    mac = hmac.new(_key(), raw, hashlib.sha256).digest()[:18]
    return f"{raw.decode()}.{base64.urlsafe_b64encode(mac).rstrip(b'=').decode()}"


def unsign(token: str) -> dict[str, Any] | None:
    """The payload of a link of this server that still holds, else None."""
    raw, _, mac = token.partition(".")
    if not raw or not mac or len(token) > 2000:
        return None
    wanted = base64.urlsafe_b64encode(hmac.new(_key(), raw.encode(), hashlib.sha256).digest()[:18]).rstrip(b"=")
    if not hmac.compare_digest(wanted, mac.encode()):
        return None
    try:
        payload = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
    except (ValueError, binascii.Error):
        return None
    if not isinstance(payload, dict) or not isinstance(payload.get("e"), int) or payload["e"] < time.time():
        return None
    return payload


def link(db: Session, scope: Scope, payload: dict[str, Any]) -> str:
    from . import settings_service

    token = _sign({**payload, "k": scope.key_id, "a": scope.account_id, "e": int(time.time()) + LINK_MINUTES * 60})
    return f"{settings_service.public_url(db)}/api/v1/files/{token}"


def _preview_link(db: Session, scope: Scope, kind: str, item_id: str) -> str:
    return link(db, scope, {"t": kind, "i": item_id})


# ---- Search ---------------------------------------------------------------------------------------------------


def _like(query: str) -> str:
    return "%" + designs.fold(query).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def search_designs(db: Session, scope: Scope, query: str = "", offset: int = 0, limit: int = 20, *,
                   links: bool = True, favorites_only: bool = False) -> dict[str, Any]:
    """The designs the key sees, newest change first, found by name and the words on them (``links``: with the link to
    a preview, for a key); each says whether the account starred it, ``favorites_only`` keeps just those."""
    from . import favorites

    limit = max(1, min(int(limit), PAGE_MAX))
    offset = max(0, int(offset))
    if scope.areas is not None:
        where = [Design.owner_id == scope.account_id, Design.folder_id.in_(sorted(inside(db, scope)))]
    else:
        direct, folders = _shared_ids(db, scope)
        seen = [Design.owner_id == scope.account_id]
        if direct:
            seen.append(Design.id.in_(direct))
        if folders:
            seen.append(Design.folder_id.in_(folders))
        # A deleted owner's designs rest for everybody else.
        where = [or_(*seen), Account.deleted_at.is_(None)]
    where.append(Design.trashed_at.is_(None))
    if favorites_only:
        where.append(Design.id.in_(favorites.ids_of(scope.account_id, "design")))
    if query.strip():
        needle = _like(query.strip())
        where.append(or_(func.nx_fold(Design.name).like(needle, escape="\\"),
                         Design.search_text.like(needle, escape="\\")))
    base = select(Design).options(*designs.WITHOUT_DOCUMENT).join(Account, Account.id == Design.owner_id).where(*where)
    total = int(db.scalar(select(func.count()).select_from(base.with_only_columns(Design.id).subquery())) or 0)
    rows = db.scalars(base.order_by(Design.updated_at.desc(), Design.id).offset(offset).limit(limit)).all()
    paths = folder_paths(db, scope.account_id)
    starred = favorites.ids(db, scope.account_id, "design")
    items = []
    for row in rows:
        own_one = row.owner_id == scope.account_id
        item: dict[str, Any] = {
            "id": row.id, "name": row.name, "format": _format(row), "pages": row.pages,
            "folder": (paths.get(row.folder_id or "") if own_one else None),
            "folder_id": row.folder_id if own_one else None,
            "updated": row.updated_at.isoformat(),
            "favorite": row.id in starred,
        }
        if links:
            item["preview"] = _preview_link(db, scope, "d", row.id)
        if not own_one:
            owner = db.get(Account, row.owner_id)
            item["shared_by"] = owner.shown_name if owner else ""
            item["level"] = sharing.design_level(db, scope.account_id, row)
        items.append(item)
    return {"items": items, "total": total, "more": offset + len(items) < total}


def search_templates(db: Session, scope: Scope, query: str = "", offset: int = 0, limit: int = 20, *,
                     favorites_only: bool = False, animated_only: bool = False) -> dict[str, Any]:
    """Every template of the gallery, as the gallery finds it; ``favorites_only``: the starred
    ones, ``animated_only``: the ones that move."""
    limit = max(1, min(int(limit), PAGE_MAX))
    found = templates.gallery(db, scope.account_id, lang=lang_of(db, scope.account), query=query.strip(),
                              offset=max(0, int(offset)), limit=limit, favorites_only=favorites_only,
                              animated_only=animated_only)
    items = [{
        "id": item["id"], "name": item["name"],
        "format": {"key": item.get("format_key") or None, "width": item["width"], "height": item["height"],
                   "unit": item["unit"], "group": item.get("format_group") or None},
        "pages": item["pages"], "occasion": item.get("occasion") or None, "tags": list(item.get("tags") or []),
        "description": item.get("description") or "", "preview": _preview_link(db, scope, "t", item["id"]),
        "favorite": bool(item.get("favorite")), "animated": bool(item.get("animated")),
    } for item in found["items"]]
    return {"items": items, "total": found["total"], "more": max(0, int(offset)) + len(items) < found["total"]}


# ---- Read -----------------------------------------------------------------------------------------------------


def plain_text(element: dict[str, Any]) -> str:
    paragraphs = element.get("paragraphs")
    if isinstance(paragraphs, list):
        lines = []
        for paragraph in paragraphs:
            runs = paragraph.get("runs") if isinstance(paragraph, dict) else None
            lines.append("".join(str(run.get("text") or "") for run in runs or [] if isinstance(run, dict)))
        return "\n".join(lines)
    return str(element.get("text") or "")


def _walk(elements: list[Any]) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = []
    for element in elements:
        if not isinstance(element, dict):
            continue
        found.append(element)
        if isinstance(element.get("children"), list):
            found += _walk(element["children"])
    return found


def fields(doc: dict[str, Any]) -> list[dict[str, Any]]:
    """Every page with its text fields (id, text) and image fields (id, kind, filled or empty, size)."""
    pages = []
    for number, page in enumerate(doc["pages"], start=1):
        texts, pictures = [], []
        for element in _walk(page.get("elements") or []):
            kind = element.get("type")
            if kind == "text" and not element.get("creditLine"):
                texts.append({"id": element["id"], "text": plain_text(element)})
            elif kind in ("frame", "image"):
                pictures.append({"id": element["id"], "kind": kind, "filled": bool(element.get("image")),
                                 "width": round(float(element.get("width") or 0)),
                                 "height": round(float(element.get("height") or 0))})
        pages.append({"number": number, "name": page.get("name") or "", "text_fields": texts,
                      "image_fields": pictures})
    return pages


def read_design(db: Session, scope: Scope, design_id: str) -> dict[str, Any]:
    row, level = reach(db, scope, design_id)
    doc = document.loads(row.document)
    own = row.owner_id == scope.account_id
    return {"id": row.id, "kind": "design", "name": row.name, "format": _format(row), "pages": fields(doc),
            "folder": folder_paths(db, scope.account_id).get(row.folder_id or "") if own else None,
            "folder_id": row.folder_id if own else None,
            "level": level, "updated": row.updated_at.isoformat(), "preview": _preview_link(db, scope, "d", row.id)}


def _template(db: Session, scope: Scope, template_id: str) -> dict[str, Any]:
    """A template of the gallery in the account's language; withdrawn or unknown "Not found."."""
    if not isinstance(template_id, str) or not 1 <= len(template_id) <= 64:
        raise not_found()
    try:
        return templates.view(db, scope.account_id, template_id, lang_of(db, scope.account))
    except HTTPException:
        raise not_found() from None


def read_template(db: Session, scope: Scope, template_id: str) -> dict[str, Any]:
    found = _template(db, scope, template_id)
    return {"id": found["id"], "kind": "template", "name": found["name"],
            "format": {"key": found.get("format_key") or None, "width": found["width"], "height": found["height"],
                       "unit": found["unit"], "group": found.get("format_group") or None},
            "occasion": found.get("occasion") or None, "tags": list(found.get("tags") or []),
            "pages": fields(found["document"]), "preview": _preview_link(db, scope, "t", found["id"])}


def read(db: Session, scope: Scope, item_id: str) -> dict[str, Any]:
    """A design or a template by its id (one tool for both)."""
    if isinstance(item_id, str) and builtin.by_id(item_id) is None:
        try:
            return read_design(db, scope, item_id)
        except HTTPException:  # not a design the key sees: perhaps a template
            pass
    return read_template(db, scope, item_id)


# ---- Export ---------------------------------------------------------------------------------------------------


def _pages(given: Any, count: int) -> list[int]:
    """Page numbers from 1 to indices; none given: every page."""
    if given is None or given == []:
        return list(range(count))
    if not isinstance(given, list) or not all(isinstance(number, int) and not isinstance(number, bool)
                                              for number in given):
        raise error("pages_invalid", "Name pages by their numbers, starting at 1.", 422)
    chosen = sorted(set(given))
    if not chosen or chosen[0] < 1 or chosen[-1] > count:
        raise error("pages_invalid", f"Name pages by their numbers, from 1 to {count}.", 422)
    return [number - 1 for number in chosen]


def export(db: Session, scope: Scope, design_id: str, kind: str, pages: Any = None,
           scale: int = 1) -> tuple[str, str, bytes]:
    """The design's last saved state as "Herunterladen" makes it: PNG or JPG (several pages in a ZIP) or the
    print PDF."""
    if kind not in KINDS:
        raise error("export_kind_invalid", "Choose png, jpg or pdf.", 422)
    row, _level = reach(db, scope, design_id)
    doc = document.loads(row.document)
    chosen = _pages(pages, len(doc["pages"]))
    try:
        return renderer.export_file(doc, row.name, chosen, kind, 2 if scale == 2 else 1)
    except renderer.RenderError as problem:
        raise renderer.failed(problem) from None


def _downloads() -> Path:
    return get_settings().data_dir / "renders" / "downloads"


def keep_download(name: str, media: str, data: bytes) -> str:
    """An exported file kept for its link; older ones go."""
    folder = _downloads()
    folder.mkdir(parents=True, exist_ok=True)
    now = time.time()
    for old in folder.iterdir():
        if now - old.stat().st_mtime > LINK_MINUTES * 60 + 60:
            old.unlink(missing_ok=True)
    file_id = secrets.token_hex(16)
    (folder / f"{file_id}.bin").write_bytes(data)
    (folder / f"{file_id}.json").write_text(json.dumps({"name": name, "type": media}))
    return file_id


def take_download(file_id: str) -> tuple[str, str, bytes] | None:
    if not re.fullmatch(r"[0-9a-f]{32}", file_id):
        return None
    folder = _downloads()
    data, info = folder / f"{file_id}.bin", folder / f"{file_id}.json"
    if not data.is_file() or not info.is_file():
        return None
    meta = json.loads(info.read_text())
    return str(meta["name"]), str(meta["type"]), data.read_bytes()


def export_link(db: Session, scope: Scope, design_id: str, kind: str, pages: Any = None,
                scale: int = 1) -> dict[str, Any]:
    """For MCP: the file drawn now and a link to it (a tool answers in text)."""
    name, media, data = export(db, scope, design_id, kind, pages, scale)
    file_id = keep_download(name, media, data)
    return {"name": name, "type": media, "size": len(data), "url": link(db, scope, {"t": "f", "i": file_id}),
            "expires_in_minutes": LINK_MINUTES}


def file_of(db: Session, token: str) -> tuple[str, str, bytes, str]:
    """What a link gives: file name, type, bytes and how long it may be kept; "Not found." for anything else."""
    from ..models import ApiToken

    payload = unsign(token)
    if payload is None:
        raise not_found()
    key = db.get(ApiToken, int(payload.get("k") or 0))
    if key is None or key.account_id != payload.get("a") or not key_alive(db, key):
        raise not_found()
    if payload.get("t") == "f":
        found = take_download(str(payload.get("i") or ""))
        if found is None:
            raise not_found()
        return (*found, "private, no-store")
    scope = scope_of_key(db, key)
    if scope is None:
        raise not_found()
    try:
        if payload.get("t") == "d":
            row, _level = reach(db, scope, str(payload.get("i") or ""))
            data = renderer.kept_picture(row.id, row.revision, document.loads(row.document), PREVIEW_WIDTH)
            return f"{row.name}.jpg", "image/jpeg", data, "private, max-age=300"
        if payload.get("t") == "t":
            found = _template(db, scope, str(payload.get("i") or ""))
            lang = lang_of(db, scope.account)
            mark = re.sub(r"[^A-Za-z0-9_-]", "-", f"t-{found['id']}-{lang}")[:64]
            data = renderer.kept_picture(mark, 1, found["document"], PREVIEW_WIDTH)
            return f"{found['name']}.jpg", "image/jpeg", data, "private, max-age=300"
    except renderer.RenderError as problem:
        raise renderer.failed(problem) from None
    raise not_found()


def key_alive(db: Session, row: Any) -> bool:
    """A link holds only while its key does: not blocked, not run out, its account in and not owing a factor."""
    from datetime import UTC, datetime

    from .schluessel_store import SchluesselStore

    store = SchluesselStore(db)
    holder = store.holder(row.account_id)
    if row.blocked_at is not None or holder is None or holder.out or store.keys_wait(row.account_id):
        return False
    expires = row.expires_at
    if expires is not None and row.client_id is None:
        expires = expires if expires.tzinfo else expires.replace(tzinfo=UTC)
        if expires <= datetime.now(UTC):
            return False
    return True


def scope_of_key(db: Session, row: Any, approved_by: str = "") -> Scope | None:
    """The scope of a key row of ``api_tokens`` (API or MCP)."""
    from ..models import TOKEN_MCP

    account = db.get(Account, row.account_id)
    if account is None:
        return None
    areas = [str(area) for area in row.folder_ids] if row.folder_ids is not None else None
    return Scope(account=account, areas=areas, write=(row.level or "read") == "write", key_id=row.id,
                 key_name=row.name or "", kind="mcp" if row.kind == TOKEN_MCP else "api", approved_by=approved_by)


# ---- Make from a template -------------------------------------------------------------------------------


def clean_text(value: str) -> str:
    """A text from a program as plain text: line breaks kept, every other control character out."""
    text = unicodedata.normalize("NFC", value.replace("\r\n", "\n").replace("\r", "\n"))
    return _CONTROL.sub("", text)


def _refuse(code: str, text: str) -> Exception:
    return error(code, text, 422)


def _check_fields(doc: dict[str, Any], texts: Any, pictures: Any) -> tuple[dict[str, str], dict[str, Any]]:
    """The fields named must be fields of the template; texts are strings, images name a file or an image."""
    if texts is None:
        texts = {}
    if pictures is None:
        pictures = {}
    if not isinstance(texts, dict) or not isinstance(pictures, dict):
        raise _refuse("fields_invalid", "Give texts and images as objects keyed by field id.")
    if len(texts) + len(pictures) > FIELDS_MAX:
        raise _refuse("fields_invalid", f"At most {FIELDS_MAX} fields at once.")
    known_texts, known_images = set(), set()
    for page in fields(doc):
        known_texts |= {found["id"] for found in page["text_fields"]}
        known_images |= {found["id"] for found in page["image_fields"]}
    for field_id, text in texts.items():
        if field_id not in known_texts:
            raise _refuse("field_unknown", f"The template has no text field {str(field_id)[:64]!r}.")
        if not isinstance(text, str):
            raise _refuse("fields_invalid", f"The text for {field_id!r} must be a string.")
        if len(text) > TEXT_MAX:
            raise _refuse("text_too_long", f"The text for {field_id!r} is longer than {TEXT_MAX} characters.")
    for field_id, picture in pictures.items():
        if field_id not in known_images:
            raise _refuse("field_unknown", f"The template has no image field {str(field_id)[:64]!r}.")
        if isinstance(picture, str) or (isinstance(picture, dict) and "url" in picture):
            # Nothing is fetched from an address.
            raise _refuse("image_url_refused", "nexdesign fetches no images from addresses. Send the file "
                                               "(base64) or name an image of 'Meine Bilder' by its id.")
        if not isinstance(picture, dict) or (("image_id" in picture) == ("file" in picture)):
            raise _refuse("fields_invalid", f"The image for {field_id!r} needs either image_id or file.")
    return {key: clean_text(value) for key, value in texts.items()}, pictures


def _target_folder(db: Session, scope: Scope, folder_id: Any) -> str | None:
    """Where the new design goes: always the account's own "Meine Designs", inside the key's folders."""
    if folder_id in (None, ""):
        if scope.areas is None:
            return None
        paths = folder_paths(db, scope.account_id)
        reachable = [area for area in scope.areas if area in paths]
        if not reachable:
            raise not_found()
        return reachable[0]
    if not isinstance(folder_id, str):
        raise not_found()
    row = db.get(DesignFolder, folder_id) if len(folder_id) <= 32 else None
    if row is None or row.owner_id != scope.account_id or row.trashed_at is not None:
        raise not_found()
    if scope.areas is not None and row.id not in inside(db, scope):
        raise not_found()
    return row.id


def _images(db: Session, scope: Scope, pictures: dict[str, Any]) -> tuple[dict[str, dict[str, Any]], list[DesignImage]]:
    """The images for the fields: one of "Meine Bilder" by id, or a file sent along, checked like an upload
    and kept in "Meine Bilder". The new rows are not added yet."""
    placed: dict[str, dict[str, Any]] = {}
    made: list[DesignImage] = []
    for field_id, picture in pictures.items():
        if "image_id" in picture:
            image_id = picture["image_id"]
            row = db.get(DesignImage, image_id) if isinstance(image_id, str) and len(image_id) == 32 else None
            if row is None or row.owner_id != scope.account_id or row.deleted_at is not None:
                raise error("image_unknown", f"There is no image {str(image_id)[:40]!r} in 'Meine Bilder'.", 422)
        else:
            raw = picture.get("file")
            name = picture.get("name") if isinstance(picture.get("name"), str) else "Bild"
            if not isinstance(raw, str):
                raise _refuse("fields_invalid", f"The file for {field_id!r} must be base64.")
            if len(raw) > (images.MAX_BYTES * 4) // 3 + 8:
                raise images.refused(name)
            try:
                data = base64.b64decode(raw.split(",", 1)[1] if raw.startswith("data:") else raw, validate=True)
            except (binascii.Error, ValueError):
                raise _refuse("fields_invalid", f"The file for {field_id!r} is not base64.") from None
            row = images.make(scope.account_id, name, data)
            made.append(row)
        origin = images.clean_origin(row.origin or "")
        placed[field_id] = {"id": row.id, "width": int(row.width), "height": int(row.height), "origin": origin}
    return placed, made


def shown_name(db: Session, scope: Scope) -> str:
    """"{Schlüsselname} (MCP)", after a request the account allowed "… erlaubt von {Name}"."""
    tag = "MCP" if scope.kind == "mcp" else "API"
    name = f"{scope.key_name} ({tag})"
    if scope.approved_by:
        allowed = "erlaubt von" if lang_of(db, scope.account) == "de" else "allowed by"
        name = f"{name}, {allowed} {scope.approved_by}"
    return name[:100]


def create_from_template(db: Session, scope: Scope, template_id: str, *, name: Any = None, folder_id: Any = None,
                         texts: Any = None, pictures: Any = None, request_id: str | None = None) -> dict[str, Any]:
    """A design in the account's "Meine Designs" as "Verwenden" makes it, with the new texts and
    images at the fields named; all or nothing."""
    if not scope.write:
        raise error("not_allowed", "This key may only read.", 403)
    found = _template(db, scope, template_id)
    new_texts, new_pictures = _check_fields(found["document"], texts, pictures)
    if name is not None and (not isinstance(name, str) or not name.strip()):
        raise _refuse("fields_invalid", "The name must be a text.")
    folder = _target_folder(db, scope, folder_id)
    placed, made = _images(db, scope, new_pictures)
    lang = lang_of(db, scope.account)
    doc = found["document"]
    if new_texts or placed:
        try:
            doc = renderer.fill(doc, new_texts, placed, lang)
        except renderer.RenderError as problem:
            raise renderer.failed(problem) from None
    try:
        row = templates.use(db, scope.account_id, found["id"], lang=lang, request_id=request_id, folder_id=folder,
                            name=clean_text(name).strip() if isinstance(name, str) else None, filled=doc,
                            keep=[image.id for image in made] + [item["id"] for item in placed.values()],
                            add=made, edited_by=scope.account_id, edited_name=shown_name(db, scope))
    except HTTPException as exc:
        if exc.status_code == 410:
            raise not_found() from None
        raise
    return read_design(db, scope, row.id)
