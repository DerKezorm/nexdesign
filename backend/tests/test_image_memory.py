"""Many images asked for at once take the memory of a few: a gallery asks for all the thumbnails it shows together, and
the first time each is made from a photo."""

from __future__ import annotations

import io
import threading
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import pytest
from PIL import Image

from app.services import builtin, images, mockups, nexfile

ASKING = 16


def _png(width: int = 40, height: int = 30) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (width, height), (200, 30, 30)).save(out, "PNG")
    return out.getvalue()


class _Watched:
    """A function that notes how many calls run at the same time and in which threads."""

    def __init__(self, real: Callable[..., Any]) -> None:
        self.real, self.lock = real, threading.Lock()
        self.calls = self.running = self.most = 0
        self.threads: set[int] = set()

    def __call__(self, *args: Any, **kwargs: Any) -> Any:
        with self.lock:
            self.calls += 1
            self.running += 1
            self.most = max(self.most, self.running)
            self.threads.add(threading.get_ident())
        try:
            time.sleep(0.01)
            return self.real(*args, **kwargs)
        finally:
            with self.lock:
                self.running -= 1


def _together(work: Callable[[int], Any]) -> list[Any]:
    """``work`` by many threads that all start at the same moment."""
    start = threading.Barrier(ASKING)

    def one(index: int) -> Any:
        start.wait()
        return work(index)

    with ThreadPoolExecutor(ASKING) as pool:
        return list(pool.map(one, range(ASKING)))


def test_only_a_few_images_are_decoded_at_once(monkeypatch: pytest.MonkeyPatch) -> None:
    watched = _Watched(images._raster)
    monkeypatch.setattr(images, "_raster", watched)
    data = _png()
    made = _together(lambda index: images.make(1, f"{index}.png", data))
    assert watched.calls == ASKING and 1 <= watched.most <= images.AT_ONCE
    # Always in the same few threads: the C library keeps the memory a thread gave back for that thread, so work
    # spread over all the threads of the server would hold many times what it uses.
    assert len(watched.threads) <= images.AT_ONCE
    assert [row.name for row in made] == [f"{index}.png" for index in range(ASKING)]
    assert all((row.width, row.height) == (40, 30) and row.thumb for row in made)


def test_large_images_are_decoded_one_after_the_other(monkeypatch: pytest.MonkeyPatch) -> None:
    watched = _Watched(images._raster)
    monkeypatch.setattr(images, "_raster", watched)
    monkeypatch.setattr(images, "LARGE_PIXELS", 40 * 30 - 1)
    data = _png()
    _together(lambda index: images.make(1, f"{index}.png", data))
    assert watched.calls == ASKING and watched.most == 1


def test_a_broken_image_is_refused_and_the_next_one_is_made() -> None:
    from fastapi import HTTPException

    for _ in range(images.AT_ONCE + 1):
        with pytest.raises(HTTPException) as refused:
            images.make(1, "kaputt.png", _png()[:40])
        assert refused.value.detail["code"] == "image_broken"
    assert images.make(1, "heil.png", _png()).thumb


def test_photos_of_templates_in_full_size_are_not_kept() -> None:
    image_id = builtin.image_ids()[0]
    images._shipped_bytes.cache_clear()
    for which in ("original", "full"):
        assert images.variant(None, image_id, which)[0]  # type: ignore[arg-type]  # a built-in one reads no database
    assert images._shipped_bytes.cache_info().currsize == 0
    images.variant(None, image_id, "display")  # type: ignore[arg-type]
    assert images._shipped_bytes.cache_info().currsize == 1


def test_making_the_versions_needs_no_second_copy_of_the_picture(monkeypatch: pytest.MonkeyPatch) -> None:
    """A copy of a photo in full size takes as much again, for a large one several hundred MB."""
    exif = Image.Exif()
    exif[0x0112] = 6  # lies on its side
    out = io.BytesIO()
    Image.new("RGB", (3000, 2000), (200, 30, 30)).save(out, "JPEG", exif=exif.tobytes())

    def copied(_self: Image.Image) -> Image.Image:
        raise AssertionError("copied in full size")

    monkeypatch.setattr(Image.Image, "copy", copied)
    row = images.make(1, "quer.jpg", out.getvalue())
    assert (row.width, row.height) == (2000, 3000)
    with Image.open(io.BytesIO(row.display or b"")) as display, Image.open(io.BytesIO(row.thumb or b"")) as thumb:
        assert display.size == (1365, 2048) and thumb.size == (213, 320)


def test_the_built_in_templates_are_read_once_however_many_ask_first(monkeypatch: pytest.MonkeyPatch) -> None:
    files = sorted(builtin.FOLDER.glob(f"*{nexfile.SUFFIX}"))[:3]

    class Folder:
        def is_dir(self) -> bool:
            return True

        def glob(self, _pattern: str) -> list[Any]:
            return files

    watched = _Watched(nexfile.read)
    monkeypatch.setattr(builtin, "FOLDER", Folder())
    monkeypatch.setattr(nexfile, "read", watched)
    builtin.reset()
    try:
        found = _together(lambda index: builtin.all_builtin() if index % 2 else builtin.image_ids())
        assert watched.calls == len(files)
        assert all(len(item) == len(files) for item in found[1::2])
    finally:
        builtin.reset()


def test_the_mockup_scenes_are_read_once_however_many_ask_first(monkeypatch: pytest.MonkeyPatch) -> None:
    watched = _Watched(mockups._image_id)
    monkeypatch.setattr(mockups, "_image_id", watched)
    mockups.reset()
    try:
        _together(lambda index: mockups.listing() if index % 2 else mockups.image_ids())
        assert watched.calls == len(mockups.image_ids())
    finally:
        mockups.reset()
