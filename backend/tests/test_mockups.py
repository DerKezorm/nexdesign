"""Photo mockups: the scenes the server ships, their photos and layers, and who reaches them."""

from __future__ import annotations

import io

from fastapi.testclient import TestClient
from PIL import Image

from app.models import Account
from app.services import mockups
from tests.conftest import save


def test_the_scenes_are_listed_with_an_element_ready_to_place(client: TestClient, account: Account) -> None:
    listing = client.get("/api/mockups").json()
    assert listing["groups"] == ["devices", "print", "drinkware", "fabric", "packaging"]
    keys = [scene["key"] for scene in listing["scenes"]]
    assert {"phone-hand-1", "poster-wall-1"} <= set(keys)
    phone = next(scene for scene in listing["scenes"] if scene["key"] == "phone-hand-1")
    assert phone["group"] == "devices" and phone["name"]["de"] and phone["name"]["en"]
    assert phone["origin"]["license"] == "CC0 1.0"
    element = phone["element"]
    assert element["type"] == "mockup" and element["lighting"] is True and element["pixels"][0] > 1000
    surface = element["surfaces"][0]
    assert len(surface["quad"]) == 4 and all(0 <= value <= 1 for corner in surface["quad"] for value in corner)
    assert surface["content"] is None and surface["shade"] and surface["light"]
    # The photo, the layer in front and the surface's light and shade are all served.
    for image_id in (element["photo"], element["front"], surface["shade"], surface["light"]):
        assert client.get(f"/api/images/{image_id}/thumb").status_code == 200


def test_the_layers_keep_their_transparency_in_full_size(client: TestClient, account: Account) -> None:
    phone = next(scene for scene in client.get("/api/mockups").json()["scenes"] if scene["key"] == "phone-hand-1")
    answer = client.get(f"/api/images/{phone['element']['front']}/full")
    assert answer.status_code == 200
    front = Image.open(io.BytesIO(answer.content))
    assert front.mode == "RGBA"
    alpha = front.getchannel("A")
    # Mostly see-through (only the thumb stands in front), but not entirely.
    assert alpha.getextrema() == (0, 255)


def test_signed_out_no_list_and_ids_of_the_server_only(client: TestClient) -> None:
    assert client.get("/api/mockups").status_code == 401
    assert not mockups.is_image("0" * 32)
    assert all(mockups.is_image(image_id) for image_id in mockups.image_ids())


def test_a_guest_sees_the_mockup_of_a_shared_design(client: TestClient, account: Account) -> None:
    element = next(scene for scene in client.get("/api/mockups").json()["scenes"] if scene["key"] == "poster-wall-1")["element"]
    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()["id"]
    doc = client.get(f"/api/designs/{made}").json()["document"]
    doc["pages"][0]["elements"] = [{**element, "id": "m1", "x": 10, "y": 10, "width": 300, "height": 370, "rotation": 0}]
    assert save(client, made, doc).status_code == 200
    token = client.put(f"/api/sharing/design/{made}/guest-link", json={"expires_on": None}).json()["guest"]["link"]["url"].rsplit("/", 1)[-1]
    from app.main import app

    with TestClient(app) as guest:
        assert guest.get(f"/api/guest/{token}/images/{element['photo']}/display").status_code == 200
        assert guest.get(f"/api/guest/{token}/images/{element['surfaces'][0]['shade']}/full").status_code == 200
        other = next(image_id for image_id in mockups.image_ids() if image_id not in str(doc))
        assert guest.get(f"/api/guest/{token}/images/{other}/thumb").status_code == 404


def test_a_design_begins_with_the_mockup_made_on_its_own_page(client: TestClient, account: Account) -> None:
    scene = next(scene for scene in client.get("/api/mockups").json()["scenes"] if scene["key"] == "phone-hand-1")
    width, height = scene["element"]["pixels"]
    element = {**scene["element"], "id": "m1", "x": 0, "y": 0, "width": width, "height": height, "rotation": 0}
    body = {"name": "Handy", "width": width, "height": height, "unit": "px", "elements": [element]}
    made = client.post("/api/designs", json=body)
    assert made.status_code == 201
    doc = client.get(f"/api/designs/{made.json()['id']}").json()["document"]
    assert doc["format"]["width"] == width and [one["type"] for one in doc["pages"][0]["elements"]] == ["mockup"]
    # What is no document is refused, as when saving.
    broken = client.post("/api/designs", json={**body, "elements": [{"type": "mockup"}] * 51})
    assert broken.status_code == 422
