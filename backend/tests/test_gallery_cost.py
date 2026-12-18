"""The gallery with a thousand built-in templates: filtered first, only the page shown reads documents and makes
previews; the photos of the templates stay in their files until asked for."""

from __future__ import annotations

import tracemalloc
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.models import Account
from app.services import builtin, document, images


def test_only_the_page_shown_is_prepared(client: TestClient, operator: Account,
                                         monkeypatch: pytest.MonkeyPatch) -> None:
    builtin.all_builtin()
    made: list[int] = []
    real = document.preview

    def counted(doc):
        made.append(1)
        return real(doc)

    monkeypatch.setattr(document, "preview", counted)
    page = client.get("/api/templates", params={"limit": 12, "offset": 24}).json()
    assert len(page["items"]) == 12 and page["total"] >= 100
    assert len(made) == 12
    # The page is the same slice of the same order as without a limit.
    whole = client.get("/api/templates", params={"limit": 200}).json()["items"]
    assert [item["id"] for item in page["items"]] == [item["id"] for item in whole[24:36]]
    assert page["items"][0]["preview"] == whole[24]["preview"]


def test_the_built_in_templates_keep_no_photos_in_memory() -> None:
    builtin.reset()
    tracemalloc.start()
    try:
        items = builtin.all_builtin()
        held = tracemalloc.get_traced_memory()[0]
    finally:
        tracemalloc.stop()
    photos = sum(len(builtin.by_id(item.id).images) for item in items)
    assert photos > 100
    # What stays is the documents and where each photo lies, so the memory grows with the documents' text and not
    # with the photos, which alone are several times as large.
    text = 0
    for path in builtin.FOLDER.glob("*.nexdesign"):
        with zipfile.ZipFile(path) as packed:
            text += packed.getinfo("document.json").file_size
    shipped = sum(path.stat().st_size for path in builtin.FOLDER.glob("*.nexdesign"))
    assert held < 3 * text < shipped
    found = builtin.image(builtin.image_ids()[0])
    assert found is not None and images.kind_of(found[0][:4096]) is not None
