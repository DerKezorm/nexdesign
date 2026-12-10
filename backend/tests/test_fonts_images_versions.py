"""Fonts, own images, versions and the editing lock: the server's half."""

from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta
from typing import Any, Self

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.models import Account
from app.models_designs import Design, DesignVersion
from app.services import fonts, images, versions
from tests.conftest import make_account, new_client

# ---- Fonts ---------------------------------------------------------------------------------------------


def test_every_font_has_a_kind() -> None:
    listing = fonts.catalog()
    assert len(listing) > 1500
    assert {entry[1] for entry in listing} <= {"serif", "sans", "hand", "display", "mono"}
    assert all(entry[2] or entry[3] for entry in listing)


def test_recent_fonts_per_account_keep_eight(client: TestClient, operator: Account) -> None:
    for family in ["Inter", "Lato", "Roboto", "Oswald", "Lora", "Merriweather", "Pacifico", "Bangers", "Caveat"]:
        answer = client.put("/api/fonts/recent", json={"family": family})
    recent = answer.json()["recent"]
    assert recent[0] == "Caveat" and len(recent) == 8 and "Inter" not in recent
    # Another device of the same account sees the same list.
    with new_client(operator) as other:
        assert other.get("/api/fonts").json()["recent"] == recent


class _Down:
    def __enter__(self) -> Self:
        return self

    def __exit__(self, *args: object) -> None:
        return None

    def get(self, *args: Any, **kwargs: Any) -> httpx.Response:
        raise httpx.ConnectError("no internet")


