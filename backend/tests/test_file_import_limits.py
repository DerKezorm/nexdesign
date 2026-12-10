"""Opening a .nexdesign file has bounds beyond its size: how many images, how much once unpacked, how many entries.
A file over one of them is refused as too large and says which bound it met."""

from __future__ import annotations

import io
import json
import zipfile
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.models import Account
from app.services import nexfile
from tests.conftest import save


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (20, 20), (200, 30, 30)).save(out, "PNG")
    return out.getvalue()


def _file(client: TestClient, images: int, *, members: int | None = None, listed: int | None = None) -> bytes:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    entries: list[dict[str, Any]] = [{"id": f"i{n}", "name": f"{n}.png"} for n in range(listed or images)]
    info = {"format": "nexdesign", "version": 1, "kind": "design", "name": "Plakat", "images": entries}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("info.json", json.dumps(info))
        archive.writestr("document.json", json.dumps(doc))
        picture = _png()
        for n in range(images if members is None else members):
            archive.writestr(f"images/i{n}", picture)
    return out.getvalue()


def _open(client: TestClient, data: bytes) -> Any:
    return client.post("/api/files/open", content=data)


def test_a_file_within_the_bounds_opens(client: TestClient, operator: Account) -> None:
    answer = _open(client, _file(client, 3))
    assert answer.status_code == 201, answer.text


def test_too_many_images(client: TestClient, operator: Account) -> None:
    answer = _open(client, _file(client, 0, listed=nexfile.MAX_IMAGES + 1))
    assert answer.status_code == 413
    assert answer.json()["detail"]["code"] == "file_too_large" and answer.json()["detail"]["reason"] == "images"


def test_too_much_once_unpacked(client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(nexfile, "MAX_UNPACKED", len(_png()) * 2)
    answer = _open(client, _file(client, 3))
    assert answer.status_code == 413 and answer.json()["detail"]["reason"] == "unpacked"


def test_too_many_entries_before_the_archive_is_read(
    client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(nexfile, "MAX_MEMBERS", 4)
    answer = _open(client, _file(client, 1, members=5))
    assert answer.status_code == 413 and answer.json()["detail"]["reason"] == "entries"
    # Nothing was made of any of them.
    assert client.get("/api/designs").json()["total"] == 1


def test_a_directory_that_understates_its_count_is_refused_before_it_is_read(
    client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch
) -> None:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        for n in range(5000):
            archive.writestr(f"x{n}", b"")
    data = bytearray(out.getvalue())
    end = data.rfind(b"PK\x05\x06")
    data[end + 8:end + 12] = (1).to_bytes(2, "little") * 2  # the last record says one entry; the directory holds 5000
    opened: list[object] = []
    real = zipfile.ZipFile
    monkeypatch.setattr(nexfile.zipfile, "ZipFile", lambda *a, **k: opened.append(a) or real(*a, **k))
    answer = _open(client, bytes(data))
    assert answer.status_code == 413 and answer.json()["detail"]["reason"] == "entries"
    assert opened == []


def _design_with_images(client: TestClient, count: int) -> str:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [
        {"id": f"e{n}", "type": "image", "name": "Foto", "x": 0, "y": 0, "width": 200, "height": 150, "rotation": 0,
         "opacity": 1, "image": client.post("/api/images", content=_png(), headers={"X-File-Name": "a.png"}).json()["id"]}
        for n in range(count)
    ]
    assert save(client, made["id"], doc).status_code == 200
    return made["id"]


def test_a_file_nexdesign_writes_opens_again_or_is_not_written(
    client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(nexfile, "MAX_IMAGES", 2)
    written = client.get(f"/api/designs/{_design_with_images(client, 2)}/file")
    assert written.status_code == 200
    assert _open(client, written.content).status_code == 201
    refused = client.get(f"/api/designs/{_design_with_images(client, 3)}/file")
    assert refused.status_code == 413 and refused.json()["detail"]["reason"] == "images"

    monkeypatch.setattr(nexfile, "MAX_UNPACKED", len(_png()) * 2 - 1)
    refused = client.get(f"/api/designs/{_design_with_images(client, 2)}/file")
    assert refused.status_code == 413 and refused.json()["detail"]["reason"] == "unpacked"
