"""API and MCP: what programs see, read, export and make (``services/programs.py``, ``routers/api_v1.py``,
``services/mcp_tools.py``). Tests that draw need the built page ``frontend/dist/render.html`` and Chromium; fonts are
answered as offline there, so nothing reaches the internet."""

from __future__ import annotations

import base64
import io
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

import app as app_package
from app.config import get_settings
from app.db import SessionLocal
from app.models import Account
from app.models_designs import Design
from app.services import renderer, settings_service
from tests.conftest import make_account, new_client

#: A built-in template with three pages: text fields on page 1 (``p1e2`` the title), photo frames on page 2.
SOMMERFEST = "b-80-verein-saisonrueckblick"
DIASHOW = "b-80-verein-saisonrueckblick"

#: The built interface (the tests' settings point at a folder without one).
DIST = Path(app_package.__file__).resolve().parents[2] / "frontend" / "dist"
drawing = pytest.mark.skipif(not (DIST / "render.html").is_file(),
                             reason="the page render.html is not built (npm run build)")


@pytest.fixture
def offline_fonts(monkeypatch: pytest.MonkeyPatch) -> None:
    """The server's browser draws with the built page; fonts are offline, as on an installation without internet."""
    monkeypatch.setattr(get_settings(), "frontend_dist", DIST)
    original = renderer.answer

    def answer(path: str, query: str) -> tuple[int, bytes, str]:
        if path.startswith("/api/fonts/"):
            return 503, b"{}", "application/json"
        return original(path, query)

    monkeypatch.setattr(renderer, "answer", answer)


def _key(browser: TestClient, kind: str = "api", right: str = "read", areas: Any = None, name: str = "Skript") -> str:
    body: dict[str, Any] = {"kind": kind, "name": name, "right": right}
    if areas is not None:
        body["areas"] = areas
    made = browser.post("/api/connections/keys", json=body)
    assert made.status_code == 201, made.text
    return str(made.json()["secret"])


def _api(client: TestClient, key: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {key}"}


def _folder(browser: TestClient, name: str, parent: str | None = None) -> str:
    made = browser.post("/api/folders", json={"name": name, "parent_id": parent})
    assert made.status_code == 201, made.text
    return str(made.json()["id"])


def _design(browser: TestClient, name: str, folder: str | None = None) -> str:
    made = browser.post("/api/designs", json={"name": name, "format_key": "flyer-a5", "folder_id": folder})
    assert made.status_code == 201, made.text
    return str(made.json()["id"])


def _count(owner: int) -> int:
    with SessionLocal() as db:
        return db.query(Design).filter_by(owner_id=owner).count()


def _png(width: int = 40, height: int = 30) -> str:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 30, 30)).save(out, "PNG")
    return base64.b64encode(out.getvalue()).decode()


def _mcp_on() -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"mcp_enabled": True})


def _rpc(client: TestClient, secret: str, tool: str, arguments: dict[str, Any]) -> dict[str, Any]:
    answer = client.post("/api/mcp", headers=_api(client, secret), json={
        "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": tool, "arguments": arguments}})
    assert answer.status_code == 200, answer.text
    return answer.json()["result"]


# ---- What a key sees -----------------------------------------------------------------------------


def test_a_key_sees_what_its_account_sees_and_with_folders_only_there(
        client: TestClient, operator: Account) -> None:
    kim, anna = make_account("kim"), make_account("anna")
    with new_client(kim) as browser, new_client(anna) as other:
        top = _design(browser, "Plakat oben")
        folder = _folder(browser, "Kunden")
        inner = _folder(browser, "Bäckerei", folder)
        in_folder = _design(browser, "Flyer Kunde", folder)
        deeper = _design(browser, "Flyer Bäckerei", inner)
        elsewhere = _design(browser, "Privat", _folder(browser, "Privat"))
        shared = _design(other, "Annas Plakat")
        hidden = _design(other, "Annas Geheimnis")
        assert other.put(f"/api/sharing/design/{shared}/people/{kim.id}", json={"level": "read"}).status_code == 200
        everything = _key(browser)
        folders = _key(browser, areas=[folder])
        listed = browser.get("/api/connections/keys").json()["kinds"]
        api_kind = next(kind for kind in listed if kind["id"] == "api")
        assert {"id": inner, "name": "Kunden / Bäckerei"} in api_kind["areas"]

    seen = client.get("/api/v1/designs", headers=_api(client, everything)).json()
    assert {item["id"] for item in seen["items"]} == {top, in_folder, deeper, elsewhere, shared}
    first = next(item for item in seen["items"] if item["id"] == deeper)
    assert first["folder"] == "Kunden / Bäckerei" and first["pages"] == 1 and first["format"]["key"] == "flyer-a5"
    assert first["preview"].startswith("/api/v1/files/") or "/api/v1/files/" in first["preview"]
    from_anna = next(item for item in seen["items"] if item["id"] == shared)
    assert from_anna["shared_by"] and from_anna["folder"] is None

    narrow = client.get("/api/v1/designs", headers=_api(client, folders)).json()
    assert {item["id"] for item in narrow["items"]} == {in_folder, deeper}
    found = client.get("/api/v1/designs?q=b%C3%A4ckerei", headers=_api(client, folders)).json()
    assert [item["id"] for item in found["items"]] == [deeper]

    # Outside the folders, shared to a key with folders, someone else's, unknown: one answer.
    for design in (elsewhere, shared, hidden, "0" * 16):
        answer = client.get(f"/api/v1/designs/{design}", headers=_api(client, folders))
        assert answer.status_code == 404 and answer.json()["detail"]["message"] == "Not found."
    assert client.get(f"/api/v1/designs/{hidden}", headers=_api(client, everything)).status_code == 404
    # The gallery every key sees (in the language of the account, English here).
    templates = client.get("/api/v1/templates?q=Season%20review", headers=_api(client, folders)).json()
    assert SOMMERFEST in [item["id"] for item in templates["items"]]


