"""The document of a design: one JSON object that holds everything the design is.

```
{"schema": 1,
 "format": {"key": "flyer-a5", "width": 148, "height": 210, "unit": "mm"},
 "pages": [{"id": "p1", "name": "", "background": "#ffffff", "elements": [...]}]}
```

- ``format``: the size in its own unit (px, mm, in) and the key of the predefined format it came from
  ("" for an own size). Every page has this size.
- Lengths of elements are design pixels: a pixel of a px format, 1/96 inch of a mm or in format (``page_px``). The
  workbench shows them in the unit of the format.
- An element has ``id``, ``type``, ``name``, ``x``, ``y``, ``width``, ``height`` (its box before rotation, the top left
  corner in the page), ``rotation`` (degrees, around the box's centre), ``opacity`` (0 to 1), ``locked`` and ``hidden``.
  A ``group`` has ``children`` placed inside its own box. Each kind of element adds its own fields (``shape``,
  ``text``, ``image`` ...); the server keeps fields it does not know, so an older server never loses what a newer page
  wrote.
- ``schema`` counts up when a later version has to change documents it finds; ``upgrade`` brings an older document to
  the current one when it is read, so a design never looks different after an update.

"Design als Datei" and the versions keep exactly this object.
"""

from __future__ import annotations

import json
import math
import secrets
from copy import deepcopy
from typing import Any

from ..config import get_settings
from ..errors import error

SCHEMA = 1
#: The most pages a design has.
MAX_PAGES = 100
#: The most bytes a stored document takes; far above anything a person makes by hand (500 elements a page).
MAX_BYTES = get_settings().max_design_mb * 1024 * 1024
#: Groups inside groups, at most this deep.
MAX_DEPTH = 24
#: The most elements a tile's preview keeps of the first page.
PREVIEW_ELEMENTS = 300

UNITS = ("px", "mm", "in")
#: Design pixels per unit.
PX_PER = {"px": 1.0, "mm": 96 / 25.4, "in": 96.0}
#: The bounds of an own size, per unit.
BOUNDS = {"px": (40, 8000), "mm": (10, 2000), "in": (0.4, 80)}


def new_id(prefix: str = "") -> str:
    return prefix + secrets.token_hex(8)


def page_px(fmt: dict[str, Any]) -> tuple[float, float]:
    """The size of a page in design pixels."""
    factor = PX_PER[fmt["unit"]]
    return fmt["width"] * factor, fmt["height"] * factor


def _within_bounds(fmt: dict[str, Any]) -> bool:
    """A page no smaller and no larger than an own size may be: nothing divides by a page of no width."""
    low, high = BOUNDS[fmt["unit"]]
    return low <= fmt["width"] <= high and low <= fmt["height"] <= high


def size_ok(width: float, height: float, unit: str) -> bool:
    low, high = BOUNDS[unit]
    if unit == "px" and (width != int(width) or height != int(height)):
        return False
    return low <= width <= high and low <= height <= high


def blank_page() -> dict[str, Any]:
    return {"id": new_id("p"), "name": "", "background": "#ffffff", "elements": []}


def new_document(fmt: dict[str, Any]) -> dict[str, Any]:
    """A design with one empty page."""
    return {"schema": SCHEMA, "format": dict(fmt), "pages": [blank_page()]}


def upgrade(document: dict[str, Any]) -> dict[str, Any]:
    """An older document as the current version reads it. Schema 1 is the first; later versions add
    their steps here, each from one number to the next."""
    return document


def _number(value: Any) -> bool:
    return isinstance(value, int | float) and not isinstance(value, bool) and math.isfinite(value)


def _check_elements(elements: Any, depth: int, seen: set[str]) -> int:
    if not isinstance(elements, list):
        raise _invalid()
    if depth > MAX_DEPTH:
        raise _invalid()
    count = 0
    for element in elements:
        if not isinstance(element, dict):
            raise _invalid()
        ident = element.get("id")
        if not isinstance(ident, str) or not 0 < len(ident) <= 64 or ident in seen:
            raise _invalid()
        seen.add(ident)
        if not isinstance(element.get("type"), str):
            raise _invalid()
        for key in ("x", "y", "width", "height", "rotation", "opacity"):
            if key in element and not _number(element[key]):
                raise _invalid()
        if not isinstance(element.get("name", ""), str):
            raise _invalid()
        count += 1
        if element["type"] == "group":
            count += _check_elements(element.get("children"), depth + 1, seen)
    return count


