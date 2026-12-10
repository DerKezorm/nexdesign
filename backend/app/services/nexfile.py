"""Design als Datei: one design or one template as a ``.nexdesign`` file, and such a file opened again.

A file is a ZIP archive:

* ``info.json`` first and stored as it is, so the browser can show the dialog "Datei öffnen" from the first bytes of
  the file without sending it: format, version, kind, name, the numbers of pages, images and fonts, and for a
  template its occasion, words and description.
* ``document.json``: the design's document (``services/document.py``), images named by their id in the file.
* ``images/<id>``: each image as it was uploaded, with name, source and credit in ``info.json``.
* ``fonts/<n>``: the files of fonts uploaded into brand sets that the design uses, with their family, name, weight and
  style in ``info.json``. Opened elsewhere they draw the design, but join nobody's font picker.

Only the current state travels; versions, trash, sharing and guest links stay home. Everything in a file is
treated as foreign input: the document is checked like one from the workbench, images like uploads (an SVG loses its
scripts), names lose control characters. Opening is all or nothing in one transaction; one request id
gives one design however often it arrives.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import zipfile
from dataclasses import dataclass, field
from typing import IO, Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import __version__
from ..errors import error
from ..models_brands import BrandFont, BrandFontFile
from ..models_designs import Design
from ..models_media import DesignImage
from . import brands, designs, document, images, templates

#: The version of the file format; a file of a higher one comes from a newer nexdesign.
FILE_VERSION = 1
#: The largest file nexdesign opens.
MAX_BYTES = 500 * 1024 * 1024
#: The most a file may hold once unpacked. Images travel stored as they are, so a real file unpacks to about its own
#: size; a ZIP bomb (a few kilobytes that unpack to gigabytes) stops here. All of it is held while the file opens.
MAX_UNPACKED = 600 * 1024 * 1024
#: The most images a file may bring; each is checked and made smaller like an upload.
MAX_IMAGES = 300
#: The most files of uploaded fonts a file may bring, all families together.
MAX_FONT_FILES = 200
#: The most entries the archive's directory may list. Python reads the whole directory when it opens an archive; a
#: file that lists millions of entries would take the memory before any other check.
MAX_MEMBERS = 2 + MAX_IMAGES + MAX_FONT_FILES + 50
#: The most bytes the directory may take: 46 for each entry's own record and room for a name and extra fields. The
#: count the directory's last record gives is not what Python goes by (it reads as many bytes as this size says), so
#: this keeps the reading small whatever the count says, and the entries are counted once read.
MAX_DIRECTORY = MAX_MEMBERS * (46 + 256)
SUFFIX = ".nexdesign"
KINDS = ("design", "template")
#: Characters a file name cannot carry on Windows, macOS or Linux.
_UNSAFE = re.compile(r'[\\/:*?"<>|\x00-\x1f\x7f]')


@dataclass
class Opened:
    info: dict[str, Any]
    document: dict[str, Any]
    #: id in the file -> (bytes, its entry in ``info.json``)
    images: dict[str, tuple[bytes, dict[str, Any]]] = field(default_factory=dict)
    #: Uploaded fonts: family -> (name, [(bytes, weight, style, file name)])
    fonts: dict[str, tuple[str, list[tuple[bytes, int, str, str]]]] = field(default_factory=dict)


def broken() -> Exception:
    return error("file_broken", "This is no nexdesign file, or it is damaged. Nothing was created.", 422)


def too_new(version: str) -> Exception:
    return error("file_too_new", "The file comes from a newer version of nexdesign.", 422, version=version)


def too_large() -> Exception:
    limit = MAX_BYTES // (1024 * 1024)
    return error("file_too_large", f"The file is larger than {limit} MB.", 413, limit_mb=limit)


def too_much(reason: str) -> Exception:
    """A file that brings more than nexdesign opens: ``reason`` says what (the page shows the file as too large)."""
    texts = {
        "unpacked": f"Unpacked, the file would take more than {MAX_UNPACKED // (1024 * 1024)} MB.",
        "images": f"The file contains more than {MAX_IMAGES} images.",
        "fonts": f"The file contains more than {MAX_FONT_FILES} font files.",
        "entries": f"The file has more than {MAX_MEMBERS} parts.",
    }
    return error("file_too_large", texts[reason], 413, limit_mb=MAX_BYTES // (1024 * 1024), reason=reason,
                 max_unpacked_mb=MAX_UNPACKED // (1024 * 1024), max_images=MAX_IMAGES, max_font_files=MAX_FONT_FILES)


def file_name(name: str) -> str:
    """The name of the file: the design's name with what a file name cannot carry replaced."""
    safe = _UNSAFE.sub("_", name).strip().strip(".") or "Design"
    return safe[:120] + SUFFIX


