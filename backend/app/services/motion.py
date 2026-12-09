"""Whether a document moves ("bewegt"): the same answer as ``moves`` in ``frontend/src/designs/present/animation.ts``.

A design moves when a page has an animation, a transition or a duration of its own, or an element has an animation of
its own (an entrance or exit, a loop, a click step, a start or an end, a way of its own) or a moving sticker ("Bewegt")
lies on a page, in a group too. Unknown values count as their default, as the frontend reads them. Shared cases in
``frontend/src/designs/present/motionCases.json`` keep both sides equal.
"""

from __future__ import annotations

import math
from typing import Any

BASIC_MOTIONS = ("fade", "rise", "slide", "zoom", "pop", "wipe", "float", "blur", "stamp", "quake", "tumble", "neon",
                 "collage", "bar")
TEXT_MOTIONS = ("typewriter", "ascend", "jump", "focus", "block", "shift", "merge", "burst", "roll", "skate", "scatter")
PAGE_MOTIONS = ("none", *BASIC_MOTIONS, "sequence")
ELEMENT_MOTIONS = ("page", "none", *BASIC_MOTIONS, *TEXT_MOTIONS, "path")
TRANSITIONS = ("none", "fade", "push", "zoom", "circle", "line", "glide", "colorWipe", "flow", "stack", "overlay")
#: As ``motionPath.ts`` reads a way: at most this many points, of which two must be usable.
MAX_PATH_POINTS = 64
LOOPS = ("none", "pulse", "wiggle", "spin", "blink", "zoomIn", "pan")

#: Words that find moving templates in the gallery, folded (umlauts kept); a search for at least three letters of one
#: of them counts ("anim", "vid").
MOTION_WORDS = ("animiert", "animation", "bewegt", "bewegung", "video", "gif", "animated", "moving", "motion")


def _number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _raw(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _has_path(raw: Any) -> bool:
    """Whether a stored way is one (``motionPath.ts › pathOf``): at least two points with numbers for x and y."""
    points = raw.get("points") if isinstance(raw, dict) else None
    if not isinstance(points, list):
        return False
    usable = [one for one in points[:MAX_PATH_POINTS]
              if isinstance(one, list) and len(one) >= 2 and _number(one[0]) and _number(one[1])]
    return len(usable) >= 2


def _has_sticker(elements: Any) -> bool:
    """Whether elements hold a moving sticker that shows, in groups too (``animation.ts › hasSticker``)."""
    if not isinstance(elements, list):
        return False
    for element in elements:
        if not isinstance(element, dict):
            continue
        if element.get("type") == "sticker" and not element.get("hidden"):
            return True
        if element.get("type") == "group" and _has_sticker(element.get("children")):
            return True
    return False


def _element_moves(element: Any) -> bool:
    if not isinstance(element, dict) or not isinstance(element.get("animation"), dict):
        return False
    raw = element["animation"]
    kind = raw.get("kind") if raw.get("kind") in ELEMENT_MOTIONS else "page"
    if kind == "path" and not _has_path(raw.get("path")):
        kind = "page"
    loop = raw.get("loop") if raw.get("loop") in LOOPS else "none"
    return (kind not in ("page", "none") or loop != "none" or raw.get("click") is True
            or _number(raw.get("from")) or _number(raw.get("until")))


def page_moves(page: Any) -> bool:
    if not isinstance(page, dict):
        return False
    if _raw(page.get("animation")).get("kind") in PAGE_MOTIONS[1:]:
        return True
    if _raw(page.get("transition")).get("kind") in TRANSITIONS[1:]:
        return True
    if _number(page.get("duration")):
        return True
    elements = page.get("elements")
    if _has_sticker(elements):
        return True
    return isinstance(elements, list) and any(_element_moves(element) for element in elements)


def moves(doc: dict[str, Any] | None) -> bool:
    pages = doc.get("pages") if isinstance(doc, dict) else None
    return isinstance(pages, list) and any(page_moves(page) for page in pages)


def _motion_word(word: str) -> bool:
    return len(word) >= 3 and any(known.startswith(word) for known in MOTION_WORDS)


def split_query(query: str) -> tuple[bool, str]:
    """A search (already folded) split into whether it names motion ("animiert", "bewegt", "Video", "GIF" or the
    start of one, at least three letters) and the rest of its words."""
    words = query.split()
    rest = [word for word in words if not _motion_word(word)]
    return len(rest) < len(words), " ".join(rest)
