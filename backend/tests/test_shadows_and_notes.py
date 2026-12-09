"""Shadows and page notes on the server: a new format scales the shadow of an element with it, and pages keep their notes."""

from __future__ import annotations

from app.services import document


def test_a_new_format_scales_the_shadow_of_an_element() -> None:
    element = {"type": "shape", "width": 100, "height": 50,
               "shadow": {"kind": "drop", "color": "#000000", "blur": 10, "distance": 6, "angle": 45, "opacity": 0.5}}
    document._scale_element(element, 2)
    assert element["shadow"] == {"kind": "drop", "color": "#000000", "blur": 20, "distance": 12, "angle": 45, "opacity": 0.5}


def test_pages_keep_their_notes() -> None:
    doc = document.new_document({"key": "", "width": 800, "height": 600, "unit": "px"})
    doc["pages"][0]["notes"] = "Begrüßung"
    assert document.check(doc)["pages"][0]["notes"] == "Begrüßung"
