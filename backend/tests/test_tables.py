"""Tables: the server's half."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.models import Account

TABLE = {
    "id": "t1", "type": "table", "name": "Tabelle", "x": 100, "y": 100, "width": 300, "height": 80, "rotation": 0,
    "opacity": 1, "cols": [200, 100], "rows": [40, 40], "padding": 8, "lineHeight": 1.25, "lineColor": "#e7d3bd",
    "h": [[1, 1], [1, 1], [2, 2]], "v": [[0, 0, 0], [0, 0, 0]],
    "cells": [
        [{"paragraphs": [{"runs": [{"text": "Kürbissuppe 🎃", "bold": True, "size": 20}]}],
          "style": {"font": "Inter", "size": 14, "color": "#fff4e6", "bold": True}, "fill": "#7c2d12"},
         {"paragraphs": [{"runs": [{"text": "  7,50 € "}]}], "style": {"font": "Inter", "size": 14}, "align": "right"}],
        [{"paragraphs": [{"runs": [{"text": "<script>alert(1)</script>"}]}], "style": {"size": 14}},
         {"paragraphs": [{"runs": []}], "style": {"size": 14}}],
    ],
}


def test_a_table_is_kept_as_it_is(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Herbstkarte", "format_key": "a4"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [TABLE]
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    kept = client.get(f"/api/designs/{made['id']}").json()["document"]["pages"][0]["elements"][0]
    assert kept == TABLE


def test_another_format_scales_the_table_with_its_texts(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Karte", "format_key": "instagram-post"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [TABLE]
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    copy = client.post(f"/api/designs/{made['id']}/reformat",
                       json={"name": "Karte (Story)", "format_key": "instagram-story"}).json()
    table = client.get(f"/api/designs/{copy['id']}").json()["document"]["pages"][0]["elements"][0]
    factor = table["width"] / 300
    assert factor == pytest.approx(1.0)  # 1080 wide both: the same size
    small = client.post(f"/api/designs/{made['id']}/reformat", json={"name": "Klein", "format_key": "facebook-post"}).json()
    table = client.get(f"/api/designs/{small['id']}").json()["document"]["pages"][0]["elements"][0]
    factor = table["width"] / 300
    assert factor != pytest.approx(1.0)
    assert table["cols"] == pytest.approx([200 * factor, 100 * factor])
    assert table["rows"] == pytest.approx([40 * factor, 40 * factor])
    assert table["padding"] == pytest.approx(8 * factor)
    assert table["h"][2] == pytest.approx([2 * factor, 2 * factor])
    assert table["cells"][0][0]["style"]["size"] == pytest.approx(14 * factor)
    assert table["cells"][0][0]["paragraphs"][0]["runs"][0]["size"] == pytest.approx(20 * factor)
    assert table["cells"][0][1]["paragraphs"][0]["runs"][0]["text"] == "  7,50 € "
