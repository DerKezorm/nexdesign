"""Own images: uploading, "Meine Bilder", the versions a browser draws, deleting with "Rückgängig".

* Allowed are JPG, PNG, WebP, HEIC and SVG up to 50 MB (``NEXDESIGN_MAX_IMAGE_MB``) and 120 megapixels
  (``NEXDESIGN_MAX_IMAGE_MEGAPIXELS``), told apart by their first bytes, not by the name. A file that says it is one
  of them and cannot be opened is refused as broken; nothing half is ever stored, because a row is written only
  after the whole file was read and checked.
* The export draws the file as it came. Only one a browser does not draw right (HEIC, a photo that says it has to be
  turned, colours for print) gets a version of its own in full size, ``full``, as JPG or PNG; the original stays as it
  came. Every image gets a version of at most 2048 pixels for the workbench and a thumbnail for the list, both made
  again when missing (backups leave them out).
* An SVG is cleaned before it is kept: no scripts, no event attributes, no embedded pages, no addresses outside the
  file. It is drawn by the browser as an image, which runs nothing either.
* An image belongs to the account that uploaded it; its address is a long random id, readable by every signed-in
  account (it shows in every design it stands in). Deleting only takes it out of "Meine Bilder".
"""

from __future__ import annotations

import io
import json
import logging
import re
import secrets
import sqlite3
import threading
import xml.etree.ElementTree as ET
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
from typing import Any

from PIL import ExifTags, Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from ..config import get_settings
from ..errors import error
from ..models import utcnow
from ..models_media import DesignImage
from . import backup_hooks, image_metadata

logger = logging.getLogger("nexdesign.images")

#: How many images are decoded at the same time. A photo of 12 megapixels takes some 50 MB while its versions are
#: made, and a gallery asks for all its thumbnails together.
AT_ONCE = 2
#: From this many pixels on, an image is decoded with no other large one beside it.
LARGE_PIXELS = 16_000_000
#: The threads images are decoded in, always the same few and not those of the requests: the C library keeps memory a
#: thread gave back for that thread, so forty threads that each decoded one photo held some 2 GB with 0.2 GB in use.
_DECODERS = ThreadPoolExecutor(AT_ONCE, thread_name_prefix="image")
_ONE_LARGE = threading.Lock()

MAX_BYTES = get_settings().max_image_mb * 1024 * 1024
DISPLAY_SIDE = 2048
THUMB_SIDE = 320
NAME_MAX = 255
#: Large photos are fine (12,000 × 9,000), a decompression bomb is not: an image with more pixels is refused before
#: it is decoded. A small PNG can say 20,000 × 20,000 and take gigabytes once drawn.
MAX_PIXELS = get_settings().max_image_megapixels * 1_000_000
#: The bound for an image nexdesign already keeps (made smaller again after a backup left those versions out) or that
#: comes back in a file nexdesign wrote: earlier versions let Pillow's wall decide, which refused only above 500
#: megapixels. What was taken in then is never lost to the newer bound for uploads.
STORED_PIXELS = max(500_000_000, MAX_PIXELS)
#: Pillow's own wall stands behind ours (it warns above it and refuses above twice as much).
Image.MAX_IMAGE_PIXELS = STORED_PIXELS

try:  # HEIC from the iPhone
    import pillow_heif

    pillow_heif.register_heif_opener()
except ImportError:  # pragma: no cover - the requirement is always there
    pillow_heif = None

TYPES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "heic": "image/heic", "svg": "image/svg+xml"}
_HEIF_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1"}