def clean_text(value: Any, limit: int) -> str:
    text = value if isinstance(value, str) else ""
    return "".join(ch for ch in text if ch.isprintable()).strip()[:limit]


# ---- Writing ---------------------------------------------------------------------------------------------------------


def _image_ids(value: Any, found: list[str]) -> None:
    """The ids of the images a document draws, in their order (picture elements, frames, inside groups)."""
    if isinstance(value, dict):
        image = value.get("image")
        if isinstance(image, str) and image and image not in found:
            found.append(image)
        for item in value.values():
            _image_ids(item, found)
    elif isinstance(value, list):
        for item in value:
            _image_ids(item, found)


def _fonts(value: Any, found: set[str]) -> None:
    if isinstance(value, dict):
        font = value.get("font")
        if isinstance(font, str) and font:
            found.add(font)
        for item in value.values():
            _fonts(item, found)
    elif isinstance(value, list):
        for item in value:
            _fonts(item, found)


def fonts_of(doc: dict[str, Any]) -> list[str]:
    found: set[str] = set()
    _fonts(doc.get("pages"), found)
    return sorted(found)


def _rename_images(value: Any, names: dict[str, str]) -> Any:
    if isinstance(value, dict):
        out = {key: _rename_images(item, names) for key, item in value.items()}
        if isinstance(out.get("image"), str) and out["image"] in names:
            out["image"] = names[out["image"]]
        return out
    if isinstance(value, list):
        return [_rename_images(item, names) for item in value]
    return value


def pack(
    db: Session,
    *,
    name: str,
    doc: dict[str, Any],
    source: str = "",
    template: dict[str, Any] | None = None,
    extra: dict[str, Any] | None = None,
    image_bytes: dict[str, tuple[bytes, dict[str, Any]]] | None = None,
) -> bytes:
    """A design (or with ``template`` a template: occasion, tags, description) as the bytes of a ``.nexdesign`` file.
    Images come from the database, or from ``image_bytes`` (the built-in templates). A design that would make a file
    over the bounds ``read`` keeps is refused the same way (``too_much``, ``too_large``): nexdesign writes no file it
    cannot open again."""
    ids = []
    _image_ids(doc.get("pages"), ids)
    entries: list[dict[str, Any]] = []
    blobs: list[tuple[str, bytes]] = []
    names: dict[str, str] = {}
    total = 0
    for index, image_id in enumerate(ids, start=1):
        data: bytes | None = None
        meta: dict[str, Any] = {}
        if image_bytes and image_id in image_bytes:
            data, meta = image_bytes[image_id]
        else:
            row = db.get(DesignImage, image_id) if re.fullmatch(r"[0-9a-f]{32}", image_id) else None
            if row is not None:
                data = db.scalar(select(DesignImage.original).where(DesignImage.id == image_id))
                meta = {"name": row.name, "kind": row.kind, "width": row.width, "height": row.height,
                        "source": row.source, "credit": row.credit, "origin": images.clean_origin(row.origin or "")}
        if not data:
            continue  # an image that is gone draws as nothing in the design as well
        if len(entries) >= MAX_IMAGES:
            raise too_much("images")
        total += len(data)
        if total > MAX_UNPACKED:
            raise too_much("unpacked")
        local = f"i{index}"
        names[image_id] = local
        entries.append({"id": local, **{key: meta.get(key, "") for key in ("name", "kind", "source", "credit")},
                        "width": meta.get("width", 0), "height": meta.get("height", 0),
                        **({"origin": meta["origin"]} if meta.get("origin") else {})})
        blobs.append((f"images/{local}", data))
    body = _rename_images(doc, names)
    fonts = fonts_of(body)
    uploaded: list[dict[str, Any]] = []
    number = 0
    for family in fonts:
        font_id = brands.font_id_of(family)
        font = db.get(BrandFont, font_id) if font_id else None
        if font is None:
            continue
        cuts = []
        for cut in db.scalars(select(BrandFontFile).where(BrandFontFile.font_id == font.id).order_by(BrandFontFile.id)):
            number += 1
            total += len(cut.data)
            if number > MAX_FONT_FILES:
                raise too_much("fonts")
            if total > MAX_UNPACKED:
                raise too_much("unpacked")
            cuts.append({"path": f"f{number}", "weight": cut.weight, "style": cut.style, "file_name": cut.file_name})
            blobs.append((f"fonts/f{number}", cut.data))
        if cuts:
            uploaded.append({"family": family, "name": font.name, "files": cuts})
    info: dict[str, Any] = {
        "format": "nexdesign",
        "version": FILE_VERSION,
        "app": __version__,
        "kind": "template" if template is not None else "design",
        "name": name,
        "pages": len(body.get("pages", [])),
        "images": entries,
        "fonts": fonts,
        "source": source or "",
    }
    if uploaded:
        info["uploaded_fonts"] = uploaded
    if template is not None:
        info["template"] = {"occasion": template.get("occasion", ""), "tags": list(template.get("tags", [])),
                            "description": template.get("description", "")}
    if extra:
        info.update(extra)
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr(zipfile.ZipInfo("info.json"), json.dumps(info, ensure_ascii=False, indent=1),
                         compress_type=zipfile.ZIP_STORED)
        archive.writestr("document.json", json.dumps(body, ensure_ascii=False, separators=(",", ":")),
                         compress_type=zipfile.ZIP_DEFLATED)
        for path, data in blobs:
            archive.writestr(path, data, compress_type=zipfile.ZIP_STORED)
    if out.tell() > MAX_BYTES:
        raise too_large()
    return out.getvalue()


