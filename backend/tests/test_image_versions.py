"""The full version of an image: the file itself wherever a browser draws it right, made anew only where it does not."""

from __future__ import annotations

import base64
import io
from functools import lru_cache
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageCms

from app.db import SessionLocal
from app.models import Account
from app.models_media import DesignImage
from app.services import image_metadata, images

ORIENTATION = 0x0112
GPS = 0x8825
MAKE = 0x010F
RED, BLUE = (220, 20, 20), (20, 20, 220)

#: 16 × 8 pixels, red left and blue right, in the arithmetic coding of JPEG, which no browser reads.
ARITHMETIC = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMU"
    "FRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQU"
    "FBQUFBQUFBT/yQARCAAIABADASIAAhEBAxEB/8wACgAQEAUBEBEF/9oADAMBAAIRAxEAPwD/AL2dXm9OhBKU6ZNWaFW5t7ORGfUj"
    "n8D/2Q=="
)


def _halves(mode: str = "RGB") -> Image.Image:
    """Wide, red left and blue right: every turning and mirroring shows."""
    image = Image.new("RGB", (64, 32), RED)
    image.paste(BLUE, (32, 0, 64, 32))
    return image.convert(mode)


def _file(image: Image.Image, fmt: str, **more: Any) -> bytes:
    out = io.BytesIO()
    image.save(out, fmt, **more)
    return out.getvalue()


def _exif(orientation: int | None = None) -> Image.Exif:
    exif = Image.Exif()
    exif[MAKE] = "Kamera"
    if orientation is not None:
        exif[ORIENTATION] = orientation
    exif.get_ifd(GPS)[1] = "N"
    exif.get_ifd(GPS)[2] = (52.0, 31.0, 12.0)
    return exif


@lru_cache
def _profile() -> bytes:
    """Made once: it carries the second it was made in."""
    return ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()


def _upload(client: TestClient, data: bytes) -> str:
    answer = client.post("/api/images", content=data, headers={"X-File-Name": "bild"})
    assert answer.status_code == 201, answer.text
    return answer.json()["id"]


def _drawn(data: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(data))
    image.load()
    return image


def _near(pixel: Any, wanted: tuple[int, ...], by: int = 12) -> bool:
    return all(abs(a - b) <= by for a, b in zip(pixel, wanted, strict=False))


PLAIN = {
    "jpg": lambda: _file(_halves(), "JPEG", quality=90),
    "jpg, progressive": lambda: _file(_halves(), "JPEG", progressive=True),
    "jpg, grey": lambda: _file(_halves("L"), "JPEG"),
    "jpg, upright by its own word": lambda: _file(_halves(), "JPEG", exif=_exif(1)),
    "jpg, camera without a word on turning": lambda: _file(_halves(), "JPEG", exif=_exif()),
    "jpg, a turning that does not exist": lambda: _file(_halves(), "JPEG", exif=_exif(9)),
    "png": lambda: _file(_halves(), "PNG"),
    "png, see-through": lambda: _file(_halves("RGBA"), "PNG"),
    "png, few colours": lambda: _file(_halves().quantize(4), "PNG"),
    "png, black and white": lambda: _file(_halves("1"), "PNG"),
    "png, 16 bits": lambda: _file(Image.new("I;16", (64, 32), 30000), "PNG"),
    "webp": lambda: _file(_halves(), "WEBP"),
}


@pytest.mark.parametrize("name", PLAIN)
def test_an_image_a_browser_draws_right_is_exported_as_it_came(client: TestClient, operator: Account,
                                                              name: str) -> None:
    data = PLAIN[name]()
    image_id = _upload(client, data)
    with SessionLocal() as db:
        row = db.get(DesignImage, image_id)
        assert row is not None and row.full is None and row.full_type == ""
        assert images.variant(db, image_id, "full") == (data, images.TYPES[row.kind])
        assert (row.width, row.height) == (64, 32)


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
@pytest.mark.parametrize("orientation", range(2, 9))
def test_a_turned_photo_gets_an_upright_version(client: TestClient, operator: Account, orientation: int,
                                                fmt: str) -> None:
    image_id = _upload(client, _file(_halves(), fmt, exif=_exif(orientation)))
    with SessionLocal() as db:
        row = db.get(DesignImage, image_id)
        assert row is not None and row.full
        full, _ = images.variant(db, image_id, "full")
        assert full == row.full
        size = (32, 64) if orientation >= 5 else (64, 32)
        assert (row.width, row.height) == size
    upright = _drawn(full)
    assert upright.size == size
    # Upright in its pixels: a word on turning left in the file would turn it once more.
    assert ORIENTATION not in upright.getexif()
    first = {2: BLUE, 3: BLUE, 4: RED, 5: RED, 6: RED, 7: BLUE, 8: BLUE}[orientation]
    assert _near(upright.convert("RGB").getpixel((6, 6)), first)
    display = _drawn(client.get(f"/api/images/{image_id}/display").content)
    assert display.size == size and _near(display.convert("RGB").getpixel((6, 6)), first)


def test_heic_gets_a_version_browsers_draw(client: TestClient, operator: Account) -> None:
    image_id = _upload(client, _file(_halves(), "HEIF"))
    with SessionLocal() as db:
        full, media = images.variant(db, image_id, "full")
    assert media == "image/jpeg" and _drawn(full).format == "JPEG" and _drawn(full).size == (64, 32)


