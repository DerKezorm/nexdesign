"""Turns the SVG files of the freely licensed graphic sets into the compact data of "Elemente › Grafiken".

Every graphic becomes a list of filled paths in its own box (the box around its ink), each with its colour (alpha
folded in) and, where the SVG asks for it, the even-odd rule: the same form a shape with ``shape: 'path'`` and
``paths`` keeps in a design (``render/draw.ts``), so a graphic on a page needs no library and no SVG at all.

Sources (fetch them first, each into a folder of its own, see THIRD-PARTY.md):

* ``--phosphor`` the unpacked npm package ``@phosphor-icons/core`` 2.1.1 (``assets/fill``, ``assets/duotone``,
  ``dist/index.mjs`` for names, tags and categories; the category "brands" is left out: no logos of companies).
* ``--fluent`` a checkout of ``microsoft/fluentui-emoji`` with ``assets/*/metadata.json`` and the Flat SVGs.
* ``--cldr`` the unpacked npm packages ``cldr-annotations-full`` and ``cldr-annotations-derived-full`` (German names
  and words of the emoji).
* ``--peeps`` the assembled Open Peeps SVGs as linked on openpeeps.com (``peep-*.svg``).
* ``--humaaans`` a checkout of the Humaaans files (``Flat Assets``).
* ``--emoji-order`` Unicode's ``emoji-test.txt``: the emoji keep its order (faces first); it is not shipped.

Needs ``svgelements`` (MIT), which is not part of the app: run it from a virtual environment of its own, e.g.
``venv/bin/python -I scripts/graphic-sets.py --phosphor … --out src/designs/graphics/data``.
"""

from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path as FilePath

from svgelements import SVG, Color, Matrix, Path, Shape

NUMBER = re.compile(r"-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?", re.I)


def rounded(d: str, decimals: int) -> str:
    def one(match: re.Match[str]) -> str:
        value = round(float(match.group(0)), decimals)
        text = f"{value:.{decimals}f}".rstrip("0").rstrip(".") if decimals else str(int(value))
        if text in ("-0", ""):
            text = "0"
        if text.startswith("0."):
            text = text[1:]
        elif text.startswith("-0."):
            text = "-" + text[2:]
        return text

    out = NUMBER.sub(one, d)
    out = re.sub(r"\s*([A-Za-z])\s*", r"\1", out)
    out = re.sub(r"\s+-", "-", out)
    out = re.sub(r"\s+", " ", out)
    return out.strip()


def hex_of(color: Color, alpha: float) -> str | None:
    if color is None or color.value is None:
        return None
    a = max(0.0, min(1.0, (color.alpha / 255) * alpha))
    if a <= 0.001:
        return None
    base = f"#{color.red:02x}{color.green:02x}{color.blue:02x}"
    return base if a >= 0.999 else base + f"{round(a * 255):02x}"


class Skip(Exception):
    pass


def graphic(file: FilePath, decimals: int, allow_stroke: bool = False, allow_clip: bool = True) -> dict:
    """One SVG file as ``{view, paths}``; raises Skip for what the drawing cannot show (gradients, filters, images,
    visible strokes)."""
    text = file.read_text(encoding="utf-8")
    if re.search(r"<(linearGradient|radialGradient|filter|image|pattern)\b", text):
        raise Skip("gradient, filter or image")
    if not allow_clip and re.search(r"<(clipPath|mask)\b", text):
        raise Skip("clip or mask")
    svg = SVG.parse(str(file), reify=True)
    parts: list[tuple[Path, str, bool]] = []
    for element in svg.elements():
        if not isinstance(element, Shape):
            continue
        stroke = element.stroke
        width = element.stroke_width or 0
        if stroke is not None and stroke.value is not None and width > 0 and not allow_stroke:
            raise Skip("stroke")
        opacity = float(element.values.get("opacity", 1) or 1)
        fill = hex_of(element.fill, opacity)
        if fill is None:
            continue
        path = Path(element)
        path.reify()
        if not len(path):
            continue
        rule = str(element.values.get("fill-rule", "nonzero")).strip() == "evenodd"
        parts.append((path, fill, rule))
    if not parts:
        raise Skip("empty")
    boxes = [p.bbox() for p, _, _ in parts]
    boxes = [b for b in boxes if b]
    x0 = min(b[0] for b in boxes)
    y0 = min(b[1] for b in boxes)
    x1 = max(b[2] for b in boxes)
    y1 = max(b[3] for b in boxes)
    move = Matrix(f"translate({-x0},{-y0})")
    out = []
    for path, fill, rule in parts:
        moved = path * move
        moved.reify()
        d = rounded(moved.d(), decimals)
        item = [d, fill]
        if rule:
            item.append(1)
        out.append(item)
    w = max(1.0, x1 - x0)
    h = max(1.0, y1 - y0)
    k = 10**decimals
    return {"view": [math.ceil(w * k) / k, math.ceil(h * k) / k], "paths": out}