# ---- Reading ---------------------------------------------------------------------------------------------------------


def _directory(stream: IO[bytes]) -> None:
    """Refuses an archive whose directory is too large, read from its last record before Python reads the directory
    itself. An archive in the ZIP64 form (only needed beyond 65,535 entries or 4 GB) is no file of ours."""
    stream.seek(0, io.SEEK_END)
    size = stream.tell()
    tail_size = min(size, 22 + 65535)
    stream.seek(size - tail_size)
    tail = stream.read(tail_size)
    stream.seek(0)
    end = tail.rfind(b"PK\x05\x06")
    if end < 0 or len(tail) < end + 22:
        raise broken()
    if end >= 20 and tail[end - 20:end - 16] == b"PK\x06\x07":
        raise too_much("entries")
    on_disk = int.from_bytes(tail[end + 8:end + 10], "little")
    listed = int.from_bytes(tail[end + 10:end + 12], "little")
    directory_size = int.from_bytes(tail[end + 12:end + 16], "little")
    if max(on_disk, listed) > MAX_MEMBERS or directory_size > MAX_DIRECTORY:
        raise too_much("entries")


def _read_member(archive: zipfile.ZipFile, name: str, limit: int) -> bytes:
    try:
        member = archive.getinfo(name)
    except KeyError:
        raise broken() from None
    if member.file_size > limit:
        raise broken()
    with archive.open(member) as handle:
        data = handle.read(limit + 1)
    if len(data) > limit:
        raise broken()
    return data


