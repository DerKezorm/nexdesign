"""The built-in templates stay distinct: no two share a name in the same format, no two
have the same or a near-identical layout, and the templates from 457 on have names of their own and use a photo only
sparingly and never twice in the same role.

A layout is compared as a bag of its elements (page, kind, shape and where they lie on a coarse grid of sixths): two
templates of one format whose bags overlap by ``TWIN`` or more are twins. The most alike pair of the first 376
templates shares 0.57 of its elements.
"""

from __future__ import annotations

import collections
import itertools
import re
from typing import Any

from app.services import builtin, document

#: From this number on the stricter rules hold (names of their own, photos used sparingly).
STRICT_FROM = 457
#: Share of elements two templates of one format may have in common before they count as the same layout.
TWIN = 0.7
#: How often a photo of a template from STRICT_FROM may appear among all templates.
PHOTO_USES = 3


def _number(item: builtin.Builtin) -> int:
    found = re.match(r"b-(\d+)-", item.id)
    return int(found.group(1)) if found else 0


def _bag(item: builtin.Builtin) -> collections.Counter[tuple[Any, ...]]:
    width, height = document.page_px(item.document["format"])
    bag: collections.Counter[tuple[Any, ...]] = collections.Counter()
    for index, page in enumerate(item.document["pages"]):
        for element in page["elements"]:
            bag[(index, element["type"], element.get("shape", ""), round(element["x"] / width * 6),
                 round(element["y"] / height * 6), round(element["width"] / width * 6),
                 round(element["height"] / height * 6))] += 1
    return bag


def _photos(elements: list[dict[str, Any]], width: float, height: float) -> list[tuple[str, str, str]]:
    """(photo, shape, size class) of every photo on a page."""
    found = []
    for element in elements:
        if element.get("image") and isinstance(element.get("origin"), dict):
            share = element["width"] * element["height"] / (width * height)
            size = "page" if share >= 0.8 else "large" if share >= 0.35 else "medium" if share >= 0.1 else "small"
            found.append((element["origin"]["page_url"], element.get("shape", "rect"), size))
        found.extend(_photos(element.get("children") or [], width, height))
    return found


def test_no_two_templates_share_a_name_in_one_format() -> None:
    builtin.reset()
    seen: dict[tuple[str, str], str] = {}
    for item in builtin.all_builtin():
        key = item.document["format"]["key"]
        for name in (builtin.meta(item, "de")["name"], builtin.meta(item, "en")["name"]):
            other = seen.setdefault((name.casefold(), key), item.id)
            assert other == item.id, (name, key, other, item.id)


def test_new_templates_have_names_of_their_own() -> None:
    builtin.reset()
    items = builtin.all_builtin()
    names: dict[str, list[str]] = collections.defaultdict(list)
    for item in items:
        for language in ("de", "en"):
            names[f"{language}:{builtin.meta(item, language)['name'].casefold()}"].append(item.id)
    for item in items:
        if _number(item) < STRICT_FROM:
            continue
        for language in ("de", "en"):
            same = names[f"{language}:{builtin.meta(item, language)['name'].casefold()}"]
            assert same == [item.id], (language, same)


def test_no_two_templates_have_the_same_layout() -> None:
    builtin.reset()
    by_format: dict[str, list[tuple[str, collections.Counter[tuple[Any, ...]]]]] = collections.defaultdict(list)
    for item in builtin.all_builtin():
        by_format[item.document["format"]["key"]].append((item.id, _bag(item)))
    for entries in by_format.values():
        for (first, a), (second, b) in itertools.combinations(entries, 2):
            shared = sum((a & b).values()) / max(1, sum((a | b).values()))
            assert shared < TWIN, (first, second, round(shared, 2))


def test_new_templates_use_photos_sparingly_and_never_twice_in_one_role() -> None:
    builtin.reset()
    uses: collections.Counter[str] = collections.Counter()
    roles: dict[tuple[str, str, str], set[str]] = collections.defaultdict(set)
    per_item: dict[str, set[tuple[str, str, str]]] = {}
    for item in builtin.all_builtin():
        width, height = document.page_px(item.document["format"])
        found = {role for page in item.document["pages"] for role in _photos(page["elements"], width, height)}
        per_item[item.id] = found
        for photo in {role[0] for role in found}:
            uses[photo] += 1
        for role in found:
            roles[role].add(item.id)
    for item in builtin.all_builtin():
        if _number(item) < STRICT_FROM:
            continue
        for role in per_item[item.id]:
            assert uses[role[0]] <= PHOTO_USES, (item.id, role[0], uses[role[0]])
            assert roles[role] == {item.id}, (item.id, role, sorted(roles[role]))
