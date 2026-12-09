"""Formats and pages, and saving the workbench: the server's half."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.models import Account
from app.services import document, formats

ROOT = Path(__file__).resolve().parents[2]


def test_44_formats_in_four_groups_the_same_on_both_sides() -> None:
    backend = json.loads(formats.FILE.read_text(encoding="utf-8"))
    frontend = json.loads((ROOT / "frontend" / "src" / "designs" / "formats.json").read_text(encoding="utf-8"))
    assert backend == frontend
    assert backend["groups"] == ["social", "print", "cards", "screen"]
    assert len(backend["formats"]) == 44
    assert len({fmt["key"] for fmt in backend["formats"]}) == 44
    assert {fmt["group"] for fmt in backend["formats"]} == set(backend["groups"])


@pytest.mark.parametrize(
    ("width", "height", "unit", "ok"),
    [(40, 40, "px", True), (39, 40, "px", False), (100.5, 40, "px", False), (8000, 8000, "px", True),
     (10, 2000, "mm", True), (9.9, 100, "mm", False), (0.4, 80, "in", True), (80.1, 10, "in", False)],
)
def test_own_size_in_the_bounds_of_its_unit(width: float, height: float, unit: str, ok: bool) -> None:
    assert document.size_ok(width, height, unit) is ok


def test_own_size_and_its_error(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Eigene Größe", "width": 120, "height": 50, "unit": "mm"})
    assert made.status_code == 201 and (made.json()["width"], made.json()["unit"]) == (120, "mm")
    assert made.json()["format_group"] == ""
    wrong = client.post("/api/designs", json={"name": "x", "width": 5, "height": 50, "unit": "mm"})
    assert wrong.status_code == 422
    assert wrong.json()["detail"] | {} == {"code": "invalid_size", "message": "The size is not valid.", "unit": "mm",
                                           "low": 10, "high": 2000}
    assert client.post("/api/designs", json={"name": "x", "format_key": "tiktok"}).json()["detail"]["code"] == \
        "invalid_format"


def test_another_format_is_an_adapted_copy_and_the_original_stays(client: TestClient,
                                                                            operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Flyer", "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    width, height = document.page_px(doc["format"])
    doc["pages"][0]["elements"] = [
        {"id": "e1", "type": "shape", "x": width / 2 - 50, "y": height / 2 - 50, "width": 100, "height": 100,
         "rotation": 0, "opacity": 1, "strokeWidth": 4},
        {"id": "e2", "type": "shape", "shape": "rect", "x": 0, "y": 0, "width": width, "height": 40, "rotation": 0},
        {"id": "e3", "type": "shape", "x": 100, "y": 300, "width": 200, "height": 50, "rotation": 30},
    ]
    doc["pages"].append({"id": "p2", "name": "Rückseite", "background": "#000000", "elements": []})
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    copy = client.post(f"/api/designs/{made['id']}/reformat",
                       json={"name": "Flyer (Instagram-Story)", "format_key": "instagram-story"}).json()
    assert copy["pages"] == 2 and (copy["width"], copy["height"], copy["unit"]) == (1080, 1920, "px")
    copied = client.get(f"/api/designs/{copy['id']}").json()["document"]
    centre, band, turned = copied["pages"][0]["elements"]
    assert centre["width"] == pytest.approx(centre["height"])
    assert centre["x"] + centre["width"] / 2 == pytest.approx(540)
    assert centre["y"] + centre["height"] / 2 == pytest.approx(960)
    # The band at the top reaches over the whole new width and stays at the top.
    assert (band["x"], band["y"], band["width"]) == pytest.approx((0, 0, 1080))
    for element in copied["pages"][0]["elements"]:
        left, top, span_w, span_h = document._outer(element)
        assert left >= -1e-6 and left + span_w <= 1080 + 1e-6
        assert top >= -1e-6 and top + span_h <= 1920 + 1e-6
    assert turned["rotation"] == 30
    assert copied["pages"][1]["background"] == "#000000"
    original = client.get(f"/api/designs/{made['id']}").json()
    assert original["width"] == 148 and original["document"]["pages"][0]["elements"][0]["strokeWidth"] == 4


def _photo_page(fmt: dict, elements: list[dict]) -> dict:
    return {"schema": 1, "format": fmt, "pages": [{"id": "p1", "name": "", "background": "#ffffff",
                                                   "elements": elements}]}


def _picture_shape(element: dict, image_w: float, image_h: float) -> float:
    crop = element["crop"]
    return crop["w"] * image_w / (crop["h"] * image_h)


def test_adapt_a_photo_over_the_page_fills_the_new_page_with_a_new_crop() -> None:
    """"Format ändern": a photo over the whole page fills the new one, cut anew around the same middle and never
    distorted; the credit line stays on it at its corner."""
    post = {"key": "instagram-post", "width": 1080, "height": 1080, "unit": "px"}
    story = {"key": "instagram-story", "width": 1080, "height": 1920, "unit": "px"}
    # A picture of 1500 × 1000, cut to the square: its middle 1000 × 1000.
    photo = {"id": "e1", "type": "frame", "shape": "rect", "x": 0, "y": 0, "width": 1080, "height": 1080,
             "rotation": 0, "image": "i1", "crop": {"x": 1 / 6, "y": 0, "w": 2 / 3, "h": 1}}
    title = {"id": "e2", "type": "text", "x": 140, "y": 440, "width": 800, "height": 200, "rotation": 0}
    credit = {"id": "e3", "type": "text", "x": 32, "y": 1031, "width": 648, "height": 27, "rotation": 0,
              "creditLine": True}
    new = document.adapt(_photo_page(post, [photo, title, credit]), story)
    photo2, title2, credit2 = new["pages"][0]["elements"]
    assert (photo2["x"], photo2["y"], photo2["width"], photo2["height"]) == (0, 0, 1080, 1920)
    assert _picture_shape(photo2, 1500, 1000) == pytest.approx(1080 / 1920, abs=1e-3)
    assert photo2["crop"]["x"] + photo2["crop"]["w"] / 2 == pytest.approx(0.5, abs=1e-3)
    # The title keeps its size and moves with the rest into the middle; the credit line keeps to the bottom left.
    assert (title2["width"], title2["height"]) == (800, 200)
    assert title2["y"] + title2["height"] / 2 == pytest.approx(960)
    assert (credit2["x"], credit2["y"] + credit2["height"]) == pytest.approx((32, 1920 - 22))
    # Back to the square: the same crop as before, as far as the rounding goes.
    back = document.adapt(new, post)["pages"][0]["elements"][0]
    assert _picture_shape(back, 1500, 1000) == pytest.approx(1, abs=1e-3)


def test_adapt_a_photo_on_one_side_and_what_lies_on_it() -> None:
    """A photo reaching over the left half and from top to bottom stays at the left and reaches from top to bottom;
    an inset frame line on it stretches with it, a text on a turned label stays on its label."""
    post = {"key": "instagram-post", "width": 1080, "height": 1080, "unit": "px"}
    story = {"key": "instagram-story", "width": 1080, "height": 1920, "unit": "px"}
    photo = {"id": "e1", "type": "frame", "shape": "rect", "x": 0, "y": 0, "width": 605, "height": 1080,
             "rotation": 0, "image": "i1", "crop": {"x": 0.2, "y": 0, "w": 0.373, "h": 1}}
    line = {"id": "e2", "type": "shape", "shape": "rect", "x": 38, "y": 38, "width": 529, "height": 1004,
            "rotation": 0, "fill": "transparent"}
    label = {"id": "e3", "type": "shape", "shape": "rect", "x": 700, "y": 120, "width": 300, "height": 80,
             "rotation": -6}
    on_label = {"id": "e4", "type": "text", "x": 720, "y": 135, "width": 260, "height": 50, "rotation": -6}
    new = document.adapt(_photo_page(post, [photo, line, label, on_label]), story)["pages"][0]["elements"]
    assert (new[0]["x"], new[0]["y"], new[0]["width"], new[0]["height"]) == (0, 0, 605, 1920)
    assert (new[1]["x"], new[1]["y"], new[1]["width"], new[1]["height"]) == pytest.approx((38, 38, 529, 1844))
    left, top, w, h = document._outer(new[2])
    text_left, text_top, text_w, text_h = document._outer(new[3])
    assert left <= text_left and text_left + text_w <= left + w and top <= text_top and text_top + text_h <= top + h


def test_adapt_in_the_design_itself_and_back(client: TestClient, operator: Account) -> None:
    """"Format ändern › Im Design ändern": the server adapts what the workbench sends without storing
    it; saving it changes the design's format, saving the older document ("Rückgängig") changes it back."""
    made = client.post("/api/designs", json={"name": "Post", "format_key": "instagram-post"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [{"id": "e1", "type": "shape", "x": 0, "y": 0, "width": 1080, "height": 1080,
                                    "rotation": 0}]
    got = client.post(f"/api/designs/{made['id']}/adapt", json={"document": doc, "format_key": "a4"})
    assert got.status_code == 200, got.text
    adapted = got.json()["document"]
    assert adapted["format"] == {"key": "a4", "width": 210, "height": 297, "unit": "mm"}
    assert client.get(f"/api/designs/{made['id']}").json()["format_key"] == "instagram-post"
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": adapted}).status_code == 200
    now = client.get(f"/api/designs/{made['id']}").json()
    assert (now["format_key"], now["width"], now["height"], now["unit"], now["format_group"]) == \
        ("a4", 210, 297, "mm", "print")
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    back = client.get(f"/api/designs/{made['id']}").json()
    assert (back["format_key"], back["width"], back["unit"]) == ("instagram-post", 1080, "px")
    own = {**doc, "format": {"key": "", "width": 500, "height": 300, "unit": "px"}}
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": own}).status_code == 200
    assert client.get(f"/api/designs/{made['id']}").json()["format_group"] == ""
    wrong = {**doc, "format": {"key": "", "width": 5, "height": 300, "unit": "px"}}
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": wrong}).status_code == 422
    assert client.post(f"/api/designs/{made['id']}/adapt", json={"document": doc, "format_key": "tiktok"}) \
        .json()["detail"]["code"] == "invalid_format"


def test_at_most_100_pages(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "A4", "format_key": "a4"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    many = {**doc, "pages": [{"id": f"p{i}", "name": "", "background": "#fff", "elements": []} for i in range(101)]}
    answer = client.put(f"/api/designs/{made['id']}/document", json={"document": many})
    assert answer.json()["detail"] == {"code": "too_many_pages", "message": "A design has at most 100 pages.",
                                       "limit": 100}
    hundred = {**many, "pages": many["pages"][:100]}
    saved = client.put(f"/api/designs/{made['id']}/document", json={"document": hundred}).json()
    assert saved["pages"] == 100 and saved["revision"] == 2


def test_the_server_keeps_fields_it_does_not_know(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "A4", "format_key": "a4"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [{"id": "g", "type": "group", "x": 1, "y": 2, "width": 3, "height": 4,
                                    "future": {"a": 1}, "children": [{"id": "c", "type": "shape", "x": 0, "y": 0,
                                                                      "width": 3, "height": 4}]}]
    client.put(f"/api/designs/{made['id']}/document", json={"document": doc})
    again = client.get(f"/api/designs/{made['id']}").json()["document"]
    assert again["pages"][0]["elements"][0]["future"] == {"a": 1}
    broken = {**doc, "pages": [{**doc["pages"][0], "elements": [{"id": "c", "type": "x"}, {"id": "c", "type": "x"}]}]}
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": broken}).status_code == 422


def test_saving_into_a_design_in_the_trash_still_works(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "A4", "format_key": "a4"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    client.post(f"/api/designs/{made['id']}/trash")
    assert client.get(f"/api/designs/{made['id']}").status_code == 404
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200


def test_canva5_guides_go_with_the_content_in_another_format() -> None:
    doc = document.new_document({"key": "", "width": 1000, "height": 500, "unit": "px"})
    doc["pages"][0]["guides"] = {"x": [500, 250], "y": [100, "nonsense"]}
    copy = document.adapt(doc, {"key": "", "width": 2000, "height": 2000, "unit": "px"})
    # Twice as large and centred: the page's content starts 500 px further down.
    assert copy["pages"][0]["guides"] == {"x": [1000.0, 500.0], "y": [700.0]}