def write(out: FilePath, name: str, items: list[dict], index: str | None = "") -> None:
    """Two files per set: ``<name>.index.json`` with ids, names and words (loaded for the search when "Elemente"
    opens) and ``<name>.json`` with the paths in the same order (loaded when a tile of the set is shown)."""
    out.mkdir(parents=True, exist_ok=True)
    paths = json.dumps([[item["view"], item["paths"]] for item in items], ensure_ascii=False, separators=(",", ":"))
    (out / f"{name}.json").write_text(paths, encoding="utf-8")
    size = len(paths)
    if index is not None:
        listed = json.dumps([[item["id"], item["de"], item["en"], " ".join(item["words"])] for item in items], ensure_ascii=False, separators=(",", ":"))
        (out / f"{index or name}.index.json").write_text(listed, encoding="utf-8")
        size += len(listed)
    print(f"{name}: {len(items)} graphics, {size / 1024:.0f} KiB")


# ---- German words for the icons ------------------------------------------------------------------------------------


def german_map(icon_data: FilePath) -> dict[str, list[str]]:
    """``GERMAN`` from ``iconData.ts``: German word → English words of the icon sets."""
    text = icon_data.read_text(encoding="utf-8")
    block = text[text.index("export const GERMAN") :]
    block = block[: block.index("\n}\n")]
    found: dict[str, list[str]] = {}
    for key, values in re.findall(r"^\s*'?([^':\s]+)'?:\s*\[([^\]]*)\]", block, re.M):
        found[key] = re.findall(r"'([^']+)'", values)
    return found


def german_words(english: list[str], german: dict[str, list[str]]) -> list[str]:
    have = set(english)
    parts = set()
    for word in english:
        parts.update(word.split("-"))
    return sorted(key for key, targets in german.items() if any(t in have or t in parts for t in targets))


# ---- Phosphor --------------------------------------------------------------------------------------------------------


def phosphor_meta(root: FilePath) -> list[dict]:
    text = (root / "dist" / "index.mjs").read_text(encoding="utf-8")
    items = []
    for block in re.split(r"\n  \{\n", text)[1:]:
        name = re.search(r'name: "([^"]+)"', block)
        if not name:
            continue
        cats = re.search(r"categories: \[([^\]]*)\]", block)
        tags = re.search(r"tags: \[([^\]]*)\]", block, re.S)
        items.append(
            {
                "name": name.group(1),
                "categories": re.findall(r"e\.([A-Z_]+)", cats.group(1)) if cats else [],
                "tags": [t.lower() for t in re.findall(r'"([^"]+)"', tags.group(1))] if tags else [],
            }
        )
    return items


def phosphor(root: FilePath, out: FilePath, german: dict[str, list[str]]) -> None:
    meta = phosphor_meta(root)
    for weight in ("fill", "duotone"):
        items = []
        for one in meta:
            # Brand marks outside the category "brands" too (a payment system's, an app's): no logos at all.
            if "BRAND" in one["categories"] or one["name"].endswith("-logo"):
                continue
            file = root / "assets" / weight / f"{one['name']}-{weight}.svg"
            if not file.exists():
                continue
            g = graphic(file, 1)
            if weight == "duotone":
                # The light part of a duotone icon is the same colour at 20 %: the first path, as Phosphor draws it.
                g["paths"] = [[p[0], "#14141a33" if p[1].endswith("33") else "#14141a", *p[2:]] for p in g["paths"]]
            else:
                g["paths"] = [[p[0], "#14141a", *p[2:]] for p in g["paths"]]
            label = one["name"].replace("-", " ")
            label = label[:1].upper() + label[1:]
            english = sorted(set([one["name"], *one["name"].split("-"), *one["tags"]]))
            items.append({"id": one["name"], "en": label, "de": label, "words": english + german_words(english, german), **g})
        # Both styles share their names and words: one index for both.
        write(out, f"phosphor-{weight}", items, index="phosphor" if weight == "fill" else None)


