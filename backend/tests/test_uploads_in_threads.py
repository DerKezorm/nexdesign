"""Uploads do their heavy part (decoding, reading an archive or a font) outside the event loop: while one is
busy, every other request is still answered."""

from __future__ import annotations

import threading
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Account
from app.services import avatars, brands, images, nexfile


def _brand(client: TestClient) -> str:
    return client.post("/api/brands", json={"name": "Verein"}).json()["id"]


CASES: dict[str, tuple[Any, str, Callable[[TestClient], tuple[str, str]]]] = {
    "image": (images, "make", lambda client: ("POST", "/api/images")),
    "file": (nexfile, "read", lambda client: ("POST", "/api/files/open")),
    "font": (brands, "read_font", lambda client: ("POST", f"/api/brands/{_brand(client)}/fonts")),
    "avatar": (avatars, "make", lambda client: ("PUT", "/api/auth/avatar")),
}


@pytest.mark.parametrize("case", sorted(CASES))
def test_other_requests_are_answered_while_an_upload_works(
    client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch, case: str
) -> None:
    module, name, route = CASES[case]
    method, path = route(client)
    entered = threading.Event()
    gate = threading.Event()
    released: list[bool] = []

    def slow(*args: Any, **kwargs: Any) -> Any:
        entered.set()
        released.append(gate.wait(timeout=3))
        raise images.broken("x")

    monkeypatch.setattr(module, name, slow)
    upload = threading.Thread(target=lambda: client.request(method, path, content=b"some bytes",
                                                            headers={"X-File-Name": "x"}))
    upload.start()
    try:
        assert entered.wait(timeout=5)
        assert client.get("/api/health").status_code == 200
    finally:
        gate.set()
        upload.join(timeout=10)
    # The health check came back while the upload was still waiting, not after the wait ran out.
    assert released == [True]
