"""A save lands only on the revision the server has now, also from the window that made it: a save given up while it
stood still and arriving late must not overwrite the newer one sent after it. The answer says which revision there
is and whether this window made it, so the window can go on without a copy."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.models import Account


def _design(client: TestClient) -> tuple[str, dict[str, Any]]:
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    opened = client.get(f"/api/designs/{made['id']}").json()
    return made["id"], opened


def _save(client: TestClient, design: str, doc: dict[str, Any], session: str, base: int, name: str):
    doc["pages"][0]["name"] = name
    return client.put(f"/api/designs/{design}/document", json={"document": doc, "session": session,
                                                               "base_revision": base})


def test_two_saves_of_one_window_on_one_revision_the_second_conflicts(client: TestClient, operator: Account) -> None:
    design, opened = _design(client)
    base = opened["revision"]
    client.post(f"/api/designs/{design}/open", json={"session": "a"})
    newer = _save(client, design, opened["document"], "a", base, "neuer")
    assert newer.status_code == 200
    late = _save(client, design, opened["document"], "a", base, "alt")
    assert late.status_code == 409
    detail = late.json()["detail"]
    assert detail["code"] == "design_changed"
    assert detail["revision"] == newer.json()["revision"]
    assert detail["mine"] is True
    assert client.get(f"/api/designs/{design}").json()["document"]["pages"][0]["name"] == "neuer"


def test_a_conflict_says_when_another_window_saved(client: TestClient, operator: Account) -> None:
    design, opened = _design(client)
    base = opened["revision"]
    client.post(f"/api/designs/{design}/open", json={"session": "a"})
    assert _save(client, design, opened["document"], "a", base, "von a").status_code == 200
    client.post(f"/api/designs/{design}/release", json={"session": "a"})
    client.post(f"/api/designs/{design}/open", json={"session": "b"})
    late = _save(client, design, opened["document"], "b", base, "von b")
    assert late.status_code == 409
    assert late.json()["detail"]["mine"] is False


def test_a_version_brought_back_is_not_this_windows_save(client: TestClient, operator: Account) -> None:
    """A save of this window still on its way from before "Diese Fassung zurückholen" must not go on top of what was
    brought back: the conflict does not call that state the window's own."""
    design, opened = _design(client)
    # A version from another window first, then this window's own saves.
    client.post(f"/api/designs/{design}/open", json={"session": "b"})
    first = _save(client, design, opened["document"], "b", opened["revision"], "eins")
    client.post(f"/api/designs/{design}/release", json={"session": "b"})
    client.post(f"/api/designs/{design}/open", json={"session": "a"})
    second = _save(client, design, opened["document"], "a", first.json()["revision"], "zwei")
    assert second.status_code == 200
    version = client.get(f"/api/designs/{design}/versions").json()["items"][0]["id"]
    brought = client.post(f"/api/designs/{design}/versions/{version}/restore", json={"session": "a"})
    assert brought.status_code == 200
    late = _save(client, design, opened["document"], "a", second.json()["revision"], "alt")
    assert late.status_code == 409
    assert late.json()["detail"]["mine"] is False
    # A save of the window on what it brought back is its own again.
    current = client.get(f"/api/designs/{design}").json()
    assert _save(client, design, current["document"], "a", current["revision"], "drei").status_code == 200
    stale = _save(client, design, current["document"], "a", current["revision"], "vier")
    assert stale.json()["detail"]["mine"] is True