def test_without_internet_new_fonts_do_not_load(client: TestClient, operator: Account,
                                                            monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(fonts, "_client", lambda: _Down())
    answer = client.get("/api/fonts/faces", params={"family": "Lobster"})
    assert answer.status_code == 503 and answer.json()["detail"]["code"] == "fonts_offline"


def test_faces_are_read_from_googles_css() -> None:
    css = """
    /* latin */
    @font-face { font-family: 'Lobster'; font-style: normal; font-weight: 400;
      src: url(https://fonts.gstatic.com/s/lobster/v30/a.woff2) format('woff2');
      unicode-range: U+0000-00FF, U+0131; }
    @font-face { font-family: 'Lobster'; font-style: normal; font-weight: 400;
      src: url(https://evil.example.com/x.woff2) format('woff2'); }
    """
    found = fonts._parse(css)
    assert [face["source_url"] for face in found] == ["https://fonts.gstatic.com/s/lobster/v30/a.woff2"]
    assert found[0]["unicode_range"].startswith("U+0000")


# ---- Images --------------------------------------------------------------------------------------------


def _png(width: int = 40, height: int = 30, mode: str = "RGBA") -> bytes:
    out = io.BytesIO()
    Image.new(mode, (width, height), (255, 0, 0, 128) if mode == "RGBA" else (255, 0, 0)).save(out, "PNG")
    return out.getvalue()


def _upload(client: TestClient, data: bytes, name: str) -> httpx.Response:
    return client.post("/api/images", content=data, headers={"X-File-Name": name})


def test_upload_and_newest_first(client: TestClient, operator: Account) -> None:
    first = _upload(client, _png(), "erstes.png")
    second = _upload(client, _png(80, 60), "zweites%20%C3%A4.png")
    assert first.status_code == 201 and second.status_code == 201
    assert second.json()["name"] == "zweites ä.png" and (second.json()["width"], second.json()["height"]) == (80, 60)
    items = client.get("/api/images").json()["items"]
    assert [item["name"] for item in items] == ["zweites ä.png", "erstes.png"]
    thumb = client.get(f"/api/images/{first.json()['id']}/thumb")
    assert thumb.status_code == 200 and thumb.headers["content-type"] == "image/webp"


def test_own_images_take_no_place_kept_for_those_of_built_in_templates(client: TestClient,
                                                                       operator: Account) -> None:
    """The thumbnails of the built-in templates' images are kept for the gallery; an own image read meanwhile does
    not push one of them out with an empty place."""
    made = _upload(client, _png(), "eigen.png").json()
    images._shipped_thumb.cache_clear()
    images._shipped_bytes.cache_clear()
    for which in ("thumb", "display"):
        assert client.get(f"/api/images/{made['id']}/{which}").status_code == 200
    assert images._shipped_thumb.cache_info().currsize == 0
    assert images._shipped_bytes.cache_info().currsize == 0


def test_refused_and_broken_files(client: TestClient, operator: Account) -> None:
    refused = _upload(client, b"8BPS not an image we take", "Vereinsfahne.psd")
    assert refused.status_code == 415 and refused.json()["detail"]["code"] == "image_refused"
    broken = _upload(client, b"just some text", "foto.jpg")
    assert broken.status_code in (415, 422)
    assert client.get("/api/images").json()["total"] == 0


def test_svg_is_only_a_drawing(client: TestClient, operator: Account) -> None:
    svg = (b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="alert(1)">'
           b'<script>alert(2)</script><foreignObject><iframe src="https://evil.example.com"/></foreignObject>'
           b'<image href="https://evil.example.com/x.png"/><rect width="10" height="10" fill="red"/></svg>')
    made = _upload(client, svg, "logo.svg")
    assert made.status_code == 201
    shown = client.get(f"/api/images/{made.json()['id']}/original")
    body = shown.content.lower()
    assert b"<script" not in body and b"onload" not in body and b"foreignobject" not in body
    assert b"evil.example.com" not in body and b"<rect" in body


def test_deleted_image_stays_for_designs_and_comes_back(client: TestClient, operator: Account) -> None:
    made = _upload(client, _png(), "bild.png").json()
    assert client.delete(f"/api/images/{made['id']}").status_code == 204
    assert client.get("/api/images").json()["total"] == 0
    # Designs and their versions still show it.
    assert client.get(f"/api/images/{made['id']}/display").status_code == 200
    assert client.post(f"/api/images/{made['id']}/restore").status_code == 200
    assert client.get("/api/images").json()["total"] == 1


def test_my_images_are_my_own(client: TestClient, operator: Account) -> None:
    _upload(client, _png(), "meins.png")
    anna = make_account("anna")
    with new_client(anna) as other:
        assert other.get("/api/images").json()["total"] == 0
        _upload(other, _png(), "annas.png")
        assert other.get("/api/images").json()["items"][0]["name"] == "annas.png"
    assert [item["name"] for item in client.get("/api/images").json()["items"]] == ["meins.png"]


# ---- Versions and the lock ----------------------------------------------------------------------------


def _design(client: TestClient) -> tuple[str, dict[str, Any]]:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    return made["id"], client.get(f"/api/designs/{made['id']}").json()["document"]


def _save(client: TestClient, design: str, doc: dict[str, Any], session: str, base: int | None = None,
          name: str = "x") -> httpx.Response:
    doc["pages"][0]["name"] = name
    if base is None:
        base = client.get(f"/api/designs/{design}").json()["revision"]
    return client.put(f"/api/designs/{design}/document", json={"document": doc, "session": session,
                                                               "base_revision": base})


def test_a_version_where_a_session_begins(client: TestClient, operator: Account) -> None:
    design, doc = _design(client)
    assert _save(client, design, doc, "sitzung-a", name="eins").status_code == 200
    assert _save(client, design, doc, "sitzung-a", name="zwei").status_code == 200
    assert client.get(f"/api/designs/{design}/versions").json()["total"] == 0
    # Another window session (the first one closed): the state so far becomes a version.
    client.post(f"/api/designs/{design}/release", json={"session": "sitzung-a"})
    assert _save(client, design, doc, "sitzung-b", name="drei").status_code == 200
    listing = client.get(f"/api/designs/{design}/versions").json()
    assert listing["total"] == 1 and listing["items"][0]["author"]
    old = client.get(f"/api/designs/{design}/versions/{listing['items'][0]['id']}").json()
    assert old["document"]["pages"][0]["name"] == "zwei"


def test_restore_keeps_now_and_copy_is_new(client: TestClient, operator: Account) -> None:
    design, doc = _design(client)
    _save(client, design, doc, "a", name="alt")
    client.post(f"/api/designs/{design}/release", json={"session": "a"})
    _save(client, design, doc, "b", name="neu")
    version = client.get(f"/api/designs/{design}/versions").json()["items"][0]["id"]
    restored = client.post(f"/api/designs/{design}/versions/{version}/restore", json={"session": "b"})
    assert restored.status_code == 200 and restored.json()["document"]["pages"][0]["name"] == "alt"
    names = [client.get(f"/api/designs/{design}/versions/{item['id']}").json()["document"]["pages"][0]["name"]
             for item in client.get(f"/api/designs/{design}/versions").json()["items"]]
    assert "neu" in names
    copy = client.post(f"/api/designs/{design}/versions/{version}/copy",
                       json={"name": "Plakat (Fassung vom 7. Dez.)", "request_id": "r1"})
    again = client.post(f"/api/designs/{design}/versions/{version}/copy",
                        json={"name": "Plakat (Fassung vom 7. Dez.)", "request_id": "r1"})
    assert copy.status_code == 201 and again.json()["id"] == copy.json()["id"]
    assert client.get("/api/designs").json()["items"][0]["name"] == "Plakat (Fassung vom 7. Dez.)"


def test_lock_and_view(client: TestClient, operator: Account) -> None:
    design, doc = _design(client)
    assert client.post(f"/api/designs/{design}/open", json={"session": "a"}).json()["mode"] == "edit"
    # The same account in another window only looks, and can take over.
    second = client.post(f"/api/designs/{design}/open", json={"session": "b"}).json()
    assert second["mode"] == "view" and second["holder"]["same"] is True
    refused = _save(client, design, doc, "b")
    assert refused.status_code == 423 and refused.json()["detail"]["code"] == "design_locked"
    assert client.post(f"/api/designs/{design}/take", json={"session": "b"}).json()["mode"] == "edit"
    assert client.post(f"/api/designs/{design}/beat", json={"session": "a"}).json()["mode"] == "view"
    client.post(f"/api/designs/{design}/release", json={"session": "b"})
    assert client.post(f"/api/designs/{design}/open", json={"session": "a"}).json()["mode"] == "edit"


def test_lock_ends_and_changes_meanwhile_conflict(client: TestClient, operator: Account) -> None:
    design, doc = _design(client)
    client.post(f"/api/designs/{design}/open", json={"session": "a"})
    revision = _save(client, design, doc, "a").json()["revision"]
    with SessionLocal() as db:
        lock = db.get(versions.DesignLock, design)
        lock.beat_at = datetime.now(UTC) - timedelta(minutes=6)
        db.commit()
    assert client.post(f"/api/designs/{design}/open", json={"session": "b"}).json()["mode"] == "edit"
    _save(client, design, doc, "b", base=revision, name="von b")
    client.post(f"/api/designs/{design}/release", json={"session": "b"})
    late = _save(client, design, doc, "a", base=revision, name="von a")
    assert late.status_code == 409 and late.json()["detail"]["code"] == "design_changed"


def test_thinning(client: TestClient, operator: Account) -> None:
    design, _ = _design(client)
    now = datetime.now(UTC)
    with SessionLocal() as db:
        row = db.get(Design, design)
        for days, hours in [(1, 0), (1, 1), (10, 0), (10, 2), (11, 0), (100, 0), (101, 0), (400, 0)]:
            db.add(DesignVersion(id=f"v{days}{hours}", design_id=design, document=row.document, preview="",
                                 author_id=row.owner_id, author_name="tester",
                                 created_at=now - timedelta(days=days, hours=hours)))
        db.commit()
        versions.thin(db, now)
        kept = sorted(v.id for v in db.query(DesignVersion).filter_by(design_id=design))
    # Both of yesterday, one of day 10, day 11, one of the week of days 100/101 at most, none older than a year.
    assert "v10" in kept and "v11" in kept and "v4000" not in kept
    assert len([v for v in kept if v in ("v100", "v102")]) == 1 and "v110" in kept
    assert len([v for v in kept if v in ("v1000", "v1010")]) >= 1


def test_waiting_changes_land_in_a_copy(client: TestClient, operator: Account) -> None:
    design, doc = _design(client)
    doc["pages"][0]["name"] = "meine Änderung"
    copy = client.post(f"/api/designs/{design}/copy",
                       json={"name": "Plakat (Kopie)", "request_id": "lost-1", "document": doc})
    assert copy.status_code == 201
    made = client.get(f"/api/designs/{copy.json()['id']}").json()
    assert made["document"]["pages"][0]["name"] == "meine Änderung"
    # The original stays as it was.
    assert client.get(f"/api/designs/{design}").json()["document"]["pages"][0]["name"] != "meine Änderung"
    # A design in the trash can still be copied from the workbench that has it open.
    assert client.post(f"/api/designs/{design}/trash").status_code == 200
    again = client.post(f"/api/designs/{design}/copy", json={"name": "Plakat (Kopie)", "request_id": "lost-2"})
    assert again.status_code == 201