def _invalid() -> Exception:
    return error("invalid_document", "The design is not valid.", 422)


def check(document: Any) -> dict[str, Any]:
    """A document as the workbench sends it, checked for its frame; what each kind of element holds is its own
    business. Raises 422 ``invalid_document``; too many pages are ``too_many_pages``."""
    if not isinstance(document, dict) or document.get("schema") != SCHEMA:
        raise _invalid()
    fmt = document.get("format")
    if (
        not isinstance(fmt, dict)
        or fmt.get("unit") not in UNITS
        or not _number(fmt.get("width"))
        or not _number(fmt.get("height"))
        or not isinstance(fmt.get("key", ""), str)
        or not _within_bounds(fmt)
    ):
        raise _invalid()
    pages = document.get("pages")
    if not isinstance(pages, list) or not pages:
        raise _invalid()
    if len(pages) > MAX_PAGES:
        raise error("too_many_pages", "A design has at most 100 pages.", 422, limit=MAX_PAGES)
    seen: set[str] = set()
    for page in pages:
        if not isinstance(page, dict) or not isinstance(page.get("id"), str) or not page["id"]:
            raise _invalid()
        if not isinstance(page.get("name", ""), str) or len(page.get("name", "")) > 120:
            raise _invalid()
        if not isinstance(page.get("background", ""), str):
            raise _invalid()
        _check_elements(page.get("elements"), 0, seen)
    return document


def dumps(document: dict[str, Any]) -> str:
    text = json.dumps(document, ensure_ascii=False, separators=(",", ":"))
    if len(text.encode()) > MAX_BYTES:
        raise error("design_too_large", "The design is too large.", 413)
    return text


def loads(text: str) -> dict[str, Any]:
    return upgrade(json.loads(text))


def _texts(value: Any, found: list[str]) -> None:
    if isinstance(value, dict):
        for key, inner in value.items():
            if key == "text" and isinstance(inner, str):
                found.append(inner)
            else:
                _texts(inner, found)
    elif isinstance(value, list):
        for inner in value:
            _texts(inner, found)


def texts(document: dict[str, Any]) -> str:
    """Every text in the design, for the search: whatever an element keeps under ``text``."""
    found: list[str] = []
    for page in document["pages"]:
        _texts(page["elements"], found)
    return "\n".join(found)


def preview(document: dict[str, Any]) -> dict[str, Any]:
    """The first page as a tile draws it: its size in design pixels, background and elements, at most
    ``PREVIEW_ELEMENTS`` of them, hidden ones left out, and the animation and duration of the page."""
    width, height = page_px(document["format"])
    page = document["pages"][0]
    shown = [element for element in page["elements"] if not element.get("hidden")][:PREVIEW_ELEMENTS]
    found = {"width": width, "height": height, "background": page.get("background", "#ffffff"), "elements": shown}
    if isinstance(page.get("fill"), dict):
        found["fill"] = page["fill"]
    # What the tile plays when it moves (the elements carry their own animations).
    if isinstance(page.get("animation"), dict):
        found["animation"] = page["animation"]
    if _number(page.get("duration")):
        found["duration"] = page["duration"]
    return found


# ---- Another format ----------------------------------------------------------------------------------


