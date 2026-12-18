"""The mockup scenes that come with nexdesign: photos with a surface (a screen, a poster) a design goes onto.

Each scene is a folder in ``app/builtin_mockups`` with ``scene.json``, the photo and its layers: per surface a
``shade`` (multiplied; its alpha is where the surface is) and maybe a ``light`` (laid on with screen), and a
``front`` with what lies before the surfaces (a thumb, tape), cut out of the photo. Like the images of the built-in
templates, every file is served as an image under an id made from the scene and its bytes, so drawing, the export,
guests and the caches treat them like any other image.

``element`` gives the fields a mockup element carries: the element holds the ids and corners itself, so a design keeps
looking the same when a scene changes later.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import Any

FOLDER = Path(__file__).resolve().parent.parent / "builtin_mockups"
#: The groups of the gallery, in their order.
GROUPS = ("devices", "print", "drinkware", "fabric", "packaging")


@dataclass(frozen=True)
class Scene:
    key: str
    order: int
    data: dict[str, Any]
    #: served id -> file in the scene's folder
    files: dict[str, Path]
    #: file name -> served id
    ids: dict[str, str]


def _image_id(key: str, name: str, data: bytes) -> str:
    return hashlib.sha256(f"mockup/{key}/{name}/".encode() + hashlib.sha256(data).digest()).hexdigest()[:32]


@cache
def _all() -> tuple[Scene, ...]:
    found: list[Scene] = []
    if not FOLDER.is_dir():
        return ()
    for order, folder in enumerate(sorted(path for path in FOLDER.iterdir() if (path / "scene.json").is_file())):
        data = json.loads((folder / "scene.json").read_text(encoding="utf-8"))
        names = [data["photo"], *([data["front"]] if data.get("front") else [])]
        for surface in data["surfaces"]:
            names += [name for name in (surface.get("shade"), surface.get("light")) if name]
        ids = {name: _image_id(folder.name, name, (folder / name).read_bytes()) for name in names}
        found.append(Scene(key=folder.name, order=order, data=data, files={ids[name]: folder / name for name in names},
                           ids=ids))
    return tuple(found)


@cache
def _images() -> dict[str, Path]:
    return {image_id: path for scene in _all() for image_id, path in scene.files.items()}


def is_image(image_id: str) -> bool:
    """Whether the id is that of a photo or layer of a mockup scene."""
    return image_id in _images()


def image(image_id: str) -> tuple[bytes, dict[str, Any]] | None:
    """The bytes of a photo or layer of a scene, with a name for the image row; None for other ids."""
    path = _images().get(image_id)
    if path is None:
        return None
    return path.read_bytes(), {"name": f"{path.parent.name}/{path.name}"}


def image_ids() -> list[str]:
    return list(_images())


def element(scene: Scene) -> dict[str, Any]:
    """The fields of a new mockup element of this scene (without place and size)."""
    data = scene.data
    return {
        "type": "mockup",
        "scene": scene.key,
        "photo": scene.ids[data["photo"]],
        "pixels": list(data["pixels"]),
        "front": scene.ids[data["front"]] if data.get("front") else None,
        "surfaces": [
            {
                "quad": surface["quad"],
                "aspect": surface["aspect"],
                "warp": surface.get("warp"),
                "shade": scene.ids[surface["shade"]] if surface.get("shade") else None,
                "light": scene.ids[surface["light"]] if surface.get("light") else None,
                "content": None,
            }
            for surface in data["surfaces"]
        ],
        "lighting": True,
    }


def _names(value: Any) -> dict[str, str]:
    if isinstance(value, dict):
        de, en = str(value.get("de") or ""), str(value.get("en") or "")
        return {"de": de or en, "en": en or de}
    return {"de": str(value or ""), "en": str(value or "")}


def listing() -> list[dict[str, Any]]:
    """The scenes for the gallery, by group and then by their folder's name; names in German and English (the
    gallery of the workbench searches both)."""
    rank = {group: at for at, group in enumerate(GROUPS)}
    scenes = sorted(_all(), key=lambda scene: (rank.get(scene.data.get("group"), len(GROUPS)), scene.order))
    return [
        {
            "key": scene.key,
            "name": _names(scene.data.get("name")),
            "group": scene.data.get("group", ""),
            "words": list(scene.data.get("words", [])),
            "origin": scene.data.get("origin") or {},
            "element": element(scene),
        }
        for scene in scenes
    ]


def reset() -> None:
    _all.cache_clear()
    _images.cache_clear()
