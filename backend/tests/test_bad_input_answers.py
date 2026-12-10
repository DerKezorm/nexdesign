"""Odd input gets an answer that says what is wrong, never "went wrong on the server": an SVG with a size that is no
number, a document of no width, a copy in a format of its own, two clicks on the star at once."""

from __future__ import annotations

import copy
import threading
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.models import Account
from app.services import favorites
from tests.conftest import TAB


@pytest.fixture
def browser(client: TestClient, operator: Account) -> Iterator[TestClient]:
    """The signed-in client, answering a server error as 500 instead of raising it in the test."""
    with TestClient(app, base_url="http://testserver", headers=TAB, raise_server_exceptions=False) as other:
        other.cookies = client.cookies
        yield other


def _design(browser: TestClient) -> tuple[str, dict[str, Any]]:
    made = browser.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    return made["id"], browser.get(f"/api/designs/{made['id']}").json()["document"]


def test_an_svg_size_that_is_no_number(browser: TestClient) -> None:
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" width="1.2.3" height="10"><rect width="1" height="1"/></svg>'
    answer = browser.post("/api/images", content=svg, headers={"X-File-Name": "logo.svg"})
    assert answer.status_code == 201, answer.text
    assert (answer.json()["width"], answer.json()["height"]) == (512, 10)


def test_a_document_of_no_width_is_not_valid(browser: TestClient) -> None:
    design, doc = _design(browser)
    flat = copy.deepcopy(doc)
    flat["format"]["width"] = 0
    answer = browser.post(f"/api/designs/{design}/adapt", json={"document": flat, "format_key": "a4"})
    assert answer.status_code == 422 and answer.json()["detail"]["code"] == "invalid_document"
    copied = browser.post(f"/api/designs/{design}/copy", json={"name": "Kopie", "document": flat})
    assert copied.status_code == 422


def test_a_copy_of_the_workbench_keeps_a_format_it_really_has(browser: TestClient) -> None:
    design, doc = _design(browser)
    own = copy.deepcopy(doc)
    own["format"] = {"key": "a4", "width": 7000, "height": 5000, "unit": "px"}
    made = browser.post(f"/api/designs/{design}/copy", json={"name": "Kopie", "document": own}).json()
    # Not "A4" with another size: an own size, as a save would have made it.
    assert (made["format_key"], made["width"], made["height"]) == ("", 7000, 5000)


def test_two_clicks_on_the_star_at_once(browser: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    design, _doc = _design(browser)
    real_reach = favorites._reach
    both = threading.Barrier(2, timeout=5)

    def reach(*args: Any) -> None:
        real_reach(*args)
        both.wait()

    monkeypatch.setattr(favorites, "_reach", reach)
    answers: list[int] = []

    def click() -> None:
        answers.append(browser.put(f"/api/favorites/design/{design}", json={"favorite": True}).status_code)

    clicks = [threading.Thread(target=click) for _ in range(2)]
    for thread in clicks:
        thread.start()
    for thread in clicks:
        thread.join(timeout=30)
    assert answers == [200, 200]
    listed = browser.get("/api/designs", params={"favorites": "true"}).json()["items"]
    assert [item["id"] for item in listed] == [design]