# ---- Fluent Emoji ----------------------------------------------------------------------------------------------------

GROUPS = {
    "Smileys & Emotion": "smileys",
    "People & Body": "people",
    "Animals & Nature": "nature",
    "Food & Drink": "food",
    "Travel & Places": "travel",
    "Activities": "activities",
    "Objects": "objects",
    "Symbols": "symbols",
    "Flags": "flags",
}


def cldr_german(root: FilePath) -> dict[str, dict]:
    found: dict[str, dict] = {}
    for rel in ("a/package/annotations/de/annotations.json", "b/package/annotationsDerived/de/annotations.json"):
        file = root / rel
        if not file.exists():
            continue
        data = json.loads(file.read_text(encoding="utf-8"))
        top = data.get("annotations") or data.get("annotationsDerived")
        for glyph, one in top["annotations"].items():
            found.setdefault(glyph.replace("️", ""), one)
    return found


def emoji_order(test_file: FilePath | None) -> dict[str, int]:
    """Unicode's order of the emoji (``emoji-test.txt``): faces first, as every keyboard shows them."""
    if not test_file:
        return {}
    order: dict[str, int] = {}
    for line in test_file.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#") or ";" not in line:
            continue
        points = line.split(";")[0].split()
        glyph = "".join(chr(int(p, 16)) for p in points).replace("\ufe0f", "")
        order.setdefault(glyph, len(order))
    return order


def fluent(root: FilePath, cldr: FilePath, out: FilePath, test_file: FilePath | None = None) -> None:
    german = cldr_german(cldr)
    unicode_order = emoji_order(test_file)
    groups: dict[str, list[dict]] = {key: [] for key in GROUPS.values()}
    skipped: list[str] = []
    for folder in sorted((root / "assets").iterdir()):
        meta_file = folder / "metadata.json"
        if not meta_file.exists():
            continue
        meta = json.loads(meta_file.read_text(encoding="utf-8"))
        files = sorted(folder.glob("Flat/*.svg")) or sorted(folder.glob("Default/Flat/*.svg"))
        if not files:
            continue
        group = GROUPS.get(meta.get("group", ""), "symbols")
        try:
            g = graphic(files[0], 2, allow_clip=False)
        except Skip as why:
            skipped.append(f"{folder.name} ({why})")
            continue
        en = meta.get("cldr") or folder.name
        de_one = german.get(meta.get("glyph", "").replace("️", ""), {})
        de = (de_one.get("tts") or [en])[0]
        words = sorted({w.lower() for w in [en, *meta.get("keywords", []), *de_one.get("default", []), de]})
        slug = re.sub(r"[^a-z0-9]+", "-", en.lower()).strip("-")
        glyph = meta.get("glyph", "").replace("\ufe0f", "")
        order = [unicode_order.get(glyph, 1 << 20), *[int(part, 16) for part in str(meta.get("unicode", "ffffff")).split()[:2]]]
        groups[group].append({"order": order, "id": slug, "en": en[:1].upper() + en[1:], "de": de[:1].upper() + de[1:], "words": words, **g})
    for key, items in groups.items():
        items.sort(key=lambda item: item.pop("order"))
        write(out, f"emoji-{key}", items)
    print(f"emoji skipped: {len(skipped)}: {', '.join(skipped)}")


# ---- People ------------------------------------------------------------------------------------------------------------


