"""A design from a template through the API: the key is checked before the body (up to 70 MB) is read and parsed."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Account
from tests.test_programs import SOMMERFEST, _key


def test_without_a_key_the_body_is_not_read(client: TestClient, operator: Account) -> None:
    answer = client.post("/api/v1/designs", content=b"{" * 4096, headers={"Content-Type": "application/json"})
    # Not 422 for a body that does not parse: nobody without a key gets that far.
    assert answer.status_code == 401
    assert client.post("/api/v1/designs", content=b"not json",
                       headers={"Authorization": "Bearer ds_api_wrong"}).status_code == 401


def test_with_a_key_a_body_that_does_not_parse_is_still_refused(client: TestClient, operator: Account) -> None:
    key = _key(client, right="write")
    answer = client.post("/api/v1/designs", content=b"not json", headers={"Authorization": f"Bearer {key}",
                                                                          "Content-Type": "application/json"})
    assert answer.status_code == 422


def test_with_a_key_the_design_is_made(client: TestClient, operator: Account) -> None:
    key = _key(client, right="write")
    answer = client.post("/api/v1/designs", json={"template_id": SOMMERFEST, "name": "Rückblick"},
                         headers={"Authorization": f"Bearer {key}", "Idempotency-Key": "eins"})
    assert answer.status_code == 201, answer.text
    again = client.post("/api/v1/designs", json={"template_id": SOMMERFEST, "name": "Rückblick"},
                        headers={"Authorization": f"Bearer {key}", "Idempotency-Key": "eins"})
    assert again.json()["id"] == answer.json()["id"]
    assert client.get(f"/api/designs/{answer.json()['id']}").json()["name"] == "Rückblick"
