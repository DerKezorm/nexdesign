"""Sharing and links for guests: the server's half (who reaches what, and what a guest sees)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models import Account, utcnow
from app.services import settings_service
from tests.conftest import make_account, new_client


def _design(client: TestClient, name: str = "Sommerfest", folder: str | None = None) -> str:
    made = client.post("/api/designs", json={"name": name, "format_key": "flyer-a5", "folder_id": folder})
    assert made.status_code == 201, made.text
    return made.json()["id"]


def _share(client: TestClient, kind: str, thing: str, person: Account, level: str) -> None:
    answer = client.put(f"/api/sharing/{kind}/{thing}/people/{person.id}", json={"level": level})
    assert answer.status_code == 200, answer.text


def _link(client: TestClient, design: str) -> str:
    answer = client.put(f"/api/sharing/design/{design}/guest-link", json={"expires_on": None})
    assert answer.status_code == 200, answer.text
    url = answer.json()["guest"]["link"]["url"]
    assert "/g/" in url
    return url.rsplit("/", 1)[-1]


def _guest(token: str) -> int:
    from app.main import app

    with TestClient(app) as guest:
        return guest.get(f"/api/guest/{token}").status_code


def test_read_sees_edit_changes_only_the_owner_deletes(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    design = _design(client)
    _share(client, "design", design, anna, "read")
    with new_client(anna) as other:
        seen = other.get(f"/api/designs/{design}")
        assert seen.status_code == 200 and seen.json()["level"] == "read"
        refused = other.patch(f"/api/designs/{design}", json={"name": "Anders"})
        assert refused.status_code == 403 and refused.json()["detail"]["code"] == "not_allowed"
        _share(client, "design", design, anna, "manage")
        assert other.patch(f"/api/designs/{design}", json={"name": "Anders"}).status_code == 200
        # Deleting stays the owner's, also for "manage".
        trashed = other.post(f"/api/designs/{design}/trash")
        assert trashed.status_code == 403 and trashed.json()["detail"]["code"] == "only_owner"
        # A copy of a shared design lands in the own designs, at the top.
        copied = other.post(f"/api/designs/{design}/copy", json={"name": "Meine Kopie"})
        assert copied.status_code == 201 and copied.json()["folder_id"] is None
    assert client.get(f"/api/designs/{design}").json()["level"] == "owner"


def test_a_shared_folder_shares_what_is_in_it(client: TestClient, operator: Account) -> None:
    ben = make_account("ben")
    outer = client.post("/api/folders", json={"name": "Verein"}).json()["id"]
    inner = client.post("/api/folders", json={"name": "Sommer", "parent_id": outer}).json()["id"]
    deep = _design(client, "Plakat", inner)
    stranger = _design(client, "Privat")
    _share(client, "folder", outer, ben, "edit")
    with new_client(ben) as other:
        listed = other.get("/api/shared").json()
        assert [entry["id"] for entry in listed["folders"]] == [outer]
        assert listed["designs"] == []
        assert other.get(f"/api/designs/{deep}").json()["level"] == "edit"
        assert other.get(f"/api/designs/{stranger}").status_code == 404
        opened = other.get(f"/api/shared/folders/{outer}").json()
        assert [entry["id"] for entry in opened["folders"]] == [inner]
    # The owner's tile says with whom.
    tile = next(item for item in client.get("/api/designs").json()["items"] if item["id"] == stranger)
    assert tile["shared_with"] == [] and tile["guest_link"] is False


def test_a_guest_link_opens_until_revoked_and_says_the_same_for_every_reason(
        client: TestClient, operator: Account) -> None:
    design = _design(client)
    token = _link(client, design)
    from app.main import app

    with TestClient(app) as guest:
        opened = guest.get(f"/api/guest/{token}")
        assert opened.status_code == 200
        assert opened.headers["x-robots-tag"].startswith("noindex")
        body = opened.json()
        assert body["name"] == "Sommerfest" and body["pages"] >= 1 and "document" in body
        # Only images of this design: anything else is not there.
        assert guest.get(f"/api/guest/{token}/images/{'0' * 32}/thumb").status_code == 404
    tile = next(item for item in client.get("/api/designs").json()["items"] if item["id"] == design)
    assert tile["guest_link"] is True
    # A new address: the old one is gone at once.
    renewed = client.post(f"/api/sharing/design/{design}/guest-link/renew").json()["guest"]["link"]["url"]
    fresh = renewed.rsplit("/", 1)[-1]
    assert _guest(token) == 404 and _guest(fresh) == 200
    assert client.delete(f"/api/sharing/design/{design}/guest-link").status_code == 200
    gone = TestClient(app).get(f"/api/guest/{fresh}")
    unknown = TestClient(app).get("/api/guest/" + "x" * 32)
    assert gone.status_code == unknown.status_code == 404
    assert gone.json() == unknown.json()
    assert gone.json()["detail"]["code"] == "guest_gone"


def test_the_trash_rests_the_link_and_the_way_back_brings_it(client: TestClient,
                                                                        operator: Account) -> None:
    carla = make_account("carla")
    design = _design(client)
    _share(client, "design", design, carla, "read")
    token = _link(client, design)
    assert client.post(f"/api/designs/{design}/trash").status_code == 200
    assert _guest(token) == 404
    with new_client(carla) as other:
        assert other.get("/api/shared").json()["designs"] == []
    assert client.post(f"/api/trash/design/{design}/restore").status_code == 200
    assert _guest(token) == 200
    with new_client(carla) as other:
        assert [item["id"] for item in other.get("/api/shared").json()["designs"]] == [design]


def test_the_operator_switches_guest_links_off(client: TestClient, operator: Account) -> None:
    design = _design(client)
    token = _link(client, design)
    with SessionLocal() as db:
        settings_service.save(db, {"guest_links": False})
    assert _guest(token) == 404
    refused = client.put(f"/api/sharing/design/{design}/guest-link", json={"expires_on": None})
    assert refused.status_code >= 400 and refused.json()["detail"]["code"] == "share_guest_off"
    assert client.get("/api/settings").json()["guest_links"] is False
    with SessionLocal() as db:
        settings_service.save(db, {"guest_links": True})
    assert _guest(token) == 200


def test_a_blocked_owner_rests_the_guest_link_but_not_the_shares(client: TestClient,
                                                                               operator: Account) -> None:
    owner = make_account("dora")
    eva = make_account("eva")
    with new_client(owner) as mine:
        design = _design(mine)
        _share(mine, "design", design, eva, "read")
        token = _link(mine, design)
    with SessionLocal() as db:
        row = db.get(Account, owner.id)
        assert row is not None
        row.blocked_at = utcnow()
        db.commit()
    assert _guest(token) == 404
    with new_client(eva) as other:
        assert other.get(f"/api/designs/{design}").status_code == 200


def test_the_mail_switch_of_my_account(client: TestClient, operator: Account) -> None:
    assert client.get("/api/me/share-mail").json() == {"on": True}
    assert client.put("/api/me/share-mail", json={"on": False}).json() == {"on": False}
    assert client.get("/api/me/share-mail").json() == {"on": False}