def test_reading_a_template_names_its_text_and_image_fields(client: TestClient,
                                                                         operator: Account) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        key = _key(browser)
    found = client.get(f"/api/v1/templates/{DIASHOW}", headers=_api(client, key)).json()
    assert found["kind"] == "template" and len(found["pages"]) == 3
    first, second = found["pages"][0], found["pages"][1]
    assert {"id": "p1e2", "text": first["text_fields"][0]["text"]} == first["text_fields"][0]
    assert all(field["text"] for field in first["text_fields"])
    assert any(field["id"] == "p2e1" and field["kind"] == "frame" for field in second["image_fields"])


# ---- Making from a template: refusals --------------------------------------------------


def test_refusals_make_nothing(client: TestClient, operator: Account) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        reading = _key(browser)
        writing = _key(browser, right="write", name="Schreiber")
        foreign_image = None
    anna = make_account("anna")
    with new_client(anna) as other:
        uploaded = other.post("/api/images", content=base64.b64decode(_png()), headers={"X-File-Name": "rot.png"})
        assert uploaded.status_code == 201, uploaded.text
        foreign_image = uploaded.json()["id"]

    def make(key: str, **body: Any) -> Any:
        return client.post("/api/v1/designs", headers=_api(client, key), json={"template_id": SOMMERFEST, **body})

    refused = make(reading)
    assert refused.status_code == 403 and refused.json()["detail"]["code"] == "not_allowed"
    assert make(writing, texts={"nope": "x"}).json()["detail"]["code"] == "field_unknown"
    assert make(writing, images={"p1e4": {"file": _png()}}).json()["detail"]["code"] == "field_unknown"
    url = client.post("/api/v1/designs", headers=_api(client, writing), json={
        "template_id": DIASHOW, "images": {"p2e1": "https://example.com/a.png"}})
    assert url.status_code == 422 and url.json()["detail"]["code"] == "image_url_refused"
    with_url = client.post("/api/v1/designs", headers=_api(client, writing), json={
        "template_id": DIASHOW, "images": {"p2e1": {"url": "https://example.com/a.png"}}})
    assert with_url.status_code == 422 and with_url.json()["detail"]["code"] == "image_url_refused"
    strange = client.post("/api/v1/designs", headers=_api(client, writing), json={
        "template_id": DIASHOW, "images": {"p2e1": {"image_id": foreign_image}}})
    assert strange.status_code == 422 and strange.json()["detail"]["code"] == "image_unknown"
    assert client.post("/api/v1/designs", headers=_api(client, writing), json={"texts": {}}).status_code == 422
    assert make(writing, template_id="b-does-not-exist").status_code == 404
    assert _count(kim.id) == 0


def test_a_withdrawn_template_is_not_found(client: TestClient, operator: Account) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        design = _design(browser, "Mein Flyer")
        offered = browser.post("/api/templates", json={"design_id": design, "name": "Mein Flyer", "occasion": "club"})
        assert offered.status_code == 201, offered.text
        template = offered.json()["id"]
        assert browser.post(f"/api/templates/{template}/withdraw").status_code == 204
        key = _key(browser, right="write")
    answer = client.post("/api/v1/designs", headers=_api(client, key), json={"template_id": template})
    assert answer.status_code == 404 and answer.json()["detail"]["message"] == "Not found."
    assert client.get(f"/api/v1/templates/{template}", headers=_api(client, key)).status_code == 404
    assert _count(kim.id) == 1


# ---- Making and exporting ----------------------------------------------