def test_print_colours_are_exported_as_the_workbench_shows_them(client: TestClient, operator: Account) -> None:
    image_id = _upload(client, _file(Image.new("CMYK", (64, 32), (0, 200, 150, 20)), "JPEG"))
    with SessionLocal() as db:
        full, media = images.variant(db, image_id, "full")
    assert media == "image/jpeg" and _drawn(full).mode == "RGB"
    shown = _drawn(client.get(f"/api/images/{image_id}/display").content).convert("RGB")
    assert _near(_drawn(full).getpixel((6, 6)), shown.getpixel((6, 6)))


def test_a_jpeg_no_browser_reads_gets_a_version_of_its_own(client: TestClient, operator: Account) -> None:
    image_id = _upload(client, ARITHMETIC)
    with SessionLocal() as db:
        full, media = images.variant(db, image_id, "full")
    assert media == "image/jpeg" and image_metadata.jpeg_frame(full) in (0xC0, 0xC1, 0xC2)
    assert _near(_drawn(full).getpixel((2, 4)), RED)


def test_a_grey_image_of_16_bits_is_not_washed_out(client: TestClient, operator: Account) -> None:
    image_id = _upload(client, _file(Image.new("I;16", (64, 32), 30000), "PNG"))
    for which in ("display", "thumb"):
        shown = _drawn(client.get(f"/api/images/{image_id}/{which}").content).convert("RGB")
        assert _near(shown.getpixel((6, 6)), (117, 117, 117), 3)


def test_every_version_keeps_the_colour_profile(client: TestClient, operator: Account) -> None:
    profile = _profile()
    straight = _upload(client, _file(_halves(), "JPEG", icc_profile=profile))
    turned = _upload(client, _file(_halves(), "JPEG", icc_profile=profile, exif=_exif(6)))
    for image_id in (straight, turned):
        for which in ("full", "display", "thumb"):
            shown = _drawn(client.get(f"/api/images/{image_id}/{which}").content)
            assert shown.info.get("icc_profile") == profile, (image_id == turned, which)


def test_the_profile_of_other_colours_is_not_kept(client: TestClient, operator: Account) -> None:
    """Pixels turned into RGB no longer fit the profile of a printer."""
    profile = bytearray(_profile())
    profile[16:20] = b"CMYK"
    image_id = _upload(client, _file(Image.new("CMYK", (64, 32), (0, 200, 150, 20)), "JPEG",
                                     icc_profile=bytes(profile)))
    for which in ("full", "display", "thumb"):
        assert not _drawn(client.get(f"/api/images/{image_id}/{which}").content).info.get("icc_profile")


# ---- What a guest gets -----------------------------------------------------------------------------------------------


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_a_guest_does_not_learn_where_a_photo_was_taken(client: TestClient, operator: Account, fmt: str) -> None:
    xmp = b"<x:xmpmeta xmlns:x='adobe:ns:meta/'>Ort</x:xmpmeta>"
    more: dict[str, Any] = {} if fmt == "PNG" else {"xmp": xmp}
    data = _file(_halves(), fmt, exif=_exif(1), icc_profile=_profile(), **more)
    image_id = _upload(client, data)
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    opened = client.get(f"/api/designs/{made['id']}").json()
    doc = opened["document"]
    doc["pages"][0]["elements"] = [{"id": "foto", "type": "image", "x": 0, "y": 0, "width": 64, "height": 32,
                                    "image": image_id}]
    saved = client.put(f"/api/designs/{made['id']}/document", json={
        "document": doc, "session": "a" * 16, "base_revision": opened["revision"]})
    assert saved.status_code == 200, saved.text
    shared = client.put(f"/api/sharing/design/{made['id']}/guest-link", json={"expires_on": None})
    token = shared.json()["guest"]["link"]["url"].rsplit("/", 1)[-1]

    assert client.get(f"/api/images/{image_id}/full").content == data
    answer = client.get(f"/api/guest/{token}/images/{image_id}/full")
    assert answer.status_code == 200 and answer.headers["content-type"] == images.TYPES[fmt.lower().replace("jpeg", "jpg")]
    shown = _drawn(answer.content)
    assert not shown.getexif() and "xmp" not in shown.info and b"Kamera" not in answer.content
    # The pixels and their profile are the ones of the file.
    assert shown.format == fmt and shown.tobytes() == _drawn(data).tobytes()
    assert shown.info["icc_profile"] == _profile()


@pytest.mark.parametrize("more", [{}, {"progressive": True}, {"restart_marker_blocks": 1}, {"comment": b"geheim"}])
def test_metadata_leaves_a_jpeg_and_the_pixels_stay(more: dict[str, Any]) -> None:
    data = _file(_halves(), "JPEG", exif=_exif(1), **more)
    # A phone puts a second image behind the first one, with metadata of its own.
    plain = image_metadata.without(data + data)
    assert b"Kamera" not in plain and b"geheim" not in plain and plain.count(b"\xff\xd8\xff") == 1
    assert _drawn(plain).tobytes() == _drawn(data).tobytes()


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_a_file_cut_short_is_refused_or_loses_its_metadata(fmt: str) -> None:
    data = _file(_halves(), fmt, exif=_exif(1))
    for end in range(len(data)):
        try:
            assert b"Kamera" not in image_metadata.without(data[:end])
        except ValueError:
            pass
