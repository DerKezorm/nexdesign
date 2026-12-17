"""Designs as files, the gallery and the built-in templates: the server's half."""

from __future__ import annotations

import io
import json
import zipfile
from collections.abc import Iterator
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.models import Account, utcnow
from app.models_designs import Design, DesignTemplate
from app.models_media import DesignImage
from app.services import builtin, images, mockups, nexfile
from tests.conftest import PASSWORD, make_account, new_client, save


def _png(width: int = 40, height: int = 30) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 40, 40)).save(out, "PNG")
    return out.getvalue()


def _design_with_image(client: TestClient, name: str = "Sommerfest") -> tuple[str, str]:
    image = client.post("/api/images", content=_png(), headers={"X-File-Name": "foto.png"}).json()
    made = client.post("/api/designs", json={"name": name, "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [
        {"id": "e1", "type": "image", "name": "Foto", "x": 0, "y": 0, "width": 200, "height": 150, "rotation": 0,
         "opacity": 1, "image": image["id"]},
        {"id": "e2", "type": "text", "name": "Titel", "x": 10, "y": 200, "width": 300, "height": 60, "rotation": 0,
         "opacity": 1, "font": "Fraunces", "paragraphs": [{"runs": [{"text": "Sommerfest 🎉"}]}]},
    ]
    assert save(client, made['id'], doc).status_code == 200
    return made["id"], image["id"]


def _open(client: TestClient, data: bytes, **params: str):
    return client.post("/api/files/open", content=data, params=params)


# ---- Designs as files ------------------------------------------------------------------------------------------------


def test_a_design_goes_out_as_a_file_and_comes_back_with_its_image(client: TestClient,
                                                                             operator: Account) -> None:
    design_id, image_id = _design_with_image(client, 'Fest: "Sommer" / 2026')
    answer = client.get(f"/api/designs/{design_id}/file")
    assert answer.status_code == 200
    # A name a file cannot carry is made safe.
    assert "Fest_ _Sommer_ _ 2026.nexdesign" in answer.headers["content-disposition"]
    archive = zipfile.ZipFile(io.BytesIO(answer.content))
    assert archive.namelist()[0] == "info.json"
    assert archive.getinfo("info.json").compress_type == zipfile.ZIP_STORED
    info = json.loads(archive.read("info.json"))
    assert info["format"] == "nexdesign" and info["kind"] == "design" and info["pages"] == 1
    assert info["fonts"] == ["Fraunces"] and len(info["images"]) == 1
    opened = _open(client, answer.content, request_id="r-open-1")
    assert opened.status_code == 201, opened.text
    design = opened.json()["design"]
    assert design["name"] == 'Fest: "Sommer" / 2026' and design["id"] != design_id
    doc = client.get(f"/api/designs/{design['id']}").json()["document"]
    new_image = doc["pages"][0]["elements"][0]["image"]
    assert new_image != image_id
    assert client.get(f"/api/images/{new_image}/display").status_code == 200
    # The image of the file is the account's, hidden from "Meine Bilder".
    assert [item["id"] for item in client.get("/api/images").json()["items"]] == [image_id]
    # The same request makes one design only.
    again = _open(client, answer.content, request_id="r-open-1")
    assert again.json()["design"]["id"] == design["id"]


def test_a_broken_or_newer_file_makes_nothing(client: TestClient, operator: Account) -> None:
    assert _open(client, b"not a zip at all").json()["detail"]["code"] == "file_broken"
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("info.json", json.dumps({"format": "nexdesign", "version": 9, "app": "3.0.0",
                                                  "kind": "design"}))
    newer = _open(client, out.getvalue()).json()["detail"]
    assert newer["code"] == "file_too_new" and newer["version"] == "3.0.0"
    with SessionLocal() as db:
        assert db.query(Design).count() == 0


def test_an_image_that_is_no_image_breaks_the_file(client: TestClient, operator: Account) -> None:
    design_id, _image = _design_with_image(client)
    data = client.get(f"/api/designs/{design_id}/file").content
    source = zipfile.ZipFile(io.BytesIO(data))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        for item in source.infolist():
            archive.writestr(item, b"<html>evil</html>" if item.filename.startswith("images/") else source.read(item))
    assert _open(client, out.getvalue()).json()["detail"]["code"] == "file_broken"
    with SessionLocal() as db:
        assert db.query(Design).count() == 1, "all or nothing"


def test_a_template_file_goes_into_the_gallery(client: TestClient, operator: Account) -> None:
    design_id, _image = _design_with_image(client)
    offered = client.post("/api/templates", json={"design_id": design_id, "name": "Sommerfest", "occasion": "club",
                                                  "tags": ["Fest"], "request_id": "o1"}).json()
    data = client.get(f"/api/templates/{offered['id']}/file").content
    assert json.loads(zipfile.ZipFile(io.BytesIO(data)).read("info.json"))["kind"] == "template"
    member = make_account("anna")
    with new_client(member) as other:
        opened = _open(other, data, mode="template").json()
        assert opened["kind"] == "template"
        assert opened["template"]["owner_name"] == "Anna" and opened["template"]["may_withdraw"]
        # A template file can also become an own design.
        assert _open(other, data, mode="design").json()["kind"] == "design"


# ---- Templates offered by the accounts -------------------------------------------------------------------------------


@pytest.fixture
def no_builtin(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Iterator[None]:
    monkeypatch.setattr(builtin, "FOLDER", tmp_path)
    builtin.reset()
    yield
    builtin.reset()


def _offer(client: TestClient, design_id: str, name: str, occasion: str = "club", tags: list[str] | None = None,
           request_id: str | None = None) -> dict:
    answer = client.post("/api/templates", json={"design_id": design_id, "name": name, "occasion": occasion,
                                                 "tags": tags or [], "request_id": request_id})
    assert answer.status_code == 201, answer.text
    return answer.json()


def test_offer_find_and_use(client: TestClient, operator: Account, no_builtin: None) -> None:
    design_id, image_id = _design_with_image(client)
    first = _offer(client, design_id, "  Sommerfest <script>  ", tags=[" Verein ", "🎉", "verein"])
    assert first["name"] == "Sommerfest <script>" and first["tags"] == ["Verein", "🎉"]  # cleaned
    second = _offer(client, design_id, "Sommerfest <script>", occasion="birthday")  # the same name again
    poster = client.post("/api/designs", json={"name": "Plakat", "format_key": "poster-a3"}).json()
    third = _offer(client, poster["id"], "Flohmarkt", occasion="sale", tags=["Markt"])
    listing = client.get("/api/templates").json()
    assert [item["id"] for item in listing["items"]] == [third["id"], second["id"], first["id"]]  # newest first
    assert client.get("/api/templates", params={"q": "markt"}).json()["items"][0]["id"] == third["id"]  # found by words
    assert [i["id"] for i in client.get("/api/templates", params={"q": "verein"}).json()["items"]] == [first["id"]]
    found = client.get("/api/templates", params={"group": "print", "occasion": "birthday"}).json()
    assert [item["id"] for item in found["items"]] == [second["id"]]
    # Changing the design later leaves the template as it was.
    client.patch(f"/api/designs/{design_id}", json={"name": "Anders"})
    client.post(f"/api/designs/{design_id}/trash")
    assert client.get(f"/api/templates/{first['id']}").json()["name"] == "Sommerfest <script>"
    # A copy with the name of the template and its own copy of the image.
    member = make_account("bert")
    with new_client(member) as other:
        made = other.post(f"/api/templates/{first['id']}/use", json={"request_id": "u1"})
        assert made.status_code == 201
        assert made.json()["name"] == "Sommerfest <script>"
        doc = other.get(f"/api/designs/{made.json()['id']}").json()["document"]
        copied = doc["pages"][0]["elements"][0]["image"]
        assert copied != image_id
        with SessionLocal() as db:
            assert db.get(DesignImage, copied).owner_id == member.id
        # Others cannot withdraw.
        assert other.post(f"/api/templates/{first['id']}/withdraw").status_code == 403
    # The owner withdraws it and brings it back.
    assert client.post(f"/api/templates/{first['id']}/withdraw").status_code == 204
    assert client.post(f"/api/templates/{first['id']}/use", json={}).json()["detail"]["code"] == "template_gone"
    assert client.get(f"/api/templates/{first['id']}/file").status_code == 410
    assert client.post(f"/api/templates/{first['id']}/restore").status_code == 200
    assert client.get("/api/templates").json()["total"] == 3


def test_one_template_for_one_click(client: TestClient, operator: Account, no_builtin: None) -> None:
    made = client.post("/api/designs", json={"name": "Karte", "format_key": "postcard-a6"}).json()
    one = _offer(client, made["id"], "Karte", request_id="same")
    two = _offer(client, made["id"], "Karte", request_id="same")
    assert one["id"] == two["id"]
    refused = client.post("/api/templates", json={"design_id": made["id"], "name": "Karte", "occasion": "party"})
    assert refused.json()["detail"]["code"] == "occasion_invalid"


def test_a_deleted_account_hands_its_templates_to_the_operator(client: TestClient, operator: Account,
                                                                            no_builtin: None) -> None:
    member = make_account("carla")
    with new_client(member) as other:
        design_id, image_id = _design_with_image(other)
        template = _offer(other, design_id, "Grillfest")
    assert client.request("DELETE", f"/api/accounts/{member.id}",
                          json={"current_password": PASSWORD}).status_code == 204
    shown = client.get(f"/api/templates/{template['id']}").json()
    assert shown["owner_name"] == "Tester" and shown["may_withdraw"]
    assert client.post(f"/api/accounts/{member.id}/restore", json={"current_password": PASSWORD}).status_code == 200
    assert client.get(f"/api/templates/{template['id']}").json()["owner_name"] == "Carla"
    # Gone for good: the template and its image stay with the operator.
    client.request("DELETE", f"/api/accounts/{member.id}", json={"current_password": PASSWORD})
    with SessionLocal() as db:
        row = db.get(Account, member.id)
        row.deleted_at = utcnow() - timedelta(days=31)
        db.commit()
        from app.services import accounts

        assert accounts.purge_deleted(db) == 1
        assert db.get(DesignTemplate, template["id"]).owner_id == operator.id
        assert db.get(DesignImage, image_id).owner_id == operator.id
    assert client.get(f"/api/images/{image_id}/display").status_code == 200
    assert client.post(f"/api/templates/{template['id']}/withdraw").status_code == 204


def test_offer_facts_count_own_photos(client: TestClient, operator: Account) -> None:
    design_id, _image = _design_with_image(client)
    facts = client.get(f"/api/designs/{design_id}/offer").json()
    assert facts == {"own_photos": 1, "brand_fonts": 0, "source": ""}


# ---- The built-in templates ------------------------------------------------------------------------------------------


def _builtin_file(folder: Path, stem: str) -> None:
    doc = {"schema": 1, "format": {"key": "instagram-post", "width": 1080, "height": 1080, "unit": "px"},
           "pages": [{"id": "p1", "name": "", "background": "#ffffff", "elements": [
               {"id": "e1", "type": "text", "name": "Titel", "x": 0, "y": 0, "width": 500, "height": 100,
                "rotation": 0, "opacity": 1, "paragraphs": [{"runs": [{"text": "Herzlich willkommen"}]}]},
               {"id": "e2", "type": "image", "name": "Foto", "x": 0, "y": 200, "width": 400, "height": 300,
                "rotation": 0, "opacity": 1, "image": "photo"}]}]}
    data = nexfile.pack(None, name="Willkommen", doc=doc,  # type: ignore[arg-type]
                        template={"occasion": "club", "tags": ["Verein"], "description": "Zum Start"},
                        image_bytes={"photo": (_png(), {"name": "wiese.jpg", "kind": "png", "source": "openverse",
                                                        "credit": "CC0", "width": 40, "height": 30})},
                        extra={"i18n": {"en": {"name": "Welcome", "tags": ["Club"], "description": "To start",
                                               "texts": {"Herzlich willkommen": "A warm welcome"}}}})
    (folder / f"{stem}.nexdesign").write_bytes(data)


def test_builtin_templates_are_shown_used_and_translated(client: TestClient, operator: Account,
                                                                  monkeypatch: pytest.MonkeyPatch,
                                                                  tmp_path: Path) -> None:
    _builtin_file(tmp_path, "01-willkommen")
    monkeypatch.setattr(builtin, "FOLDER", tmp_path)
    builtin.reset()
    try:
        listing = client.get("/api/templates").json()
        item = listing["items"][0]
        assert item["id"] == "b-01-willkommen" and item["builtin"] and item["owner_name"] is None
        assert item["name"] == "Willkommen" and item["format_group"] == "social" and not item["may_withdraw"]
        # Every built-in template stays: no tick box "Behalten", not even for the operator.
        assert "picked" not in item and "selection" not in listing
        assert client.put("/api/templates/b-01-willkommen/pick", json={"picked": True}).status_code == 403
        image = client.get("/api/templates/b-01-willkommen").json()["document"]["pages"][0]["elements"][1]["image"]
        assert client.get(f"/api/images/{image}/thumb").status_code == 200
        assert client.post("/api/templates/b-01-willkommen/withdraw").status_code == 403
        member = make_account("dora")
        with SessionLocal() as db:
            db.get(Account, member.id).language = "en"
            db.commit()
        with new_client(member) as other:
            shown = other.get("/api/templates").json()["items"][0]
            assert shown["name"] == "Welcome" and shown["tags"] == ["Club"] and "picked" not in shown
            made = other.post("/api/templates/b-01-willkommen/use", json={}).json()
            doc = other.get(f"/api/designs/{made['id']}").json()["document"]
            assert made["name"] == "Welcome"
            assert doc["pages"][0]["elements"][0]["paragraphs"][0]["runs"][0]["text"] == "A warm welcome"  # translated
            with SessionLocal() as db:
                copied = db.get(DesignImage, doc["pages"][0]["elements"][1]["image"])
                assert copied.owner_id == member.id and copied.source == "openverse"
            assert other.put("/api/templates/b-01-willkommen/pick", json={"picked": True}).status_code == 403
    finally:
        builtin.reset()


def test_every_shipped_template_opens_and_is_complete() -> None:
    """each file opens, has German and English, Google fonts, images from free sources."""
    builtin.reset()
    from app.services import fonts

    known = {entry[0] for entry in fonts.catalog()}
    made = (Path(__file__).resolve().parents[2] / "THIRD-PARTY.md").read_text(encoding="utf-8")
    for item in builtin.all_builtin():
        meta_de = builtin.meta(item, "de")
        meta_en = builtin.meta(item, "en")
        assert meta_de["name"] and meta_en["name"] and meta_de["occasion"] in (
            "club", "birthday", "family", "wedding", "holiday", "travel", "sale", "gastro", "business", "sport",
            "event"), item.id
        assert meta_de["tags"] and meta_en["tags"], item.id
        english = item.info["i18n"]["en"]
        assert set(english["texts"]) >= {text for text in _texts(item.document)}, item.id
        for _data, entry in item.images.values():
            if not entry["source"]:  # a picture made for nexdesign: no outside author, listed in THIRD-PARTY.md
                assert not entry["credit"] and not entry.get("origin") and f"`{entry['name']}`" in made, item.id
                continue
            assert entry["source"] in ("openverse", "pexels", "unsplash") and entry["credit"], item.id
            # the photographer is named and linked (Unsplash photos)
            origin = entry.get("origin") or {}
            assert origin.get("author") == entry["credit"] and origin.get("page_url", "").startswith("https://")
        for page in item.document["pages"]:
            shown = _photo_authors(page["elements"])
            if shown:
                lines = [" ".join(run["text"] for para in element["paragraphs"] for run in para["runs"])
                         for element in page["elements"] if element.get("creditLine")]
                assert len(lines) == 1 and all(author in lines[0] for author in shown), (item.id, page["id"])
        assert set(item.info["fonts"]) <= known, item.id


def _photo_authors(elements: list[dict]) -> set[str]:
    found: set[str] = set()
    for element in elements:
        if element.get("image") and isinstance(element.get("origin"), dict):
            found.add(element["origin"]["author"])
        found |= _photo_authors(element.get("children") or [])
    return found


def _texts(value: object) -> list[str]:
    found: list[str] = []
    if isinstance(value, dict):
        for key, inner in value.items():
            if key == "text" and isinstance(inner, str) and inner.strip():
                found.append(inner)
            else:
                found.extend(_texts(inner))
    elif isinstance(value, list):
        for inner in value:
            found.extend(_texts(inner))
    return found


def test_workbench_side_part_templates_brings_pages_into_an_open_design(client: TestClient, operator: Account) -> None:
    """The side part "Vorlagen" of the workbench: the pages of a template for an open design,
    adapted to its format, the photos copied into the account with their origin; nothing for whom may not edit it."""
    builtin.reset()
    made = client.post("/api/designs", json={"name": "Post", "format_key": "instagram-post"}).json()
    template = "b-66-familie-urlaubsgruss"
    got = client.post(f"/api/templates/{template}/pages", json={"design_id": made["id"], "pages": [0]})
    assert got.status_code == 200, got.text
    pages = got.json()["pages"]
    assert len(pages) == 1 and got.json()["format"]["key"] == "postcard-a6"
    shipped = {image_id for image_id in builtin.by_id(template).images}
    photos = [element for element in pages[0]["elements"] if element.get("image")]
    assert len(photos) == 2
    with SessionLocal() as db:
        for element in photos:
            assert element["image"] not in shipped
            row = db.get(DesignImage, element["image"])
            assert row.owner_id == operator.id and row.deleted_at is not None  # hidden, like "Verwenden"
            assert element["origin"]["service"] == "unsplash" and element["origin"]["author"]
    for element in pages[0]["elements"]:  # adapted to the square page
        assert -1 <= element["x"] and element["x"] + element["width"] <= 1081
        assert -1 <= element["y"] and element["y"] + element["height"] <= 1081
    credit = next(element for element in pages[0]["elements"] if element.get("creditLine"))
    assert any(photo["y"] <= credit["y"] and credit["y"] + credit["height"] <= photo["y"] + photo["height"]
               for photo in photos)  # still on its photo, white on white would hide it
    every = client.post(f"/api/templates/{template}/pages", json={"design_id": made["id"]}).json()["pages"]
    assert len(every) == 2 and every[0]["id"] != pages[0]["id"]
    assert client.post(f"/api/templates/{template}/pages",
                       json={"design_id": made["id"], "pages": [9]}).status_code == 404
    with new_client(make_account("carla")) as other:
        refused = other.post(f"/api/templates/{template}/pages", json={"design_id": made["id"]})
        assert refused.status_code == 404


def test_images_of_builtin_templates_are_made_ahead_and_kept() -> None:
    """After a start the thumbnails of the images the gallery shows first are made in the background and kept: the
    first gallery does not wait some 0.2 s for each photo. Room is there for the thumbnails of every built-in image,
    so a hundred photo templates do not push each other out, and the warming makes no more than fits."""
    builtin.reset()
    ids = builtin.image_ids()
    assert len(ids) > 64  # more than ``_shipped`` keeps whole
    warm = builtin.warm_image_ids()
    first_page = [image_id for item in builtin.all_builtin()[:60] for image_id in item.images]
    assert first_page and set(first_page) <= set(warm)
    assert len(warm) < len(ids)
    # The photos and layers of the mockup scenes share the room.
    assert len(ids) + len(mockups.image_ids()) <= images._shipped_thumb.cache_info().maxsize
    images._shipped_thumb.cache_clear()
    images._shipped_bytes.cache_clear()
    images.warm_shipped(ids[0])
    assert images._shipped_thumb.cache_info().currsize == 1
    # Only the thumbnail: the larger versions are not made ahead to be pushed out again.
    assert images._shipped_bytes.cache_info().currsize == 0
    data, kind = images.variant(None, ids[0], "thumb")  # type: ignore[arg-type]  # a built-in one reads no database
    assert kind == "image/webp" and data and images._shipped_thumb.cache_info().hits >= 1
    assert sum(1 for name in builtin.FOLDER.glob("*.nexdesign") if int(name.name.split("-")[0]) < 61) == 0