@drawing
def test_a_design_from_a_template_with_texts_and_images(
        client: TestClient, operator: Account, offline_fonts: None) -> None:
    kim = make_account("kim")
    with new_client(kim) as browser:
        folder = _folder(browser, "Programme")
        key = _key(browser, right="write", areas=[folder], name="Skript")
        before = client.get(f"/api/v1/templates/{DIASHOW}", headers=_api(client, key)).json()
        long = "Ein Titel mit <script>alert(1)</script> " + "und noch viel mehr Text " * 20
        made = client.post("/api/v1/designs", headers=_api(client, key), json={
            "template_id": DIASHOW, "name": "Omas Geburtstag",
            "texts": {"p1e2": long + "\x07", "p1e3": "Zweite Zeile\r\nDritte"},
            "images": {"p2e1": {"file": _png(), "name": "rot.png"}},
        })
        assert made.status_code == 201, made.text
        design = made.json()
        # A key with folders makes its designs in one of them; the template stays as it is.
        assert design["folder_id"] == folder and design["name"] == "Omas Geburtstag"
        assert client.get(f"/api/v1/templates/{DIASHOW}", headers=_api(client, key)).json() == {
            **before, "preview": client.get(f"/api/v1/templates/{DIASHOW}", headers=_api(client, key)).json()["preview"]}
        texts = {field["id"]: field["text"] for field in design["pages"][0]["text_fields"]}
        # The whole text, nothing cut; plain text, control characters out.
        assert texts["p1e2"] == long and texts["p1e3"] == "Zweite Zeile\nDritte"
        full = browser.get(f"/api/designs/{design['id']}").json()
        title = next(element for element in full["document"]["pages"][0]["elements"] if element["id"] == "p1e2")
        template_title = next(page for page in before["pages"])["text_fields"][0]
        assert template_title["id"] == "p1e2" and title["height"] > 0
        frame = next(element for element in full["document"]["pages"][1]["elements"] if element["id"] == "p2e1")
        assert frame["pixels"] == [40, 30] and set(frame["crop"]) == {"x", "y", "w", "h"}
        # The image sent along is in "Meine Bilder".
        mine = browser.get("/api/images").json()["items"]
        assert frame["image"] in [image["id"] for image in mine]
        # The versions name the key.
        versions = browser.get(f"/api/designs/{design['id']}/versions").json()
        assert versions["now"]["author"] == "Skript (API)"


@drawing
def test_export_gives_the_files_of_download(client: TestClient, operator: Account,
                                                             offline_fonts: None) -> None:
    kim, anna = make_account("kim"), make_account("anna")
    with new_client(anna) as other:
        shared = _design(other, "Annas Plakat")
        assert other.put(f"/api/sharing/design/{shared}/people/{kim.id}", json={"level": "read"}).status_code == 200
    with new_client(kim) as browser:
        key = _key(browser)
    headers = _api(client, key)
    png = client.get(f"/api/v1/designs/{shared}/export?format=png", headers=headers)
    assert png.status_code == 200, png.text
    assert png.content.startswith(b"\x89PNG") and png.headers["content-type"] == "image/png"
    assert client.get(f"/api/v1/designs/{shared}/export?format=jpg", headers=headers).content.startswith(b"\xff\xd8")
    pdf = client.get(f"/api/v1/designs/{shared}/export?format=pdf&scale=2", headers=headers)
    assert pdf.content.startswith(b"%PDF") and "Annas" in pdf.headers["content-disposition"]
    assert client.get(f"/api/v1/designs/{shared}/export?format=png&pages=2", headers=headers).status_code == 422
    assert client.get(f"/api/v1/designs/{shared}/export?format=gif", headers=headers).status_code == 422


@drawing
def test_mcp_tools_search_export_and_create_with_links(client: TestClient, operator: Account,
                                                                offline_fonts: None) -> None:
    _mcp_on()
    kim = make_account("kim")
    with new_client(kim) as browser:
        design = _design(browser, "Sommerplakat")
        reading = _key(browser, kind="mcp", name="Leser")
        writing = _key(browser, kind="mcp", right="write", name="Assistant")
    found = _rpc(client, reading, "search_designs", {"query": "sommer"})["structuredContent"]
    assert [item["id"] for item in found["items"]] == [design]
    preview = client.get(found["items"][0]["preview"].split("testserver", 1)[-1])
    assert preview.status_code == 200 and preview.content.startswith(b"\xff\xd8")
    exported = _rpc(client, reading, "export_design", {"id": design, "format": "png"})["structuredContent"]
    file = client.get(exported["url"].split("testserver", 1)[-1])
    assert file.status_code == 200 and file.content.startswith(b"\x89PNG") and exported["size"] == len(file.content)
    refused = _rpc(client, reading, "create_from_template", {"template_id": SOMMERFEST})
    assert refused["isError"]
    made = _rpc(client, writing, "create_from_template", {"template_id": SOMMERFEST, "texts": {"p1e4": "Herbstfest"}})
    assert not made["isError"], made
    with new_client(kim) as browser:
        versions = browser.get(f"/api/designs/{made['structuredContent']['id']}/versions").json()
    assert versions["now"]["author"] == "Assistant (MCP)"
    # A changed link, or one of a key that is gone, gives nothing.
    token = exported["url"].rsplit("/", 1)[-1]
    assert client.get(f"/api/v1/files/{token[:-2]}xx").status_code == 404
    with new_client(kim) as browser:
        keys = browser.get("/api/connections/keys").json()["keys"]
        leser = next(key for key in keys if key["name"] == "Leser")
        assert browser.delete(f"/api/connections/keys/{leser['id']}").status_code in (200, 204)
    assert client.get(exported["url"].split("testserver", 1)[-1]).status_code == 404
