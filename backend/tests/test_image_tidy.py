"""Full versions of images stored before the export drew the files themselves: the ones nobody needs go, once."""

from __future__ import annotations

import asyncio
import io
from typing import Any

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageCms
from sqlalchemy import event, select, update
from sqlalchemy.exc import OperationalError

from app.db import SessionLocal, engine
from app.models import Account
from app.models_media import DesignImage
from app.services import image_tidy, images, settings_service

OLD = b"\xff\xd8\xff a version of before"
OLD_SMALL = b"RIFF a smaller one of before"


def _file(fmt: str, mode: str = "RGB", turned: int | None = None, **more: Any) -> bytes:
    out = io.BytesIO()
    if turned is not None:
        exif = Image.Exif()
        exif[0x0112] = turned
        more["exif"] = exif
    Image.new(mode, (64, 32), {"RGB": (200, 30, 30), "I;16": 30000, "CMYK": (0, 200, 150, 20)}[mode]).save(
        out, fmt, **more)
    return out.getvalue()


def _profile() -> bytes:
    return ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()


def _stored_before(client: TestClient, data: bytes) -> str:
    """An image as an earlier version kept it: with a full version, whatever it is."""
    made = client.post("/api/images", content=data, headers={"X-File-Name": "bild"})
    assert made.status_code == 201, made.text
    with SessionLocal() as db:
        db.execute(update(DesignImage).where(DesignImage.id == made.json()["id"])
                   .values(full=OLD, full_type="image/jpeg", display=OLD_SMALL, thumb=OLD_SMALL))
        db.commit()
    return made.json()["id"]


def _kept(image_id: str) -> tuple[bytes | None, str, bytes | None, bytes | None, bytes]:
    with SessionLocal() as db:
        return tuple(db.execute(select(DesignImage.full, DesignImage.full_type, DesignImage.display,  # type: ignore
                                       DesignImage.thumb, DesignImage.original)
                                .where(DesignImage.id == image_id)).one())


def _run(stop: asyncio.Event | None = None) -> int:
    return asyncio.run(image_tidy.run(stop or asyncio.Event()))


def _tidied() -> bool:
    with SessionLocal() as db:
        return bool(settings_service.get(db, image_tidy.DONE))


@pytest.mark.parametrize("fmt", ["JPEG", "PNG", "WEBP"])
def test_a_version_nobody_needs_goes_and_the_file_stays(client: TestClient, operator: Account, fmt: str) -> None:
    data = _file(fmt)
    image_id = _stored_before(client, data)
    assert _run() == 1
    assert _kept(image_id) == (None, "", OLD_SMALL, OLD_SMALL, data)
    assert client.get(f"/api/images/{image_id}/full").content == data
    assert _tidied()


@pytest.mark.parametrize("data", [_file("JPEG", turned=6), _file("PNG", turned=3), _file("JPEG", "CMYK"),
                                  _file("HEIF"), _file("JPEG", turned=8, icc_profile=_profile())],
                         ids=["turned jpg", "turned png", "print colours", "heic", "turned with a profile"])
def test_a_version_an_export_needs_stays(client: TestClient, operator: Account, data: bytes) -> None:
    image_id = _stored_before(client, data)
    assert _run() == 0
    assert _kept(image_id) == (OLD, "image/jpeg", OLD_SMALL, OLD_SMALL, data)
    assert _tidied()


def test_a_drawing_stays(client: TestClient, operator: Account) -> None:
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="5" height="5"/></svg>'
    image_id = client.post("/api/images", content=svg, headers={"X-File-Name": "a.svg"}).json()["id"]
    before = _kept(image_id)
    assert before[0] and _run() == 0 and _kept(image_id) == before


@pytest.mark.parametrize("data", [_file("JPEG", icc_profile=_profile()), _file("PNG", "I;16")],
                         ids=["colour profile", "16 bits"])