def _scale_element(element: dict[str, Any], factor: float) -> None:
    """An element and everything in it larger or smaller by ``factor``, its position left to the caller. Fields of
    kinds that have lengths of their own (a font size, a line width) scale with it as they are added here."""
    element["width"] = element.get("width", 0) * factor
    element["height"] = element.get("height", 0) * factor
    for key in ("fontSize", "strokeWidth", "radius"):
        if _number(element.get(key)):
            element[key] = element[key] * factor
    stroke = element.get("stroke")
    if isinstance(stroke, dict) and _number(stroke.get("width")):
        stroke["width"] = stroke["width"] * factor
    # Text: the sizes of the field and of its runs, the lengths of its effect.
    style = element.get("style")
    if isinstance(style, dict) and _number(style.get("size")):
        style["size"] = style["size"] * factor
    for paragraph in element.get("paragraphs", []) if isinstance(element.get("paragraphs"), list) else []:
        for run in paragraph.get("runs", []) if isinstance(paragraph, dict) else []:
            if isinstance(run, dict) and _number(run.get("size")):
                run["size"] = run["size"] * factor
    effect = element.get("effect")
    if isinstance(effect, dict):
        for key in ("distance", "blur", "width", "radius", "padding"):
            if _number(effect.get(key)):
                effect[key] = effect[key] * factor
    # The shadow or glow of an element.
    shadow = element.get("shadow")
    if isinstance(shadow, dict):
        for key in ("distance", "blur"):
            if _number(shadow.get(key)):
                shadow[key] = shadow[key] * factor
    if element.get("type") == "table":
        _scale_table(element, factor)
    for child in element.get("children", []) if element.get("type") == "group" else []:
        child["x"] = child.get("x", 0) * factor
        child["y"] = child.get("y", 0) * factor
        _scale_element(child, factor)


def _scale_table(element: dict[str, Any], factor: float) -> None:
    """A table: its columns, least row heights, padding, line widths and the sizes in its cells."""
    for key in ("cols", "rows"):
        if isinstance(element.get(key), list):
            element[key] = [one * factor if _number(one) else one for one in element[key]]
    if _number(element.get("padding")):
        element["padding"] = element["padding"] * factor
    for key in ("h", "v"):
        for line in element.get(key, []) if isinstance(element.get(key), list) else []:
            if isinstance(line, list):
                line[:] = [one * factor if _number(one) else one for one in line]
    for line in element.get("cells", []) if isinstance(element.get("cells"), list) else []:
        for cell in line if isinstance(line, list) else []:
            if not isinstance(cell, dict):
                continue
            style = cell.get("style")
            if isinstance(style, dict) and _number(style.get("size")):
                style["size"] = style["size"] * factor
            for paragraph in cell.get("paragraphs", []) if isinstance(cell.get("paragraphs"), list) else []:
                for run in paragraph.get("runs", []) if isinstance(paragraph, dict) else []:
                    if isinstance(run, dict) and _number(run.get("size")):
                        run["size"] = run["size"] * factor


def _bounds(element: dict[str, Any]) -> tuple[float, float]:
    """Width and height of the element's box once it is turned."""
    angle = math.radians(element.get("rotation", 0) or 0)
    width, height = element.get("width", 0), element.get("height", 0)
    cos, sin = abs(math.cos(angle)), abs(math.sin(angle))
    return width * cos + height * sin, width * sin + height * cos


# ---- Adapted to another format ("Format ändern") ---------------------------------------------------------------------
#
# Resizing a design without a re-layout by AI: photos and bands that fill the page or a side of it stretch to the
# new page with a new crop, small things at an edge keep to that edge, what lies on a photo or a card goes with it, and
# the rest keeps its places to each other, grown or shrunk by the one factor that fits the old page into the new one and
# centred. Texts never stretch.

#: An element touches an edge of its container this close to it, as a share of the container's length on that axis.
TOUCH = 0.03
#: An element is near an edge within this share of its container's shorter side.
NEAR = 0.1
#: Only an element up to this share of its container's length on an axis keeps to an edge on that axis.
ANCHOR_MOST = 0.5
#: A panel (a card, an inset frame line) covers at least this share of its container on both axes.
PANEL = 0.85
#: A photo or band touching one edge of an axis and covering more than this share of it grows on that axis too.
BIG = 0.4
#: Kinds of elements that may stretch, and the shapes they may have when they do.
STRETCHING = {"frame", "image", "shape"}
STRETCHING_SHAPES = {None, "", "rect", "path", "ellipse"}

Box = tuple[float, float, float, float]


def _turned(element: dict[str, Any]) -> bool:
    return bool((element.get("rotation") or 0) % 360)


def _outer(element: dict[str, Any]) -> Box:
    """The box around the element as it is turned: left, top, width, height."""
    span_w, span_h = _bounds(element)
    cx = element.get("x", 0) + element.get("width", 0) / 2
    cy = element.get("y", 0) + element.get("height", 0) / 2
    return cx - span_w / 2, cy - span_h / 2, span_w, span_h


