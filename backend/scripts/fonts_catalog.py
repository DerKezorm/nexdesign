"""Writes ``app/services/fonts.json``, the list of Google Fonts nexdesign offers.

Run by hand when the list should follow Google's again: ``python scripts/fonts_catalog.py``. The list ships with the
app, so the choice of fonts works without internet; a font Google drops stays usable in every design
that has it, because the server keeps what it once fetched.

Each entry is ``[family, kind, normal weights, italic weights]``; kind is ``serif``, ``sans``, ``hand``, ``display``
or ``mono`` (the filters of the font panel; monospace fonts have
no filter).
"""

from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

SOURCE = "https://fonts.google.com/metadata/fonts"
TARGET = Path(__file__).resolve().parent.parent / "app" / "services" / "fonts.json"
KINDS = {"Serif": "serif", "Sans Serif": "sans", "Handwriting": "hand", "Display": "display", "Monospace": "mono"}


def main() -> int:
    with urllib.request.urlopen(SOURCE, timeout=60) as response:
        raw = response.read().decode("utf-8")
    data = json.loads(raw[raw.index("{"):])
    fonts = []
    for family in data["familyMetadataList"]:
        normal = sorted(int(key) for key in family["fonts"] if not key.endswith("i"))
        italic = sorted(int(key[:-1]) for key in family["fonts"] if key.endswith("i"))
        if not normal and not italic:
            continue
        fonts.append([family["family"], KINDS.get(family["category"], "display"), normal, italic])
    fonts.sort(key=lambda entry: entry[0].casefold())
    TARGET.write_text(json.dumps(fonts, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(fonts)} fonts written to {TARGET}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
