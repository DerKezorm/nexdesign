"""Round "Bewegung": a page's own duration and the new animation fields are kept like every other field."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Account


def test_page_duration_and_animation_fields_survive_saving_and_copying(client: TestClient,
                                                                    operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Clip", "format_key": "instagram-post"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    animation = {"kind": "slide", "speed": "custom", "seconds": 1.5, "direction": "up", "mode": "both",
                 "reverse": True, "unit": "word", "loop": "pulse", "strength": "strong", "from": 0.5, "until": 4}
    page = doc["pages"][0]
    page["duration"] = 6.5
    page["animation"] = {"kind": "sequence", "speed": "fast"}
    page["transition"] = {"kind": "line", "speed": "normal", "direction": "left"}
    page["elements"] = [{"id": "e1", "type": "shape", "x": 10, "y": 10, "width": 100, "height": 100, "rotation": 0,
                         "opacity": 1, "animation": animation}]
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    saved = client.get(f"/api/designs/{made['id']}").json()["document"]["pages"][0]
    assert saved["duration"] == 6.5
    assert saved["transition"] == {"kind": "line", "speed": "normal", "direction": "left"}
    assert saved["elements"][0]["animation"] == animation
    copy = client.post(f"/api/designs/{made['id']}/copy", json={"name": "Clip (Kopie)"}).json()
    copied = client.get(f"/api/designs/{copy['id']}").json()["document"]["pages"][0]
    assert copied["duration"] == 6.5 and copied["elements"][0]["animation"] == animation
