"""An image with more pixels than allowed is refused before it is decoded: a small file must not take gigabytes."""

from __future__ import annotations

import io
import struct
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
