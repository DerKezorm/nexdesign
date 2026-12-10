"""Saving from the workbench always names the window and the revision it started from, and the server checks both
in one step with the write: two windows never both save on the same state."""

from __future__ import annotations

import threading
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.models import Account
from app.services import document


def _design(client: TestClient) -> tuple[str, dict[str, Any]]:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    return made["id"], client.get(f"/api/designs/{made['id']}").json()


def test_a_save_without_window_or_revision_is_refused(client: TestClient, operator: Account) -> None:
    design, opened = _design(client)
    path = f"/api/designs/{design}/document"
    assert client.put(path, json={"document": opened["document"]}).status_code == 422
    assert client.put(path, json={"document": opened["document"], "session": "a"}).status_code == 422
    assert client.put(path, json={"document": opened["document"], "base_revision": opened["revision"]}).status_code \
        == 422
    assert client.put(path, json={"document": opened["document"], "session": "a",
                                  "base_revision": opened["revision"]}).status_code == 200


def test_two_windows_saving_at_once_do_not_both_win(
    client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch
) -> None:
    design, opened = _design(client)
    real_check = document.check
    inside = threading.Event()
    go_on = threading.Event()
    calls: list[int] = []

    def slow_check(doc: Any) -> Any:
        calls.append(1)
        if len(calls) == 1:
            # The first window is past its checks and about to write; it waits here.
            inside.set()
            go_on.wait(timeout=10)
        return real_check(doc)

    monkeypatch.setattr(document, "check", slow_check)
    answers: dict[str, int] = {}

    def save(window: str) -> None:
        doc = {**opened["document"], "pages": [{**opened["document"]["pages"][0], "name": window}]}
        answer = client.put(f"/api/designs/{design}/document",
                            json={"document": doc, "session": window, "base_revision": opened["revision"]})
        answers[window] = answer.status_code

    first = threading.Thread(target=save, args=("a",))
    first.start()
    assert inside.wait(timeout=10)
    second = threading.Thread(target=save, args=("b",))
    second.start()
    time.sleep(0.5)
    go_on.set()
    first.join(timeout=30)
    second.join(timeout=30)
    # The first window saved and holds the lock; the second waited for it and was then told so.
    assert answers == {"a": 200, "b": 423}
    assert client.get(f"/api/designs/{design}").json()["document"]["pages"][0]["name"] == "a"
