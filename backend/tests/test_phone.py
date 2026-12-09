"""Phone and installable web app: the server's half, the guest link for "Mehr"."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Account


def _design(client: TestClient) -> str:
    made = client.post("/api/designs", json={"name": "Einladung", "format_key": "flyer-a5"})
    assert made.status_code == 201, made.text
    return made.json()["id"]


def test_the_design_says_whether_it_has_a_guest_link(client: TestClient, operator: Account) -> None:
    design = _design(client)
    assert client.get(f"/api/designs/{design}").json()["guest_link"] is False
    assert client.put(f"/api/sharing/design/{design}/guest-link", json={"expires_on": None}).status_code == 200
    assert client.get(f"/api/designs/{design}").json()["guest_link"] is True
    assert client.delete(f"/api/sharing/design/{design}/guest-link").status_code == 200
    assert client.get(f"/api/designs/{design}").json()["guest_link"] is False

