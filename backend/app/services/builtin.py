"""The templates that come with nexdesign: ``.nexdesign`` files in ``app/builtin_templates``, read once.

They are not rows: an update that brings new, changed or fewer files changes the gallery at the next start, and designs
made from them stay as they are, because "Verwenden" copies document and images into the account.

Each file is a template file (``services/nexfile.py``). Its document and texts are German; ``info.json`` carries
``i18n: {"en": {"name", "tags", "description", "texts": {German text: English text}}}`` for every other language of the
interface. A text is translated where a ``text`` field holds exactly a key of ``texts``, so a template keeps
each sentence in one run.

Their images are served under ids made from the file and the image (32 hex, like the images of the accounts), so the
gallery draws them without copying anything (they are in the file, no other service is asked).

A thousand templates bring some 400 MB of photos: only where each image lies is kept, its bytes are read from the
file when asked (the smaller versions the gallery shows are kept by ``images``). The documents are kept as their
JSON text, read anew for each use.
"""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Any

from . import motion, nexfile

FOLDER = Path(__file__).resolve().parent.parent / "builtin_templates"
PREFIX = "b-"
#: While True, the operator sees a tick box "Behalten" on each built-in template. Off: every built-in template
#: stays.
SELECTION_PENDING = False


class _Images(Mapping[str, tuple[bytes, dict[str, Any]]]):
    """The images of one template by their served id: (bytes, entry of info.json), the bytes read from the file."""

    def __init__(self, path: Path, where: dict[str, tuple[str, dict[str, Any]]]) -> None:
        self.path = path
        #: served id -> (id in the file, entry of info.json)
        self.where = where

    def __getitem__(self, image_id: str) -> tuple[bytes, dict[str, Any]]:
        local, entry = self.where[image_id]
        with zipfile.ZipFile(self.path) as archive:
            return archive.read(f"images/{local}"), entry

    def __iter__(self) -> Iterator[str]:
        return iter(self.where)

    def __len__(self) -> int:
        return len(self.where)

    def __contains__(self, image_id: object) -> bool:
        return image_id in self.where


@dataclass
class Builtin:
    id: str
    order: int
    info: dict[str, Any]
    #: The document as JSON text; ``document`` reads it.
    text: str
    #: Its format, read once: the gallery filters by it.
    format: dict[str, Any]
    #: served id -> (bytes, entry of info.json), read from the file when asked
    images: Mapping[str, tuple[bytes, dict[str, Any]]] = field(default_factory=dict)
    #: Whether it moves (``services.motion.moves``): the filter "Bewegt" and the play mark of the tile.
    animated: bool = False

    @property
    def document(self) -> dict[str, Any]:
        """The document, a fresh copy each time."""
        return json.loads(self.text)


def _image_id(stem: str, local: str, data: bytes) -> str:
    return hashlib.sha256(f"builtin/{stem}/{local}/".encode() + hashlib.sha256(data).digest()).hexdigest()[:32]


def _rename(value: Any, names: dict[str, str]) -> Any:
    if isinstance(value, dict):
        out = {key: _rename(item, names) for key, item in value.items()}
        if isinstance(out.get("image"), str) and out["image"] in names:
            out["image"] = names[out["image"]]
        return out
    if isinstance(value, list):
        return [_rename(item, names) for item in value]
    return value


@cache
def _all() -> tuple[Builtin, ...]:
    found: list[Builtin] = []
    if not FOLDER.is_dir():
        return ()
    for order, path in enumerate(sorted(FOLDER.glob(f"*{nexfile.SUFFIX}"))):
        stem = path.stem
        opened = nexfile.read(io.BytesIO(path.read_bytes()))
        if opened.info.get("kind") != "template":
            continue
        names = {local: _image_id(stem, local, data) for local, (data, _entry) in opened.images.items()}
        doc = _rename(opened.document, names)
        found.append(Builtin(
            id=PREFIX + stem,
            order=order,
            info=opened.info,
            text=json.dumps(doc, ensure_ascii=False, separators=(",", ":")),
            format=dict(doc["format"]),
            images=_Images(path, {names[local]: (local, entry) for local, (_data, entry) in opened.images.items()}),
            animated=motion.moves(opened.document),
        ))
    return tuple(found)


def all_builtin() -> tuple[Builtin, ...]:
    return _all()


def by_id(template_id: str) -> Builtin | None:
    return next((item for item in _all() if item.id == template_id), None)


@cache
def _images() -> dict[str, Builtin]:
    return {image_id: template for template in _all() for image_id in template.images}


def is_image(image_id: str) -> bool:
    """Whether the id is that of an image of a built-in template (an own image has an id of the same form)."""
    return image_id in _images()


def image_ids() -> list[str]:
    """The ids of all images of the built-in templates."""
    return list(_images())


#: How many built-in templates the gallery shows on its first pages (two of 60): their images are made after a start.
WARM_TEMPLATES = 120


def warm_image_ids() -> list[str]:
    """The images of the built-in templates the gallery shows first, in its order: made after a start, so the first
    gallery does not wait for them. The rest are made when asked for."""
    return [image_id for item in _all()[:WARM_TEMPLATES] for image_id in item.images]


def image(image_id: str) -> tuple[bytes, dict[str, Any]] | None:
    """The bytes and entry of an image of a built-in template, or None."""
    template = _images().get(image_id)
    return None if template is None else template.images[image_id]


def _language(info: dict[str, Any], lang: str) -> dict[str, Any]:
    i18n = info.get("i18n") if isinstance(info.get("i18n"), dict) else {}
    found = i18n.get(lang)
    return found if isinstance(found, dict) else {}


def _translate(value: Any, texts: dict[str, str]) -> Any:
    if isinstance(value, dict):
        return {key: (texts.get(item, item) if key == "text" and isinstance(item, str) else _translate(item, texts))
                for key, item in value.items()}
    if isinstance(value, list):
        return [_translate(item, texts) for item in value]
    return value


def meta(item: Builtin, lang: str) -> dict[str, Any]:
    """Name, words and description in the language of the person; German where a translation is missing."""
    template = item.info.get("template") if isinstance(item.info.get("template"), dict) else {}
    other = _language(item.info, lang)
    tags = other.get("tags") if isinstance(other.get("tags"), list) else template.get("tags", [])
    return {
        "name": str(other.get("name") or item.info.get("name") or ""),
        "occasion": str(template.get("occasion", "")),
        "tags": [str(tag) for tag in tags],
        "description": str(other.get("description") or template.get("description") or ""),
    }


def document_in(item: Builtin, lang: str) -> dict[str, Any]:
    """The document with its texts in the language of the person."""
    texts = _language(item.info, lang).get("texts")
    if isinstance(texts, dict) and texts:
        return _translate(item.document, {str(key): str(value) for key, value in texts.items()})
    return item.document


def reset() -> None:
    """Read the folder again (tests)."""
    _all.cache_clear()
    _images.cache_clear()