def test_smaller_versions_that_looked_different_are_made_again(client: TestClient, operator: Account,
                                                               data: bytes) -> None:
    image_id = _stored_before(client, data)
    assert _run() == 1
    assert _kept(image_id)[:4] == (None, "", None, None)
    for which in ("display", "thumb"):
        answer = client.get(f"/api/images/{image_id}/{which}")
        assert answer.status_code == 200 and Image.open(io.BytesIO(answer.content)).format == "WEBP"
    assert _kept(image_id)[0] is None


def test_versions_left_out_of_a_backup_come_back_together(client: TestClient, operator: Account) -> None:
    """A turned photo: its full version is made with the smaller ones, so all show the same colours."""
    image_id = _stored_before(client, _file("JPEG", turned=6, icc_profile=_profile()))
    with SessionLocal() as db:
        db.execute(update(DesignImage).where(DesignImage.id == image_id).values(display=None, thumb=None))
        db.commit()
    assert client.get(f"/api/images/{image_id}/display").status_code == 200
    full, media, *_ = _kept(image_id)
    assert full and full != OLD and media == "image/jpeg"
    shown = Image.open(io.BytesIO(full))
    assert shown.size == (32, 64) and shown.info["icc_profile"][16:20] == b"RGB "


def test_it_runs_once(client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    _stored_before(client, _file("JPEG", turned=6))
    assert _run() == 0 and _tidied()

    def looked(*_args: Any) -> int:
        raise AssertionError("looked at an image again")

    monkeypatch.setattr(images, "drop_spare", looked)
    assert _run() == 0


def test_a_server_stopped_in_between_goes_on_at_the_next_start(client: TestClient, operator: Account,
                                                              monkeypatch: pytest.MonkeyPatch) -> None:
    made = [_stored_before(client, _file("PNG")) for _ in range(3)]
    stop = asyncio.Event()
    real = images.drop_spare

    def one_then_stop(db: Any, image_id: str) -> int:
        stop.set()
        return real(db, image_id)

    monkeypatch.setattr(images, "drop_spare", one_then_stop)
    assert _run(stop) == 1 and not _tidied()
    assert sum(_kept(image_id)[0] is not None for image_id in made) == 2
    monkeypatch.setattr(images, "drop_spare", real)
    assert _run() == 2 and _tidied()


def test_an_image_that_does_not_open_keeps_its_version_and_the_others_go(client: TestClient,
                                                                        operator: Account) -> None:
    broken, whole = (_stored_before(client, _file("PNG")) for _ in range(2))
    with SessionLocal() as db:
        db.execute(update(DesignImage).where(DesignImage.id == broken).values(original=b"nothing"))
        db.commit()
    assert _run() == 1 and _tidied()
    assert _kept(broken)[0] == OLD and _kept(whole)[0] is None


def test_a_database_that_refuses_is_tried_again(client: TestClient, operator: Account) -> None:
    image_id = _stored_before(client, _file("PNG"))

    def refuse(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        if statement.startswith("UPDATE design_images"):
            raise OperationalError(statement, {}, Exception("database or disk is full"))

    event.listen(engine, "before_cursor_execute", refuse)
    try:
        with pytest.raises(OperationalError):
            _run()
    finally:
        event.remove(engine, "before_cursor_execute", refuse)
    assert _kept(image_id)[0] == OLD and not _tidied()
    assert _run() == 1


def test_each_image_is_a_short_transaction_of_its_own(client: TestClient, operator: Account) -> None:
    for _ in range(3):
        _stored_before(client, _file("PNG"))
    writes_per_commit: list[int] = [0]

    def seen(_conn: Any, _cursor: Any, statement: str, *_args: Any) -> None:
        writes_per_commit[-1] += statement.startswith("UPDATE design_images")

    def committed(_conn: Any) -> None:
        writes_per_commit.append(0)

    event.listen(engine, "before_cursor_execute", seen)
    event.listen(engine, "commit", committed)
    try:
        assert _run() == 3
    finally:
        event.remove(engine, "before_cursor_execute", seen)
        event.remove(engine, "commit", committed)
    assert sum(writes_per_commit) == 3 and max(writes_per_commit) == 1
