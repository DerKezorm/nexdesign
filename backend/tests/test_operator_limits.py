"""For the operator: the health check looks at the database and the data folder; the fixed limits come from the
environment, with the values they always had."""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import __version__
from app.services import storage

BACKEND = Path(__file__).resolve().parents[1]


def test_health_is_ok_when_all_is_well(client: TestClient) -> None:
    assert client.get("/api/health").json() == {"status": "ok", "app": "nexdesign", "version": __version__}


def test_health_says_a_full_data_folder(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(storage, "space", lambda _path: storage.Space(free=10, nearly_full=True, full=True))
    answer = client.get("/api/health")
    assert answer.status_code == 503 and answer.json()["problems"] == ["storage_full"]
    monkeypatch.setattr(storage, "space", lambda _path: storage.Space(free=500 * 1024**2, nearly_full=True,
                                                                       full=False))
    answer = client.get("/api/health")
    assert answer.status_code == 200 and answer.json()["warnings"] == ["storage_nearly_full"]


def test_health_says_a_database_that_does_not_answer(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    from app import db

    class Broken:
        def __enter__(self):
            raise OSError("disk I/O error")

        def __exit__(self, *_args: object) -> None:
            return None

    monkeypatch.setattr(db, "SessionLocal", Broken)
    answer = client.get("/api/health")
    assert answer.status_code == 503 and answer.json()["problems"] == ["database"]


def _limits(**variables: str) -> list[str]:
    code = ("from app.services import images, document, renderer; from app import middleware; "
            "print(images.MAX_BYTES, images.MAX_PIXELS, document.MAX_BYTES, renderer.JOB_SECONDS, "
            "renderer.IDLE_SECONDS, middleware.body_limit('/api/images'))")
    env = {**os.environ, **variables}
    done = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True,
                          check=True, timeout=120)
    return done.stdout.split()


def test_the_limits_come_from_the_environment() -> None:
    mb = 1024 * 1024
    assert _limits() == [str(50 * mb), "120000000", str(8 * mb), "180", "120", str(51 * mb)]
    assert _limits(NEXDESIGN_MAX_IMAGE_MB="80", NEXDESIGN_MAX_IMAGE_MEGAPIXELS="200", NEXDESIGN_MAX_DESIGN_MB="20",
                   NEXDESIGN_RENDER_TIMEOUT_SECONDS="600", NEXDESIGN_RENDER_IDLE_SECONDS="30") == [
        str(80 * mb), "200000000", str(20 * mb), "600", "30", str(81 * mb)]


def test_an_image_up_to_the_limit_passes_the_wall_in_front(client: TestClient, operator: object) -> None:
    # Larger than an ordinary request may be (16 MB), smaller than an image may be: the route decides, not the wall.
    big = b"\xff\xd8\xff" + b"\0" * (17 * 1024 * 1024)
    answer = client.post("/api/images", content=big, headers={"X-File-Name": "gross.jpg"})
    assert answer.json()["detail"]["code"] == "image_broken"