def refused(name: str) -> Exception:
    return error("image_refused", f"Only JPG, PNG, WebP, HEIC and SVG up to {MAX_BYTES // (1024 * 1024)} MB.", 415,
                 name=name, max_mb=MAX_BYTES // (1024 * 1024))


def broken(name: str) -> Exception:
    return error("image_broken", "The file cannot be opened.", 422, name=name)


def too_many_pixels(name: str, limit: int | None = None) -> Exception:
    limit = MAX_PIXELS if limit is None else limit
    return error("image_refused", f"The image has more than {limit // 1_000_000} megapixels.", 413, name=name,
                 max_megapixels=limit // 1_000_000)


def kind_of(head: bytes) -> str | None:
    """The kind of an image by its first bytes, or ``None`` for everything else."""
    if head.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    if head[4:8] == b"ftyp" and head[8:12] in _HEIF_BRANDS:
        return "heic"
    text = head[:4096].lstrip(b"\xef\xbb\xbf \t\r\n").lower()
    if text.startswith(b"<svg") or ((text.startswith((b"<?xml", b"<!--", b"<!doctype svg"))) and b"<svg" in text):
        return "svg"
    return None


# ---- SVG ----

_SVG_NS = "http://www.w3.org/2000/svg"
_XLINK = "{http://www.w3.org/1999/xlink}href"
_DROP = {"script", "foreignobject", "iframe", "object", "embed", "audio", "video", "canvas", "handler", "listener"}
_URL = re.compile(r"url\(\s*(['\"]?)(?!#)[^)]*\1\s*\)", re.IGNORECASE)
_IMPORT = re.compile(r"@import[^;]*;?", re.IGNORECASE)
_DATA_IMAGE = re.compile(r"^data:image/(png|jpe?g|webp|gif);base64,", re.IGNORECASE)


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower()


def clean_svg(data: bytes, name: str) -> tuple[bytes, int, int]:
    """The drawing of an SVG without anything that runs or loads, and its size in pixels."""
    text = data.decode("utf-8", errors="replace")
    if "<!ENTITY" in text.upper():
        raise broken(name)
    ET.register_namespace("", _SVG_NS)
    ET.register_namespace("xlink", "http://www.w3.org/1999/xlink")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as exc:
        raise broken(name) from exc
    if _local(root.tag) != "svg":
        raise broken(name)

    def walk(parent: ET.Element) -> None:
        for child in list(parent):
            if not isinstance(child.tag, str) or _local(child.tag) in _DROP:
                parent.remove(child)
                continue
            for key in list(child.attrib):
                local = _local(key)
                value = child.attrib[key]
                if local.startswith("on"):
                    del child.attrib[key]
                elif local == "href" or key == _XLINK:
                    if not (value.startswith("#") or _DATA_IMAGE.match(value)):
                        del child.attrib[key]
                elif local == "style" or "url(" in value.lower():
                    child.attrib[key] = _URL.sub("none", _IMPORT.sub("", value))
            if _local(child.tag) == "style" and child.text:
                child.text = _URL.sub("none", _IMPORT.sub("", child.text))
            walk(child)

    for key in list(root.attrib):
        if _local(key).startswith("on"):
            del root.attrib[key]
    walk(root)
    width, height = _svg_size(root)
    root.set("width", _number(width))
    root.set("height", _number(height))
    return ET.tostring(root, encoding="utf-8", xml_declaration=False), width, height


def _number(value: float) -> str:
    return str(round(value, 3)).rstrip("0").rstrip(".")


def _length(text: str | None) -> float | None:
    if not text:
        return None
    match = re.match(r"^\s*([0-9]+(?:\.[0-9]*)?|\.[0-9]+)\s*(px)?\s*$", text)
    return float(match.group(1)) if match and float(match.group(1)) > 0 else None


def _svg_size(root: ET.Element) -> tuple[int, int]:
    raw = root.get("viewBox", "").strip()
    try:
        box = [float(part) for part in re.split(r"[\s,]+", raw) if part]
    except ValueError:
        box = []
    width = _length(root.get("width"))
    height = _length(root.get("height"))
    if len(box) == 4 and box[2] > 0 and box[3] > 0:
        if width is None and height is None:
            width, height = box[2], box[3]
        elif width is None:
            width = height * box[2] / box[3]
        elif height is None:
            height = width * box[3] / box[2]
    width = width or 512.0
    height = height or 512.0
    return max(1, round(width)), max(1, round(height))


# ---- Raster ----


def _encode(image: Image.Image, side: int | None, fmt: str, quality: int, profile: bytes | None = None) -> bytes:
    longest = max(image.size)
    if side and longest > side:
        # As ``thumbnail`` does it, but that needs a copy of the whole picture to work on.
        width, height = (max(1, round(length * side / longest)) for length in image.size)
        image = image.resize((width, height), Image.Resampling.LANCZOS, reducing_gap=2.0)
    out = io.BytesIO()
    if fmt == "JPEG" and image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    image.save(out, fmt, quality=quality, icc_profile=profile, **({"method": 4} if fmt == "WEBP" else {}))
    return out.getvalue()


def _alpha(image: Image.Image) -> bool:
    return image.mode in ("RGBA", "LA", "PA") or (image.mode == "P" and "transparency" in image.info)


def _open(data: bytes, kind: str, name: str, limit: int) -> Image.Image:
    try:
        image = Image.open(io.BytesIO(data))
    except Image.DecompressionBombError as exc:
        raise too_many_pixels(name, limit) from exc
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        raise broken(name) from exc
    # Opening reads only the header; the size is known before a single pixel is decoded.
    if image.width * image.height > limit:
        raise too_many_pixels(name, limit)
    try:
        image.load()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError) as exc:
        raise broken(name) from exc
    return image


#: The ways to compress a JPEG that browsers read: baseline, extended and progressive, each with Huffman coding.
_JPEG_FRAMES = (0xC0, 0xC1, 0xC2)


def _drawn_right(image: Image.Image, data: bytes, kind: str) -> bool:
    """Whether every browser draws the file itself upright and in the colours of the smaller versions."""
    if kind == "heic" or image.mode == "CMYK":
        return False
    if kind == "jpg" and image_metadata.jpeg_frame(data) not in _JPEG_FRAMES:
        return False
    # The same word on turning ``exif_transpose`` goes by.
    return image.getexif().get(ExifTags.Base.Orientation, 1) not in range(2, 9)


def _profile(image: Image.Image) -> bytes | None:
    """The colour profile of the pixels, which the versions keep: without it the colours of a phone's photo turn dull.
    One for other colours than RGB no longer fits once the pixels are RGB."""
    profile = image.info.get("icc_profile")
    return profile if isinstance(profile, bytes) and profile[16:20] == b"RGB " else None


def _raster(data: bytes, kind: str, name: str, limit: int) -> dict[str, Any]:
    # One variable for the picture and no copies of it: decoded, a photo of 48 megapixels takes some 190 MB.
    upright = _open(data, kind, name, limit)
    drawn_right = _drawn_right(upright, data, kind)
    profile = _profile(upright)
    ImageOps.exif_transpose(upright, in_place=True)
    if upright.mode.startswith("I;16"):
        # Pillow cuts 16 bits off at 255 instead of scaling them: nearly everything would turn white.
        upright = upright.point(lambda value: value / 256).convert("L")
    if upright.mode not in ("RGB", "RGBA", "L", "LA"):
        upright = upright.convert("RGBA" if _alpha(upright) else "RGB")
    alpha = _alpha(upright)
    full = None
    full_type = ""
    if not drawn_right:
        full = _encode(upright, None, "PNG" if alpha else "JPEG", 92, profile)
        full_type = "image/png" if alpha else "image/jpeg"
    width, height = upright.size
    return {
        "width": width,
        "height": height,
        "full": full,
        "full_type": full_type,
        "display": _encode(upright, DISPLAY_SIDE, "WEBP", 86, profile),
        "thumb": _encode(upright, THUMB_SIDE, "WEBP", 80, profile),
    }


#: What an image id looks like. The short form is of copies nexdesign up to 0.7.1 made of the images of a template
#: an account offered; designs, their versions and files in open windows name them, so they stay readable.
_ID = re.compile(r"[0-9a-f]{32}|[0-9a-f]{16}")


def new_id() -> str:
    """The id of a new image row."""
    return secrets.token_hex(16)


def is_id(value: Any) -> bool:
    """Whether ``value`` can be the id of an image row; everything that looks one up asks here."""
    return isinstance(value, str) and _ID.fullmatch(value) is not None


def _pixels(data: bytes) -> int:
    """How many pixels a file says it has, read from its head; 0 for one that does not open (``_raster`` says why)."""
    try:
        with Image.open(io.BytesIO(data)) as image:
            return image.width * image.height
    except Exception:  # noqa: BLE001  (whatever a broken file raises, it is raised again where it is told)
        return 0


def _in_turn[T](data: bytes, work: Callable[[], T]) -> T:
    """``work`` on the image ``data`` in one of the few threads for it; waits for its turn. Everything that decodes an
    image asks here."""

    def run() -> T:
        if _pixels(data) <= LARGE_PIXELS:
            return work()
        with _ONE_LARGE:
            return work()

    return _DECODERS.submit(run).result()


def _decoded(data: bytes, kind: str, name: str, limit: int) -> dict[str, Any]:
    return _in_turn(data, lambda: _raster(data, kind, name, limit))


def drop_spare(db: Session, image_id: str) -> int:
    """Takes away the full version of a stored image whose file every browser draws right (up to 0.7.3 every image got
    one), and answers the bytes it held. The smaller versions go too where they would look different today (a colour
    profile, 16 bits); they are made again when asked for. The file itself is never touched."""
    row = db.execute(select(DesignImage.original, DesignImage.kind, func.length(DesignImage.full))
                     .where(DesignImage.id == image_id)).one_or_none()
    # No transaction stays open while the image is looked at.
    db.commit()
    if row is None or not row[2]:
        return 0
    data, kind, held = row

    def look() -> tuple[bool, bool]:
        with Image.open(io.BytesIO(data)) as image:
            return _drawn_right(image, data, kind), _profile(image) is not None or image.mode.startswith("I;16")

    spare, looks_different = _in_turn(data, look)
    if not spare:
        return 0
    values: dict[str, Any] = {"full": None, "full_type": ""}
    if looks_different:
        values |= {"display": None, "thumb": None}
    db.execute(update(DesignImage).where(DesignImage.id == image_id).values(values))
    db.commit()
    return int(held)


def _clean_name(name: str) -> str:
    name = "".join(ch for ch in name if ch.isprintable()).strip() or "Bild"
    return name[:NAME_MAX]


def upload(db: Session, owner: int, name: str, data: bytes, *, hidden: bool = False) -> DesignImage:
    """Takes in one file; raises ``image_refused`` or ``image_broken``. ``hidden``: a picture made
    in the workbench, the cut-out of a photo, which draws in designs but stays out of "Meine Bilder"."""
    from .designs import may_write

    row = make(owner, name, data, hidden=hidden)
    may_write()
    db.add(row)
    db.commit()
    return row


def make(
    owner: int, name: str, data: bytes, *, source: str = "", credit: str = "", hidden: bool = False,
    origin: dict[str, Any] | str | None = None, stored: bool = False,
) -> DesignImage:
    """An image row for ``data``, checked like an upload (an SVG cleaned of scripts), not yet added: "Design als Datei"
    adds every image of a file in one transaction. A hidden one does not show in "Meine
    Bilder" but draws in designs like any other. ``stored``: an image nexdesign took in before (from one of its own
    files or the built-in templates), held to ``STORED_PIXELS`` instead of the bound for new uploads."""
    name = _clean_name(name)
    if len(data) > MAX_BYTES:
        raise refused(name)
    kind = kind_of(data[:4096])
    if kind is None:
        raise refused(name)
    if kind == "svg":
        cleaned, width, height = clean_svg(data, name)
        made: dict[str, Any] = {"width": width, "height": height, "full": cleaned, "full_type": TYPES["svg"],
                                "display": None, "thumb": None}
    else:
        made = _decoded(data, kind, name, STORED_PIXELS if stored else MAX_PIXELS)
    now = utcnow()
    return DesignImage(id=new_id(), owner_id=owner, name=name, kind=kind, size=len(data), original=data,
                       created_at=now, source=_clean_name(source)[:16] if source else "",
                       credit="".join(ch for ch in credit if ch.isprintable()).strip()[:200],
                       deleted_at=now if hidden else None, origin=origin_text(origin), **made)


#: The fields of a stock photo's origin, each plain text; addresses only http(s).
ORIGIN_FIELDS = ("service", "author", "author_url", "license", "license_url", "page_url", "photo_id")


def _plain(value: Any, limit: int) -> str:
    return "".join(ch for ch in str(value or "") if ch.isprintable()).strip()[:limit]


def clean_origin(value: Any) -> dict[str, str] | None:
    """An origin as nexdesign keeps it: known fields, plain text, addresses only http(s); None without a service."""
    if isinstance(value, str):
        try:
            value = json.loads(value) if value else None
        except ValueError:
            value = None
    if not isinstance(value, dict):
        return None
    out = {key: _plain(value.get(key), 500 if key.endswith("url") else 200) for key in ORIGIN_FIELDS}
    if not out["photo_id"]:
        del out["photo_id"]
    for key in ("author_url", "license_url", "page_url"):
        if not re.match(r"^https?://", out[key], re.IGNORECASE):
            out[key] = ""
    return out if out["service"] in ("openverse", "pexels", "pixabay", "unsplash") else None


def origin_text(value: dict[str, Any] | str | None) -> str:
    cleaned = clean_origin(value)
    return json.dumps(cleaned, ensure_ascii=False, separators=(",", ":")) if cleaned else ""


def summary(row: DesignImage) -> dict[str, Any]:
    return {"id": row.id, "name": row.name, "kind": row.kind, "width": row.width, "height": row.height,
            "source": row.source, "credit": row.credit, "origin": clean_origin(row.origin or ""),
            "created_at": row.created_at.isoformat()}


def listing(db: Session, owner: int, offset: int, limit: int) -> dict[str, Any]:
    where = (DesignImage.owner_id == owner, DesignImage.deleted_at.is_(None))
    rows = db.scalars(select(DesignImage).where(*where).order_by(DesignImage.created_at.desc(), DesignImage.id)
                      .offset(offset).limit(limit))
    total = db.scalar(select(func.count()).select_from(DesignImage).where(*where)) or 0
    return {"items": [summary(row) for row in rows], "total": total}


def _row(db: Session, image_id: str) -> DesignImage:
    row = db.get(DesignImage, image_id) if is_id(image_id) else None
    if row is None:
        raise error("not_found", "Not found.", 404)
    return row


@lru_cache(maxsize=64)
def _shipped(image_id: str) -> DesignImage | None:
    """An image of a built-in template as a row that is never stored; its versions made once."""
    from . import builtin, mockups

    found = builtin.image(image_id) or mockups.image(image_id)
    if found is None:
        return None
    data, entry = found
    return make(0, str(entry.get("name") or "Bild"), data, source=str(entry.get("source") or ""),
                credit=str(entry.get("credit") or ""))


def info(db: Session, image_id: str) -> DesignImage:
    shipped = _shipped(image_id) if is_id(image_id) else None
    return shipped if shipped is not None else _row(db, image_id)


def _shipped_variant(row: DesignImage, which: str) -> tuple[bytes, str]:
    if row.kind == "svg":
        return row.full or b"", TYPES["svg"]
    if which == "original":
        return row.original, TYPES[row.kind]
    if which == "full":
        return (row.full, row.full_type or "image/jpeg") if row.full else (row.original, TYPES[row.kind])
    if which not in ("display", "thumb"):
        raise error("not_found", "Not found.", 404)
    return (row.display if which == "display" else row.thumb) or b"", "image/webp"


@lru_cache(maxsize=512)
def _shipped_bytes(image_id: str, which: str) -> tuple[bytes, str] | None:
    """One version of an image of a built-in template, kept: a gallery of a hundred photo templates asks for more
    images than ``_shipped`` keeps whole, and making them again for every tile would take the server's time.
    Only the bytes of the version stay, a thumbnail some 20 KB, a display version some 300 KB."""
    shipped = _shipped(image_id)
    return None if shipped is None else _shipped_variant(shipped, which)


@lru_cache(maxsize=4096)
def _shipped_thumb(image_id: str) -> tuple[bytes, str] | None:
    """The thumbnail of an image of a built-in template, kept apart from the larger versions: the gallery draws its
    tiles from thumbnails, some 10 KB each, and room for all of them is at most some 20 MB."""
    shipped = _shipped(image_id)
    return None if shipped is None else _shipped_variant(shipped, "thumb")


def _shipped_version(image_id: str, which: str) -> tuple[bytes, str] | None:
    if which == "thumb":
        return _shipped_thumb(image_id)
    if which == "display":
        return _shipped_bytes(image_id, which)
    # In full size, asked for once by an export: five hundred of them kept would be half a gigabyte.
    shipped = _shipped(image_id)
    return None if shipped is None else _shipped_variant(shipped, which)


def warm_shipped(image_id: str) -> None:
    """The thumbnail of an image of a built-in template made now, so the first gallery after a start does not wait
    for it."""
    _shipped_thumb(image_id)


def variant(db: Session, image_id: str, which: str) -> tuple[bytes, str]:
    """The bytes of a version: ``original``, ``full`` (what the export draws), ``display`` or ``thumb``."""
    from . import builtin, mockups

    # Only the images of built-in templates and mockup scenes go to their caches: an own image would take a place
    # there for nothing.
    shipped = _shipped_version(image_id, which) if builtin.is_image(image_id) or mockups.is_image(image_id) else None
    if shipped is not None:
        return shipped
    row = _row(db, image_id)
    if row.kind == "svg":
        return db.scalar(select(DesignImage.full).where(DesignImage.id == image_id)) or b"", TYPES["svg"]
    if which == "original":
        return db.scalar(select(DesignImage.original).where(DesignImage.id == image_id)) or b"", TYPES[row.kind]
    if which == "full":
        full = db.scalar(select(DesignImage.full).where(DesignImage.id == image_id))
        if full:
            return full, row.full_type or "image/jpeg"
        return db.scalar(select(DesignImage.original).where(DesignImage.id == image_id)) or b"", TYPES[row.kind]
    if which not in ("display", "thumb"):
        raise error("not_found", "Not found.", 404)
    column = DesignImage.display if which == "display" else DesignImage.thumb
    data = db.scalar(select(column).where(DesignImage.id == image_id))
    if not data:
        # Left out of a backup: made again from the original.
        original = db.scalar(select(DesignImage.original).where(DesignImage.id == image_id)) or b""
        made = _decoded(original, row.kind, row.name, STORED_PIXELS)
        # All of them together: one made by an earlier version may show other colours than those made now.
        row.full = made["full"]
        row.full_type = made["full_type"]
        row.display = made["display"]
        row.thumb = made["thumb"]
        db.commit()
        data = made[which]
    return data, "image/webp"


def guest_variant(db: Session, image_id: str, which: str) -> tuple[bytes, str]:
    """A version for a guest behind a link: the file as it came, but without what the camera wrote into it. A photo says
    where it was taken, often the owner's home."""
    data, media = variant(db, image_id, which)
    if which != "full" or media == TYPES["svg"]:
        return data, media
    try:
        return image_metadata.without(data), media
    except ValueError:
        # Built in a way only Pillow reads: the smaller version carries no metadata.
        return variant(db, image_id, "display")


def delete(db: Session, owner: int, image_id: str) -> None:
    row = _row(db, image_id)
    if row.owner_id != owner:
        raise error("not_found", "Not found.", 404)
    row.deleted_at = utcnow()
    db.commit()


def restore(db: Session, owner: int, image_id: str) -> DesignImage:
    row = _row(db, image_id)
    if row.owner_id != owner:
        raise error("not_found", "Not found.", 404)
    row.deleted_at = None
    db.commit()
    return row


def _counter(db: Session, account_id: int) -> Any:
    from .account_cleanup import Counts

    # The number is that of "Meine Bilder" (the question before deleting the account names them). The room is every
    # image the account owns: one taken out of "Meine Bilder" or never in it (a cut-out, an image of a design from a
    # file or a template) stays for the designs that show it, with all its versions.
    count = db.scalar(select(func.count()).select_from(DesignImage).where(DesignImage.owner_id == account_id,
                                                                          DesignImage.deleted_at.is_(None)))
    size = db.scalar(select(func.coalesce(func.sum(
        func.length(DesignImage.original) + func.coalesce(func.length(DesignImage.full), 0)
        + func.coalesce(func.length(DesignImage.display), 0) + func.coalesce(func.length(DesignImage.thumb), 0)), 0))
        .where(DesignImage.owner_id == account_id))
    return Counts(images=int(count or 0), bytes=int(size or 0))


@backup_hooks.keep_out
def _made_again(connection: sqlite3.Connection) -> None:
    """The smaller versions are made again when missing; a backup leaves them out."""
    connection.execute("UPDATE design_images SET display = NULL, thumb = NULL")


_installed = False


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import account_cleanup

    account_cleanup.register_counter(_counter)
