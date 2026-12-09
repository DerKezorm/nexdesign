"""Pasting from Canva, the server's half. The workbench reads the clipboard; the server keeps the mark
"aus Canva übernommen" and the list of Canva fonts names only fonts of the catalogue."""

from __future__ import annotations

import json
import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.models import Account

FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src" / "designs" / "workbench"


def _design(client: TestClient) -> tuple[str, dict]:
    made = client.post("/api/designs", json={"name": "Aus Canva", "format_key": "instagram-post"}).json()
    return made["id"], client.get(f"/api/designs/{made['id']}").json()["document"]


def test_pasting_from_canva_marks_the_design_for_good(client: TestClient, operator: Account) -> None:
    design_id, doc = _design(client)
    plain = client.put(f"/api/designs/{design_id}/document", json={"document": doc})
    assert plain.status_code == 200 and not plain.json()["source"]
    marked = client.put(f"/api/designs/{design_id}/document", json={"document": doc, "source": "canva"})
    assert marked.status_code == 200 and marked.json()["source"] == "canva"
    # The mark stays when everything from Canva is gone again.
    doc["pages"][0]["elements"] = []
    again = client.put(f"/api/designs/{design_id}/document", json={"document": doc})
    assert again.json()["source"] == "canva"
    assert client.get(f"/api/designs/{design_id}").json()["source"] == "canva"
    # Only "canva" is a source a save can set.
    assert client.put(f"/api/designs/{design_id}/document", json={"document": doc, "source": "other"}).status_code == 422


def test_a_copy_keeps_the_mark(client: TestClient, operator: Account) -> None:
    design_id, doc = _design(client)
    client.put(f"/api/designs/{design_id}/document", json={"document": doc, "source": "canva"})
    copy = client.post(f"/api/designs/{design_id}/copy", json={"name": "Kopie"}).json()
    assert client.get(f"/api/designs/{copy['id']}").json()["source"] == "canva"


def test_every_replacement_font_is_in_the_catalogue() -> None:
    catalog = {entry[0] for entry in json.loads(
        (Path(__file__).resolve().parents[1] / "app" / "services" / "fonts.json").read_text(encoding="utf-8"))}
    table = (FRONTEND / "canvaFonts.ts").read_text(encoding="utf-8")
    entries = re.findall(r"name: '([^']+)'(?:, to: '([^']+)')?", table)
    assert len(entries) > 50
    for name, to in entries:
        assert (to or name) in catalog, (name, to)
