"""The images of a template an account offered: every design made from it shows them, whichever way it was made."""

from __future__ import annotations

import io
import json
import re
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, update

from app.db import SessionLocal
from app.models import Account
from app.models_designs import Design, DesignTemplate
from app.models_media import DesignImage
from app.services import images, settings_service
from tests.conftest import make_account, new_client, save


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (200, 40, 40)).save(out, "PNG")
    return out.getvalue()


def _design(client: TestClient, image_id: str | None = None) -> str:
    made = client.post("/api/designs", json={"name": "Thumbnail", "format_key": "flyer-a5"}).json()["id"]
    if image_id is not None:
        doc = client.get(f"/api/designs/{made}").json()["document"]
        doc["pages"][0]["elements"] = [
            {"id": "e1", "type": "image", "name": "Foto", "x": 0, "y": 0, "width": 200, "height": 150, "rotation": 0,
             "opacity": 1, "image": image_id}]
        assert save(client, made, doc).status_code == 200
    return made


def _offer(client: TestClient, design_id: str) -> str:
    answer = client.post("/api/templates", json={"design_id": design_id, "name": "Thumbnail", "occasion": "club"})
    assert answer.status_code == 201, answer.text
    return answer.json()["id"]


@pytest.fixture
def template(client: TestClient, operator: Account) -> str:
    """A template of the operator with one own image."""
    image = client.post("/api/images", content=_png(), headers={"X-File-Name": "foto.png"}).json()["id"]
    return _offer(client, _design(client, image))


def _image_of(pages: list[dict[str, Any]]) -> str:
    return pages[0]["elements"][0]["image"]


def _image_in(client: TestClient, design_id: str) -> str:
    return _image_of(client.get(f"/api/designs/{design_id}").json()["document"]["pages"])


def _shows(image_id: str, owner: int) -> None:
    """The image is a copy of the account's own, with an id like every other image, and all its versions come."""
    assert re.fullmatch(r"[0-9a-f]{32}", image_id)
    with SessionLocal() as db:
        assert db.get(DesignImage, image_id).owner_id == owner
        assert images.variant(db, image_id, "original") == (_png(), "image/png")
        for which in ("full", "display", "thumb"):
            assert images.variant(db, image_id, which)[0]


def _key(browser: TestClient, kind: str) -> dict[str, str]:
    made = browser.post("/api/connections/keys", json={"kind": kind, "name": "Skript", "right": "write"})
    assert made.status_code == 201, made.text
    return {"Authorization": f"Bearer {made.json()['secret']}"}


# ---- Every way from a template to a design ---------------------------------------------------------------------------


def test_use_brings_the_images(client: TestClient, template: str) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        made = browser.post(f"/api/templates/{template}/use", json={})
        assert made.status_code == 201, made.text
        image_id = _image_in(browser, made.json()["id"])
        _shows(image_id, kim.id)
        assert browser.get(f"/api/images/{image_id}/display").status_code == 200


def test_the_api_brings_the_images(client: TestClient, template: str) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        made = client.post("/api/v1/designs", headers=_key(browser, "api"), json={"template_id": template})
        assert made.status_code == 201, made.text
        _shows(_image_in(browser, made.json()["id"]), kim.id)


def test_the_mcp_tool_brings_the_images(client: TestClient, template: str) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"mcp_enabled": True})
    kim = make_account("kim")
    with new_client(kim) as browser:
        answer = client.post("/api/mcp", headers=_key(browser, "mcp"), json={
            "jsonrpc": "2.0", "id": 1, "method": "tools/call",
            "params": {"name": "create_from_template", "arguments": {"template_id": template}}}).json()["result"]
        assert not answer["isError"], answer
        _shows(_image_in(browser, answer["structuredContent"]["id"]), kim.id)


def test_the_side_part_of_the_workbench_brings_the_images(client: TestClient, template: str) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        got = browser.post(f"/api/templates/{template}/pages", json={"design_id": _design(browser)})
        assert got.status_code == 200, got.text
        _shows(_image_of(got.json()["pages"]), kim.id)