def _may_stretch(element: dict[str, Any]) -> bool:
    return (element.get("type") in STRETCHING and element.get("shape") in STRETCHING_SHAPES
            and not _turned(element))


def _inside(inner: Box, outer: Box, slack: float = 0.5) -> bool:
    return (inner[0] >= outer[0] - slack and inner[1] >= outer[1] - slack
            and inner[0] + inner[2] <= outer[0] + outer[2] + slack
            and inner[1] + inner[3] <= outer[1] + outer[3] + slack)


def _recrop(element: dict[str, Any], old_w: float, old_h: float) -> None:
    """A new crop for a photo whose box changed its shape: the smallest part of the picture in the new shape that holds
    all it showed before, as far as the picture goes, around the same middle. The picture's own shape follows from the
    old crop, which showed it undistorted."""
    if not element.get("image"):
        return
    new_w, new_h = element.get("width", 0), element.get("height", 0)
    if min(old_w, old_h, new_w, new_h) <= 0:
        return
    raw = element.get("crop") if isinstance(element.get("crop"), dict) else {}
    cw = min(1.0, max(0.001, raw.get("w", 1) if _number(raw.get("w")) else 1))
    ch = min(1.0, max(0.001, raw.get("h", 1) if _number(raw.get("h")) else 1))
    cx = min(1 - cw, max(0.0, raw.get("x", 0) if _number(raw.get("x")) else 0))
    cy = min(1 - ch, max(0.0, raw.get("y", 0) if _number(raw.get("y")) else 0))
    aspect = old_w / old_h * ch / cw  # the picture's width in units of its height
    middle_x, middle_y = (cx + cw / 2) * aspect, cy + ch / 2
    want = new_w / new_h
    w, h = cw * aspect, ch
    if w / h < want:
        w = h * want
    else:
        h = w / want
    shrink = min(1.0, aspect / w, 1 / h)
    w, h = w * shrink, h * shrink
    left = min(max(middle_x - w / 2, 0), aspect - w)
    top = min(max(middle_y - h / 2, 0), 1 - h)
    element["crop"] = {**raw, "x": round(left / aspect, 4), "y": round(top, 4), "w": round(w / aspect, 4),
                       "h": round(h, 4)}


def _place_axis(start: float, length: float, old: tuple[float, float], new: tuple[float, float], k: float,
                near: float, credit: bool) -> float:
    """Where an element that grows or shrinks by ``k`` starts on one axis of its container (``old`` and ``new`` are
    the container's start and length before and after): at the edge it kept to, else with the rest, centred."""
    before, after = start - old[0], old[0] + old[1] - (start + length)
    by_start = new[0] + before * k
    by_end = new[0] + new[1] - after * k - length * k
    if credit or length <= ANCHOR_MOST * old[1]:
        at_start, at_end = before <= near, after <= near
        if credit and at_start == at_end:
            at_start, at_end = before <= after, before > after
        if at_start and not at_end:
            return by_start
        if at_end and not at_start:
            return by_end
    return new[0] + (new[1] - old[1] * k) / 2 + before * k


def _stretch_axis(start: float, length: float, old: tuple[float, float], new: tuple[float, float], k: float,
                  mode: str) -> tuple[float, float]:
    """Start and length of a photo or band that reaches to the edges of its container on one axis (``mode`` "both")
    or to one of them ("start", "end"): an edge it reaches stays at that edge, its inset grown or shrunk by ``k``; a
    free edge goes with the rest of the page."""
    before, after = start - old[0], old[0] + old[1] - (start + length)
    with_rest = new[0] + (new[1] - old[1] * k) / 2
    first = new[0] + before * k if mode in ("both", "start") else with_rest + before * k
    last = new[0] + new[1] - after * k if mode in ("both", "end") else with_rest + (before + length) * k
    return first, max(1.0, last - first)


