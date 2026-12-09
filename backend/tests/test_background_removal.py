"""Removing backgrounds: the work happens in the browser; the server keeps the cut-out out of "Meine Bilder",
serves the tool's files for a long time and lets only the tool's worker build functions from text."""

from __future__ import annotations

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.main import _mount_frontend
from app.middleware import CSP, WORKER_CSP, WORKER_PATH
from app.models import Account


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGBA", (40, 30), (255, 0, 0, 128)).save(out, "PNG")
    return out.getvalue()


def test_the_cut_out_stays_out_of_my_images(client: TestClient, operator: Account) -> None:
    shown = client.post("/api/images", content=_png(), headers={"X-File-Name": "Hund.png"})
    cut = client.post("/api/images", params={"hidden": "true"}, content=_png(),
                      headers={"X-File-Name": "Hund%20(freigestellt).png"})
    assert shown.status_code == 201 and cut.status_code == 201
    listed = client.get("/api/images").json()
    assert [item["id"] for item in listed["items"]] == [shown.json()["id"]]
    # Designs draw it all the same.
    assert client.get(f"/api/images/{cut.json()['id']}/full").status_code == 200


def test_the_page_stays_strict_and_only_the_worker_may_eval(client: TestClient) -> None:
    page = client.get("/api/health")
    policy = page.headers["content-security-policy"]
    assert "'unsafe-eval'" not in policy and policy == CSP.decode()
    assert "connect-src 'self' blob:" in policy and "'wasm-unsafe-eval'" in policy
    assert WORKER_PATH.match("/assets/worker-wSrPuT34.js")
    assert not WORKER_PATH.match("/assets/index-wSrPuT34.js") and not WORKER_PATH.match("/assets/worker-x.js/../a.js")
    assert b"'unsafe-eval'" in WORKER_CSP and b"connect-src 'self' blob:" in WORKER_CSP


def test_the_tool_is_served_with_a_long_life(tmp_path: Path) -> None:
    from fastapi import FastAPI

    dist = tmp_path / "dist"
    (dist / "bgtool" / "1.7.0").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html>", encoding="utf-8")
    (dist / "bgtool" / "1.7.0" / "resources.json").write_text("{}", encoding="utf-8")
    (dist / "other.txt").write_text("x", encoding="utf-8")
    target = FastAPI()
    _mount_frontend(target, dist)
    with TestClient(target) as plain:
        tool = plain.get("/bgtool/1.7.0/resources.json")
        assert tool.status_code == 200 and "immutable" in tool.headers["cache-control"]
        assert "immutable" not in plain.get("/other.txt").headers.get("cache-control", "")