def people(peeps: FilePath | None, humaaans: FilePath | None, out: FilePath) -> None:
    if peeps:
        items = []
        files = sorted(peeps.glob("peep-*.svg"), key=lambda f: [int(n) if n.isdigit() else n for n in re.split(r"(\d+)", f.stem)])
        for file in files:
            try:
                g = graphic(file, 1)
            except Skip as why:
                print(f"open peeps skipped {file.name}: {why}")
                continue
            number = re.search(r"(\d+)$", file.stem).group(1)
            if "sitting" in file.stem:
                en, de, extra = f"Sitting person {number}", f"Person sitzend {number}", ["sitzen", "sitting", "sitzend"]
            elif "standing" in file.stem:
                en, de, extra = f"Standing person {number}", f"Person stehend {number}", ["stehen", "standing", "stehend"]
            else:
                en, de, extra = f"Person {number}", f"Person {number}", ["porträt", "portrait", "kopf", "head"]
            words = ["mensch", "menschen", "person", "people", "figur", "figure", "skizze", "sketch", "handgezeichnet", "hand drawn", "illustration", *extra]
            items.append({"id": file.stem, "en": en, "de": de, "words": words, **g})
        write(out, "open-peeps", items)
    if humaaans:
        items = []
        base = humaaans / "Flat Assets"
        chosen = sorted((base / "Humaaans").glob("*.svg"), key=lambda f: [int(n) if n.isdigit() else n for n in re.split(r"(\d+)", f.stem)])
        chosen += sorted((base / "Single Pieces" / "Scene").glob("*.svg")) + sorted((base / "Single Pieces" / "Objects" / "Seat").glob("*.svg"))
        names = {
            "Home": ("Zimmerpflanze und Lampe", "Plant and lamp", ["zuhause", "home", "wohnzimmer", "pflanze", "lampe"]),
            "Plants": ("Pflanzen", "Plants", ["pflanze", "plant", "blätter", "leaves", "natur", "nature"]),
            "Whiteboard": ("Whiteboard", "Whiteboard", ["tafel", "board", "büro", "office", "präsentation"]),
            "Wireframe": ("Skizze am Brett", "Wireframe", ["entwurf", "wireframe", "büro", "office", "tafel"]),
            "Ball": ("Sitzball", "Seat ball", ["ball", "sitz", "seat"]),
            "Cube": ("Sitzwürfel", "Seat cube", ["würfel", "cube", "sitz", "seat", "hocker"]),
            "Cube 2": ("Sitzwürfel 2", "Seat cube 2", ["würfel", "cube", "sitz", "seat", "hocker"]),
        }
        for file in chosen:
            try:
                g = graphic(file, 1)
            except Skip as why:
                print(f"humaaans skipped {file.name}: {why}")
                continue
            if file.stem in names:
                de, en, words = names[file.stem]
                words = [*words, "flach", "flat", "illustration"]
            else:
                number = re.search(r"(\d+)$", file.stem).group(1)
                sitting = file.stem.startswith("sitting")
                en = f"{'Sitting' if sitting else 'Standing'} person {number}"
                de = f"Person {'sitzend' if sitting else 'stehend'} {number}"
                words = ["mensch", "menschen", "person", "people", "figur", "figure", "flach", "flat", "bunt", "colorful", "colourful", "illustration"]
                words += ["sitzen", "sitting", "sitzend"] if sitting else ["stehen", "standing", "stehend"]
            items.append({"id": re.sub(r"[^a-z0-9]+", "-", file.stem.lower()), "en": en, "de": de, "words": words, **g})
        write(out, "humaaans", items)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--phosphor", type=FilePath)
    parser.add_argument("--fluent", type=FilePath)
    parser.add_argument("--cldr", type=FilePath)
    parser.add_argument("--peeps", type=FilePath)
    parser.add_argument("--humaaans", type=FilePath)
    parser.add_argument("--emoji-order", type=FilePath, help="Unicode's emoji-test.txt, for the order of the emoji")
    parser.add_argument("--icon-data", type=FilePath, default=FilePath(__file__).parent.parent / "src/designs/workbench/iconData.ts")
    parser.add_argument("--out", type=FilePath, required=True)
    args = parser.parse_args()
    if args.phosphor:
        phosphor(args.phosphor, args.out, german_map(args.icon_data))
    if args.fluent:
        fluent(args.fluent, args.cldr, args.out, args.emoji_order)
    if args.peeps or args.humaaans:
        people(args.peeps, args.humaaans, args.out)


if __name__ == "__main__":
    main()