# ---- Designs made before, whose images have short ids ----------------------------------------------------------------


def _shorten(image_id: str) -> str:
    """The state nexdesign up to 0.7.1 left: the copy of the image, and every document naming it, with a short id."""
    short = image_id[:16]
    with SessionLocal() as db:
        db.execute(update(DesignImage).where(DesignImage.id == image_id).values(id=short))
        for row in db.scalars(select(Design)):
            row.document = row.document.replace(image_id, short)
        db.commit()
    return short


@pytest.fixture
def earlier(client: TestClient, template: str) -> tuple[str, str]:
    """A design an earlier version made from the template, and the short id of its image."""
    made = client.post(f"/api/templates/{template}/use", json={}).json()["id"]
    return made, _shorten(_image_in(client, made))


def test_an_earlier_design_shows_its_images_again(client: TestClient, earlier: tuple[str, str]) -> None:
    design, short = earlier
    assert _image_in(client, design) == short
    assert client.get(f"/api/images/{short}").json()["name"] == "foto.png"
    assert client.get(f"/api/images/{short}/original").content == _png()
    for which in ("full", "display", "thumb"):
        assert client.get(f"/api/images/{short}/{which}").status_code == 200
    # Saved again from the workbench, it keeps them.
    doc = client.get(f"/api/designs/{design}").json()["document"]
    assert save(client, design, doc).status_code == 200
    assert _image_in(client, design) == short


def test_a_guest_sees_the_images_of_an_earlier_design_and_no_others(
        client: TestClient, operator: Account, earlier: tuple[str, str]) -> None:
    design, short = earlier
    link = client.put(f"/api/sharing/design/{design}/guest-link", json={"expires_on": None}).json()
    path = f"/api/guest/{link['guest']['link']['url'].rsplit('/', 1)[-1]}/images"
    # An image that does not stand in this design.
    foreign = client.post("/api/images", content=_png(), headers={"X-File-Name": "fremd.png"}).json()["id"]
    with TestClient(client.app) as guest:
        for which in ("full", "display", "thumb"):
            assert guest.get(f"{path}/{short}/{which}").status_code == 200
        assert guest.get(f"{path}/{foreign}/full").status_code == 404
        assert guest.get(f"{path}/{_shorten(foreign)}/full").status_code == 404


def test_an_earlier_design_as_a_file_keeps_its_images(client: TestClient, earlier: tuple[str, str]) -> None:
    design, _short = earlier
    data = client.get(f"/api/designs/{design}/file").content
    opened = client.post("/api/files/open", content=data)
    assert opened.status_code in (200, 201), opened.text
    with SessionLocal() as db:
        documents = [json.loads(row.document) for row in db.scalars(select(Design).where(Design.id != design))]
    copies = {element["image"] for doc in documents for element in doc["pages"][0]["elements"] if "image" in element}
    assert len(copies) == 2  # the design behind the template, and the one from the file
    with SessionLocal() as db:
        for image_id in copies:
            assert images.is_id(image_id) and images.variant(db, image_id, "original")[0] == _png()


def test_a_template_offered_from_an_earlier_design_brings_the_images(
        client: TestClient, earlier: tuple[str, str]) -> None:
    template = _offer(client, earlier[0])
    with SessionLocal() as db:
        assert earlier[1] in db.get(DesignTemplate, template).document
    kim = make_account("kim")
    with new_client(kim) as browser:
        made = browser.post(f"/api/templates/{template}/use", json={}).json()["id"]
        _shows(_image_in(browser, made), kim.id)


def test_other_ids_find_no_image(client: TestClient, operator: Account) -> None:
    for wrong in ("0" * 15, "0" * 17, "0" * 31, "0" * 33, "G" * 16, "0" * 16, "0" * 32):
        assert client.get(f"/api/images/{wrong}").status_code == 404
        assert client.get(f"/api/images/{wrong}/thumb").status_code == 404
    assert not images.is_id(None) and not images.is_id("0" * 16 + "\n")
