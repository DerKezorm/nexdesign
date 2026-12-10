"""An image with more pixels than allowed is refused before it is decoded: a small file must not take gigabytes."""

from __future__ import annotations

import io
import json
import struct
import zipfile
import zlib

from fastapi.testclient import TestClient
from PIL import Image

from app.models import Account
from app.services import images


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def _png_header_only(width: int, height: int) -> bytes:
    """A PNG that says it is ``width`` × ``height`` and carries hardly any pixels: only decoding would find out."""
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header) + _chunk(b"IDAT", zlib.compress(b"\0" * 64))
            + _chunk(b"IEND", b""))


def test_a_huge_image_is_refused_before_it_is_drawn(client: TestClient, operator: Account) -> None:
    answer = client.post("/api/images", content=_png_header_only(20000, 20000), headers={"X-File-Name": "riesig.png"})
    assert answer.status_code == 413
    assert answer.json()["detail"]["code"] == "image_refused"
    assert answer.json()["detail"]["max_megapixels"] == images.MAX_PIXELS // 1_000_000
    assert client.get("/api/images").json()["total"] == 0


def test_the_pixel_limit_counts_width_times_height(client: TestClient, operator: Account, monkeypatch) -> None:
    out = io.BytesIO()
    Image.new("RGB", (40, 30)).save(out, "PNG")
    monkeypatch.setattr(images, "MAX_PIXELS", 40 * 30 - 1)
    refused = client.post("/api/images", content=out.getvalue(), headers={"X-File-Name": "a.png"})
    assert refused.status_code == 413
    monkeypatch.setattr(images, "MAX_PIXELS", 40 * 30)
    assert client.post("/api/images", content=out.getvalue(), headers={"X-File-Name": "a.png"}).status_code == 201


def _png(width: int, height: int) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 30, 30)).save(out, "PNG")
    return out.getvalue()


def test_a_kept_image_is_made_smaller_again_under_a_lower_bound(
    client: TestClient, operator: Account, monkeypatch
) -> None:
    from sqlalchemy import update

    from app.db import SessionLocal
    from app.models_media import DesignImage

    made = client.post("/api/images", content=_png(40, 30), headers={"X-File-Name": "a.png"}).json()
    # Taken in when more was allowed; the backup that comes back leaves the smaller versions out.
    monkeypatch.setattr(images, "MAX_PIXELS", 100)
    with SessionLocal() as db:
        db.execute(update(DesignImage).where(DesignImage.id == made["id"]).values(display=None, thumb=None))
        db.commit()
    for which in ("display", "thumb"):
        answer = client.get(f"/api/images/{made['id']}/{which}")
        assert answer.status_code == 200 and answer.headers["content-type"] == "image/webp"


def test_a_file_nexdesign_wrote_opens_under_a_lower_bound(client: TestClient, operator: Account, monkeypatch) -> None:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    info = {"format": "nexdesign", "version": 1, "kind": "design", "name": "Plakat",
            "images": [{"id": "i1", "name": "foto.png"}]}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as archive:
        archive.writestr("info.json", json.dumps(info))
        archive.writestr("document.json", json.dumps(doc))
        archive.writestr("images/i1", _png(40, 30))
    monkeypatch.setattr(images, "MAX_PIXELS", 100)
    answer = client.post("/api/files/open", content=out.getvalue())
    assert answer.status_code == 201, answer.text