def read(stream: IO[bytes]) -> Opened:
    """A file, checked: ``file_broken`` for anything that is no nexdesign file, ``file_too_new`` with the version
    that wrote it. An older version of the document is brought up to date. ``file_too_large`` for a file that brings
    more than nexdesign opens (``too_much``)."""
    try:
        _directory(stream)
    except OSError:
        raise broken() from None
    try:
        archive = zipfile.ZipFile(stream)
    except (zipfile.BadZipFile, OSError, ValueError):
        raise broken() from None
    with archive:
        if len(archive.infolist()) > MAX_MEMBERS:
            raise too_much("entries")
        try:
            info = json.loads(_read_member(archive, "info.json", 4 * 1024 * 1024))
        except (ValueError, UnicodeDecodeError, zipfile.BadZipFile, OSError, EOFError):
            raise broken() from None
        if not isinstance(info, dict) or info.get("format") != "nexdesign" or not isinstance(info.get("version"), int):
            raise broken()
        if info["version"] > FILE_VERSION:
            raise too_new(clean_text(str(info.get("app", "")), 20) or str(info["version"]))
        if info.get("kind") not in KINDS:
            raise broken()
        try:
            raw = json.loads(_read_member(archive, "document.json", 64 * 1024 * 1024))
            doc = document.check(document.upgrade(raw))
        except (ValueError, UnicodeDecodeError, zipfile.BadZipFile, OSError, EOFError):
            raise broken() from None
        except Exception as problem:  # the document's own checks: still a damaged file to the person
            if getattr(problem, "status_code", None) == 422 and "too_many_pages" in str(getattr(problem, "detail", "")):
                raise
            raise broken() from None
        opened = Opened(info=info, document=doc)
        entries = info.get("images") if isinstance(info.get("images"), list) else []
        if len(entries) > MAX_IMAGES:
            raise too_much("images")
        uploaded = info.get("uploaded_fonts") if isinstance(info.get("uploaded_fonts"), list) else []
        font_files = sum(len(entry["files"][:40]) for entry in uploaded[:50]
                         if isinstance(entry, dict) and isinstance(entry.get("files"), list))
        if font_files > MAX_FONT_FILES:
            raise too_much("fonts")
        total = 0
        for entry in entries:
            if not isinstance(entry, dict) or not isinstance(entry.get("id"), str):
                raise broken()
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}", entry["id"]):
                raise broken()
            if entry["id"] in opened.images:
                continue  # named twice: read once
            try:
                data = _read_member(archive, f"images/{entry['id']}", images.MAX_BYTES)
            except (zipfile.BadZipFile, OSError, EOFError):
                raise broken() from None
            total += len(data)
            if total > MAX_UNPACKED:
                raise too_much("unpacked")
            opened.images[entry["id"]] = (data, entry)
        for entry in uploaded[:50]:
            if not isinstance(entry, dict) or not isinstance(entry.get("family"), str):
                raise broken()
            if brands.font_id_of(entry["family"]) is None or not isinstance(entry.get("files"), list):
                raise broken()
            cuts = []
            for cut in entry["files"][:40]:
                if not isinstance(cut, dict) or not re.fullmatch(r"f[0-9]{1,5}", str(cut.get("path", ""))):
                    raise broken()
                try:
                    data = _read_member(archive, f"fonts/{cut['path']}", brands.FONT_MAX_BYTES)
                except (zipfile.BadZipFile, OSError, EOFError):
                    raise broken() from None
                total += len(data)
                if total > MAX_UNPACKED:
                    raise too_much("unpacked")
                cuts.append((data, 0, "", clean_text(cut.get("file_name"), 255)))
            opened.fonts[entry["family"]] = (clean_text(entry.get("name"), brands.FONT_NAME_MAX), cuts)
    return opened


def summary(opened: Opened) -> dict[str, Any]:
    info = opened.info
    template = info.get("template") if isinstance(info.get("template"), dict) else {}
    return {
        "kind": info["kind"],
        "name": clean_text(info.get("name"), designs.DESIGN_NAME_MAX),
        "pages": len(opened.document["pages"]),
        "images": len(opened.images),
        "fonts": len(fonts_of(opened.document)),
        "occasion": clean_text(template.get("occasion"), 16),
        "tags": [clean_text(tag, 40) for tag in template.get("tags", []) if clean_text(tag, 40)][:20]
        if isinstance(template.get("tags"), list) else [],
        "description": clean_text(template.get("description"), 2000),
        "source": "canva" if info.get("source") == "canva" else "",
    }


# ---- Opening ---------------------------------------------------------------------------------------------------------


def _add_images(db: Session, owner: int, opened: Opened) -> dict[str, str]:
    """Every image of the file as an image of the account, hidden from "Meine Bilder"; answers the new ids."""
    names: dict[str, str] = {}
    for local, (data, entry) in opened.images.items():
        try:
            row = images.make(owner, clean_text(entry.get("name"), images.NAME_MAX) or "Bild", data,
                              source=clean_text(entry.get("source"), 16), credit=clean_text(entry.get("credit"), 200),
                              hidden=True, origin=entry.get("origin"), stored=True)
        except HTTPException:
            raise broken() from None
        db.add(row)
        names[local] = row.id
    return names


