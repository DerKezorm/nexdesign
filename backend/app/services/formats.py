"""The predefined formats: 44 formats in four groups.

``formats.json`` is the same file as ``frontend/src/designs/formats.json`` (a test holds the two together); the names
of the formats are words of the interface, in every language of the family. A design keeps the size it was made in:
a later change to this list reaches only new designs.
"""

from __future__ import annotations

import json
from functools import cache
from pathlib import Path
from typing import Any

from ..errors import error
from . import document

FILE = Path(__file__).with_name("formats.json")


@cache
def _data() -> dict[str, Any]:
    return json.loads(FILE.read_text(encoding="utf-8"))


def groups() -> list[str]:
    return list(_data()["groups"])


def by_key(key: str) -> dict[str, Any] | None:
    return next((fmt for fmt in _data()["formats"] if fmt["key"] == key), None)


def resolve(key: str | None, width: float | None, height: float | None, unit: str | None) -> tuple[dict[str, Any], str]:
    """The format a request asks for and its group: a predefined one by its key, else an own size in the bounds of its
    unit. Raises 422 ``invalid_format`` or ``invalid_size``."""
    if key:
        found = by_key(key)
        if found is None:
            raise error("invalid_format", "There is no such format.", 422)
        return {"key": found["key"], "width": found["width"], "height": found["height"], "unit": found["unit"]}, found[
            "group"
        ]
    if unit not in document.UNITS or width is None or height is None:
        raise error("invalid_size", "The size is not valid.", 422)
    if not document.size_ok(width, height, unit):
        low, high = document.BOUNDS[unit]
        raise error("invalid_size", "The size is not valid.", 422, unit=unit, low=low, high=high)
    if unit == "px":
        width, height = int(width), int(height)
    return {"key": "", "width": width, "height": height, "unit": unit}, ""