def _stretch_modes(outer: Box, container: Box, near: float) -> list[str | None]:
    """For each axis, how a photo, card or band spans its container: "both" edges (it touches both, or it is a panel
    close to all four), one edge it touches while covering a good part of the axis ("start", "end"), or not (None)."""
    before = [outer[i] - container[i] for i in (0, 1)]
    after = [container[i] + container[i + 2] - (outer[i] + outer[i + 2]) for i in (0, 1)]
    panel = all(outer[i + 2] >= PANEL * container[i + 2] and before[i] <= near and after[i] <= near for i in (0, 1))
    modes: list[str | None] = []
    for i in (0, 1):
        touch = TOUCH * container[i + 2]
        if panel or (before[i] <= touch and after[i] <= touch):
            modes.append("both")
        elif outer[i + 2] > BIG * container[i + 2] and (before[i] <= touch) != (after[i] <= touch):
            modes.append("start" if before[i] <= touch else "end")
        else:
            modes.append(None)
    return modes


def _adapt_page(page: dict[str, Any], old_page: Box, new_page: Box, k: float) -> None:
    hosts: list[tuple[Box, Box]] = []
    for element in page["elements"]:
        outer = _outer(element)
        old_box: Box = (element.get("x", 0), element.get("y", 0), element.get("width", 0), element.get("height", 0))
        was_inside = _inside(outer, old_page)
        # The smallest photo, card or band under it that holds it whole, else the page.
        container, moved = old_page, new_page
        for host_old, host_new in hosts:
            if host_old[2] * host_old[3] < container[2] * container[3] and _inside(outer, host_old) and \
                    host_old[2] * host_old[3] > outer[2] * outer[3]:
                container, moved = host_old, host_new
        near = NEAR * min(old_page[2], old_page[3], max(container[2], container[3]))
        modes = _stretch_modes(outer, container, near) if _may_stretch(element) else [None, None]
        credit = bool(element.get("creditLine"))
        _scale_element(element, k)
        if any(modes):
            placed = []
            for i in (0, 1):
                old_axis, new_axis = (container[i], container[i + 2]), (moved[i], moved[i + 2])
                mode = modes[i]
                if mode:
                    placed.append(_stretch_axis(old_box[i], old_box[i + 2], old_axis, new_axis, k, mode))
                else:
                    first = _place_axis(old_box[i], old_box[i + 2], old_axis, new_axis, k, near, credit)
                    placed.append((first, old_box[i + 2] * k))
            element["x"], element["width"] = placed[0]
            element["y"], element["height"] = placed[1]
            _recrop(element, old_box[2], old_box[3])
        else:
            span_w, span_h = _bounds(element)
            left = _place_axis(outer[0], outer[2], (container[0], container[2]), (moved[0], moved[2]), k, near, credit)
            top = _place_axis(outer[1], outer[3], (container[1], container[3]), (moved[1], moved[3]), k, near, credit)
            cx, cy = left + span_w / 2, top + span_h / 2
            if was_inside:
                # What lay on the page stays on it; what reached over the edge before may do so still.
                if span_w > new_page[2] or span_h > new_page[3]:
                    shrink = min(new_page[2] / span_w if span_w else 1, new_page[3] / span_h if span_h else 1)
                    _scale_element(element, shrink)
                    span_w, span_h = _bounds(element)
                cx = min(max(cx, span_w / 2), new_page[2] - span_w / 2)
                cy = min(max(cy, span_h / 2), new_page[3] - span_h / 2)
            element["x"] = cx - element["width"] / 2
            element["y"] = cy - element["height"] / 2
        if element.get("type") in STRETCHING and not element.get("hidden"):
            hosts.append((outer, _outer(element)))


def adapt(document: dict[str, Any], fmt: dict[str, Any]) -> dict[str, Any]:
    """A copy of the document in another format, adapted as described above: for "Format ändern" (a copy or in the
    design itself) and for template pages in another format (side part "Vorlagen")."""
    copy = deepcopy(document)
    old_w, old_h = page_px(document["format"])
    new_w, new_h = page_px(fmt)
    k = min(new_w / old_w, new_h / old_h)
    left, top = (new_w - old_w * k) / 2, (new_h - old_h * k) / 2
    copy["format"] = dict(fmt)
    for page in copy["pages"]:
        _adapt_page(page, (0, 0, old_w, old_h), (0, 0, new_w, new_h), k)
        guides = page.get("guides")
        if isinstance(guides, dict):
            for axis, shift in (("x", left), ("y", top)):
                values = guides.get(axis)
                if isinstance(values, list):
                    guides[axis] = [round(shift + v * k, 1) for v in values if _number(v)]
        page["id"] = new_id("p")
    return copy
