"""The server's browser after a job that ran out of time, with many jobs at once, and the folder of kept pictures.
No browser is started: the page is a stand-in."""

from __future__ import annotations

import asyncio
import os
import threading
import time
from pathlib import Path
from typing import Any

import pytest

from app.config import get_settings
from app.services import renderer


@pytest.fixture
def stand_in(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    """A browser whose page is a plain object; ``stops`` counts how often it was ended."""
    stops: list[str] = []

    async def page(self: Any) -> Any:
        return object()

    async def stop(self: Any) -> None:
        stops.append("stop")

    monkeypatch.setattr(renderer, "available", lambda: True)
    monkeypatch.setattr(renderer._Browser, "_page", page)
    monkeypatch.setattr(renderer._Browser, "_stop", stop)
    monkeypatch.setattr(renderer, "_browser", None)
    return stops


def test_a_job_out_of_time_ends_the_page(stand_in: list[str], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(renderer, "JOB_SECONDS", 0.3)

    async def forever(page: Any) -> Any:
        await asyncio.sleep(60)

    with pytest.raises(renderer.RenderError):
        renderer._job(forever)
    deadline = time.monotonic() + 5
    while not stand_in and time.monotonic() < deadline:
        time.sleep(0.02)
    # The page that was still drawing is gone; the next job gets a fresh one instead of waiting behind it.
    assert stand_in == ["stop"]

    async def quick(page: Any) -> str:
        return "drawn"

    assert renderer._job(quick) == "drawn"


def test_a_job_beyond_the_queue_is_refused_at_once(stand_in: list[str], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(renderer, "_queue", threading.BoundedSemaphore(1))
    renderer._queue.acquire()  # one job draws already

    async def quick(page: Any) -> str:
        return "drawn"

    started = time.monotonic()
    with pytest.raises(renderer.RenderError) as refused:
        renderer._job(quick)
    assert time.monotonic() - started < 1
    # A full queue answers with a code of its own, so the page can say "busy" instead of "broken".
    busy = renderer.failed(refused.value)
    assert (busy.status_code, busy.detail["code"]) == (503, "render_busy")
    assert renderer.failed(renderer.RenderError("it broke")).detail["code"] == "render_failed"
    renderer._queue.release()
    assert renderer._job(quick) == "drawn"


def _picture(folder: Path, name: str, size: int, age_days: float) -> Path:
    path = folder / name
    path.write_bytes(b"x" * size)
    moment = time.time() - age_days * 86400
    os.utime(path, (moment, moment))
    return path


def test_the_kept_pictures_stay_small(monkeypatch: pytest.MonkeyPatch) -> None:
    folder = get_settings().data_dir / "renders"
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.iterdir():
        if old.is_file():  # exported downloads keep a folder of their own here
            old.unlink()
    monkeypatch.setattr(renderer, "KEEP_BYTES", 2500)
    stale = _picture(folder, "a-1-x.jpg", 100, renderer.KEEP_DAYS + 1)
    oldest = _picture(folder, "b-1-x.jpg", 1000, 3)
    older = _picture(folder, "c-1-x.jpg", 1000, 2)
    newest = _picture(folder, "d-1-x.jpg", 1000, 1)
    half = _picture(folder, "d-1-x.jpg.abc.part", 10, 1)
    assert renderer.prune() == 3
    assert not stale.exists() and not oldest.exists() and not half.exists()
    assert older.exists() and newest.exists()


def test_two_requests_for_one_picture(monkeypatch: pytest.MonkeyPatch) -> None:
    folder = get_settings().data_dir / "renders"
    together = threading.Barrier(4, timeout=5)

    def picture(doc: Any, width: int, page: int = 0) -> bytes:
        together.wait()
        return b"\xff\xd8" + b"j" * 200_000

    monkeypatch.setattr(renderer, "picture", picture)
    problems: list[BaseException] = []

    def ask() -> None:
        try:
            assert renderer.kept_picture("design1", 3, {}, 400).startswith(b"\xff\xd8")
        except BaseException as exc:  # noqa: BLE001
            problems.append(exc)

    for _round in range(5):
        for old in folder.glob("design1-*"):
            old.unlink()
        threads = [threading.Thread(target=ask) for _ in range(4)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)
    assert problems == []
    assert [path.name for path in folder.glob("design1-*")] == [path.name for path in folder.glob("design1-*.jpg")]