def _add_fonts(db: Session, owner: int, opened: Opened) -> None:
    """The uploaded fonts a file brings: kept under their family, so the document draws as it did,
    but in no brand set, so they join nobody's font picker. A font this server has already stays as it is."""
    for family, (name, cuts) in opened.fonts.items():
        font_id = brands.font_id_of(family)
        if font_id is None or db.get(BrandFont, font_id) is not None:
            continue
        font = BrandFont(id=font_id, owner_id=owner, brand_id=None, name=name or "Schrift", file_family="",
                         file_name=cuts[0][3] if cuts else "")
        db.add(font)
        db.flush()
        added = 0
        seen: set[tuple[int, str]] = set()
        for data, _weight, _style, file_name in cuts:
            try:
                found = brands.read_font(data, file_name or "Schrift")
            except HTTPException:
                continue  # a file that is no font draws with the stand-in fonts, like a font that is gone
            if (found.weight, found.style) in seen:
                continue
            seen.add((found.weight, found.style))
            db.add(BrandFontFile(font_id=font_id, weight=found.weight, style=found.style, format=found.format,
                                 file_name=file_name, digest=hashlib.sha256(data).hexdigest(), data=data))
            added += 1
        if not added:
            db.delete(font)
        db.flush()


def _drop_unknown_images(value: Any, known: set[str]) -> Any:
    """An image the file does not bring is left out of its element: nothing points to another account's image."""
    if isinstance(value, dict):
        out = {key: _drop_unknown_images(item, known) for key, item in value.items()}
        if "image" in out and out["image"] not in known:
            out.pop("image")
        return out
    if isinstance(value, list):
        return [_drop_unknown_images(item, known) for item in value]
    return value


def open_file(
    db: Session,
    owner: int,
    owner_name: str,
    stream: IO[bytes],
    *,
    mode: str,
    folder_id: str | None,
    request_id: str | None,
) -> dict[str, Any]:
    """Opens a file as a design (in the folder, else at the top) or, for a template file with ``mode`` "template",
    as a template of the gallery offered by the person. Answers ``{"kind": …, "design"|"template": …}``."""
    if request_id:
        earlier = db.scalar(select(Design).where(Design.owner_id == owner, Design.request_id == request_id))
        if earlier is not None:
            return {"kind": "design", "design": designs.summary(earlier)}
        again = templates.by_request(db, owner, request_id)
        if again is not None:
            return {"kind": "template", "template": templates.summary(db, again, owner)}
    opened = read(stream)
    info = summary(opened)
    as_template = mode == "template" and info["kind"] == "template"
    if folder_id is not None and not as_template:
        designs.folder_of(db, owner, folder_id)
    designs.may_write()
    names = _add_images(db, owner, opened)
    _add_fonts(db, owner, opened)
    doc = _drop_unknown_images(_rename_images(opened.document, names), set(names.values()))
    for page in doc["pages"]:
        page["id"] = document.new_id("p")
    doc = document.check(doc)
    fmt = doc["format"]
    group = templates.group_of(fmt)
    name = info["name"] or "Design"
    if as_template:
        row = templates.add(
            db, owner=owner, owner_name=owner_name, name=name, occasion=info["occasion"], tags=info["tags"],
            description=info["description"], doc=doc, group=group, source=info["source"], request_id=request_id,
        )
        return {"kind": "template", "template": templates.summary(db, row, owner)}
    row = Design(
        id=document.new_id(), owner_id=owner, folder_id=folder_id,
        name=designs.clean_name(name, designs.DESIGN_NAME_MAX), format_key=str(fmt.get("key") or "") if group else "",
        format_group=group, width=fmt["width"], height=fmt["height"], unit=fmt["unit"],
        source=info["source"], request_id=request_id or None,
    )
    designs.store(row, doc)
    db.add(row)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        earlier = db.scalar(select(Design).where(Design.owner_id == owner, Design.request_id == request_id))
        if earlier is None:
            raise
        row = earlier
    return {"kind": "design", "design": designs.summary(row)}


def design_file(db: Session, owner: int, design_id: str) -> tuple[str, bytes]:
    """"Als Datei sichern" from the menu of a tile: the design's last saved state."""
    row, _level = designs.reach(db, owner, design_id)
    return row.name, pack(db, name=row.name, doc=document.loads(row.document), source=row.source)
