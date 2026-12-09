"""The templates that come with nexdesign: ``.nexdesign`` files in ``app/builtin_templates``, read once.

They are not rows: an update that brings new, changed or fewer files changes the gallery at the next start, and designs
made from them stay as they are, because "Verwenden" copies document and images into the account.

Each file is a template file (``services/nexfile.py``). Its document and texts are German; ``info.json`` carries
``i18n: {"en": {"name", "tags", "description", "texts": {German text: English text}}}`` for every other language of the
interface. A text is translated where a ``text`` field holds exactly a key of ``texts``, so a template keeps
each sentence in one run.

Their images are served under ids made from the file and the image (32 hex, like the images of the accounts), so the
gallery draws them without copying anything (they are in the file, no other service is asked).
"""

from __future__ import annotations

import copy
import hashlib
import io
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


@dataclass
class Builtin:
    id: str
    order: int
    info: dict[str, Any]
    document: dict[str, Any]
    #: served id -> (bytes, entry of info.json)
    images: dict[str, tuple[bytes, dict[str, Any]]] = field(default_factory=dict)
    #: Whether it moves (``services.motion.moves``): the filter "Bewegt" and the play mark of the tile.
    animated: bool = False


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
        found.append(Builtin(
            id=PREFIX + stem,
            order=order,
            info=opened.info,
            document=_rename(opened.document, names),
            images={names[local]: item for local, item in opened.images.items()},
            animated=motion.moves(opened.document),
        ))
    return tuple(found)


def all_builtin() -> tuple[Builtin, ...]:
    return _all()


def by_id(template_id: str) -> Builtin | None:
    return next((item for item in _all() if item.id == template_id), None)


@cache
def _images() -> dict[str, tuple[bytes, dict[str, Any]]]:
    return {image_id: item for template in _all() for image_id, item in template.images.items()}


def image_ids() -> list[str]:
    """The ids of all images of the built-in templates."""
    return list(_images())


def image(image_id: str) -> tuple[bytes, dict[str, Any]] | None:
    """The bytes and entry of an image of a built-in template, or None."""
    return _images().get(image_id)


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
    return copy.deepcopy(item.document)


def reset() -> None:
    """Read the folder again (tests)."""
    _all.cache_clear()
    _images.cache_clear()
