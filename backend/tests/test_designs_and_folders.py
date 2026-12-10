"""My designs and folders: making, naming, moving, searching, the trash. Names come from the page in its
language; the server checks them and keeps the place of everything."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models import Account
from app.models_designs import Design
from app.services import account_cleanup, designs
from tests.conftest import save

from .conftest import make_account, new_client


def _design(client: TestClient, name: str = "Flyer A5", folder: str | None = None, **extra: object) -> dict:
    body = {"name": name, "format_key": "flyer-a5", "folder_id": folder, **extra}
    answer = client.post("/api/designs", json=body)
    assert answer.status_code == 201, answer.text
    return answer.json()


def _folder(client: TestClient, name: str, parent: str | None = None) -> dict:
    answer = client.post("/api/folders", json={"name": name, "parent_id": parent})
    assert answer.status_code == 201, answer.text
    return answer.json()


def test_folders_any_depth_count_own_and_total(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein")
    summer = _folder(client, "Sommerfest 2027", club["id"])
    _design(client, "Plakat", club["id"])
    _design(client, "Flyer", summer["id"])
    _design(client, "Story", summer["id"])
    _design(client, "Oben")
    tree = client.get("/api/folders").json()
    by_name = {row["name"]: row for row in tree["folders"]}
    assert (by_name["Verein"]["designs"], by_name["Verein"]["designs_total"]) == (1, 3)
    assert (by_name["Sommerfest 2027"]["designs"], by_name["Sommerfest 2027"]["designs_total"]) == (2, 2)
    assert tree["designs"] == 4 and tree["trash"] == 0 and tree["trash_days"] == 30


def test_names_unique_per_place_trimmed_and_bounded(client: TestClient, operator: Account) -> None:
    _folder(client, "Verein")
    assert client.post("/api/folders", json={"name": " verein "}).json()["detail"]["code"] == "folder_name_taken"
    assert client.post("/api/folders", json={"name": "   "}).json()["detail"]["code"] == "name_empty"
    assert client.post("/api/folders", json={"name": "x" * 61}).json()["detail"]["code"] == "name_too_long"
    made = _folder(client, "  Kita 🎈\x07 ")
    assert made["name"] == "Kita 🎈"
    design = _design(client)
    long = client.patch(f"/api/designs/{design['id']}", json={"name": "y" * 121})
    assert long.json()["detail"] == {"code": "name_too_long", "message": "The name is too long.", "limit": 120}


def test_a_folder_never_goes_into_itself(client: TestClient, operator: Account) -> None:
    top = _folder(client, "A")
    inner = _folder(client, "B", top["id"])
    answer = client.post(f"/api/folders/{top['id']}/move", json={"folder_id": inner["id"]})
    assert answer.status_code == 409 and answer.json()["detail"]["code"] == "folder_into_itself"
    assert client.post(f"/api/folders/{inner['id']}/move", json={"folder_id": None}).status_code == 200


def test_search_sort_filter(client: TestClient, operator: Account) -> None:
    folder = _folder(client, "Verein")
    first = _design(client, "Sommerfest", folder["id"])
    _design(client, "Ärger", format_key="instagram-post")
    doc = client.get(f"/api/designs/{first['id']}").json()["document"]
    doc["pages"][0]["elements"] = [{"id": "e1", "type": "text", "x": 0, "y": 0, "width": 10, "height": 10,
                                    "text": "Grillwürstchen"}]
    assert save(client, first['id'], doc).status_code == 200
    names = lambda **query: [row["name"] for row in client.get("/api/designs", params=query).json()["items"]]
    assert names(q="GRILLWÜRST") == ["Sommerfest"]
    assert names(q="ärg") == ["Ärger"]
    assert names(q="50%") == []
    assert names(group="social") == ["Ärger"]
    assert names(sort="name") == ["Ärger", "Sommerfest"]
    assert names(sort="updated")[0] == "Sommerfest"
    listed = client.get("/api/designs").json()["items"]
    assert {row["name"]: row["folder_name"] for row in listed} == {"Sommerfest": "Verein", "Ärger": None}
    assert names(folder=folder["id"]) == ["Sommerfest"]


def test_copy_lands_next_to_the_original(client: TestClient, operator: Account) -> None:
    folder = _folder(client, "Verein")
    design = _design(client, "Plakat", folder["id"])
    copy = client.post(f"/api/designs/{design['id']}/copy", json={"name": "Plakat (Kopie)"}).json()
    assert copy["folder_id"] == folder["id"] and copy["name"] == "Plakat (Kopie)" and copy["id"] != design["id"]


def test_one_click_one_design(client: TestClient, operator: Account) -> None:
    first = _design(client, request_id="click-1")
    again = _design(client, request_id="click-1")
    assert first["id"] == again["id"]
    assert client.get("/api/designs").json()["total"] == 1


def test_trash_a_folder_with_everything_and_bring_it_back(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein")
    summer = _folder(client, "Sommerfest", club["id"])
    _design(client, "Flyer", summer["id"])
    _design(client, "Plakat", club["id"])
    impact = client.get(f"/api/folders/{club['id']}/impact").json()
    assert impact == {"folders": 1, "designs": 2, "trash_days": 30}
    client.post(f"/api/folders/{club['id']}/trash")
    assert client.get("/api/folders").json()["folders"] == []
    assert client.get("/api/designs").json()["total"] == 0
    entries = client.get("/api/trash").json()["entries"]
    assert [(entry["kind"], entry["name"], entry["designs"]) for entry in entries] == [("folder", "Verein", 2)]
    assert entries[0]["days_left"] == 29
    # Twice in a row: it comes back once.
    for _ in range(2):
        assert client.post(f"/api/trash/folder/{club['id']}/restore").status_code == 200
    assert client.get("/api/designs").json()["total"] == 2
    assert len(client.get("/api/folders").json()["folders"]) == 2


def test_restore_without_its_place_and_with_a_name_taken(client: TestClient,
                                                                       operator: Account) -> None:
    club = _folder(client, "Verein")
    design = _design(client, "Flyer", club["id"])
    client.post(f"/api/designs/{design['id']}/trash")
    client.post(f"/api/folders/{club['id']}/trash")
    entry = next(e for e in client.get("/api/trash").json()["entries"] if e["kind"] == "design")
    assert entry["origin"] == {"name": "Verein", "gone": True}
    client.delete(f"/api/trash/folder/{club['id']}")
    entry = client.get("/api/trash").json()["entries"][0]
    assert entry["origin"] == {"name": "Verein", "gone": True}
    back = client.post(f"/api/trash/design/{design['id']}/restore").json()
    assert back["folder_id"] is None
    # A folder of the same name was made meanwhile: the one that comes back gets "(2)".
    old = _folder(client, "Kita")
    client.post(f"/api/folders/{old['id']}/trash")
    _folder(client, "kita")
    assert client.post(f"/api/trash/folder/{old['id']}/restore").json()["name"] == "Kita (2)"


def test_the_trash_empties_itself_after_the_operators_period(client: TestClient,
                                                                         operator: Account) -> None:
    keep = _design(client, "Bleibt")
    gone = _design(client, "Geht")
    for row in (keep, gone):
        client.post(f"/api/designs/{row['id']}/trash")
    assert client.put("/api/settings", json={"trash_days": 7}).json()["trash_days"] == 7
    assert client.put("/api/settings", json={"trash_days": 8}).status_code == 422
    with SessionLocal() as db:
        db.get(Design, gone["id"]).trashed_at = datetime.now(UTC) - timedelta(days=8)
        db.commit()
        assert designs.purge_expired(db) == 1
    names = [entry["name"] for entry in client.get("/api/trash").json()["entries"]]
    assert names == ["Bleibt"]
    assert client.delete("/api/trash").json() == {"removed": 1}


def test_days_left_by_the_servers_clock() -> None:
    now = datetime(2027, 6, 1, 12, tzinfo=UTC)
    assert designs.days_left(now, 30, now) == 29
    assert designs.days_left(now - timedelta(days=29, hours=1), 30, now) == 0
    assert designs.days_left(now - timedelta(days=31), 30, now) == 0


def test_another_accounts_design_is_not_there(client: TestClient, operator: Account) -> None:
    design = _design(client)
    folder = _folder(client, "Verein")
    kim = make_account("kim")
    with new_client(kim) as other:
        assert other.get(f"/api/designs/{design['id']}").status_code == 404
        assert other.post(f"/api/designs/{design['id']}/trash").status_code == 404
        assert other.post("/api/designs", json={"name": "x", "format_key": "a4", "folder_id": folder["id"]}
                          ).status_code == 404
        assert other.get("/api/designs").json()["total"] == 0


def test_sort_and_view_follow_the_account(client: TestClient, operator: Account) -> None:
    assert client.get("/api/design-prefs").json() == {"sort": "updated", "view": "tiles", "tool": "", "single_keys": True}
    client.put("/api/design-prefs", json={"sort": "name", "view": "list"})
    assert client.get("/api/design-prefs").json()["view"] == "list"
    assert client.put("/api/design-prefs", json={"sort": "random"}).status_code == 422


def test_the_one_letter_shortcuts_are_on_until_switched_off(client: TestClient, operator: Account) -> None:
    client.put("/api/design-prefs", json={"tool": "text"})
    assert client.get("/api/design-prefs").json()["single_keys"] is True
    assert client.put("/api/design-prefs", json={"single_keys": False}).json()["single_keys"] is False
    # Other choices leave it as it is.
    client.put("/api/design-prefs", json={"view": "list"})
    assert client.get("/api/design-prefs").json() == {"sort": "updated", "view": "list", "tool": "text", "single_keys": False}
    assert client.put("/api/design-prefs", json={"single_keys": True}).json()["single_keys"] is True


def test_the_accounts_side_counts_designs_and_folders(client: TestClient, operator: Account) -> None:
    _folder(client, "Verein")
    _design(client)
    with SessionLocal() as db:
        found = account_cleanup.counts(db, operator.id)
    assert (found.designs, found.folders) == (1, 1) and found.bytes > 0


def test_a_full_data_folder_saves_nothing(client: TestClient, operator: Account, monkeypatch) -> None:
    design = _design(client)
    monkeypatch.setattr(designs.storage, "may_write", lambda path: False)
    doc = client.get(f"/api/designs/{design['id']}").json()["document"]
    answer = save(client, design['id'], doc)
    assert answer.status_code == 507 and answer.json()["detail"]["code"] == "storage_full"
    assert client.post("/api/designs", json={"name": "x", "format_key": "a4"}).status_code == 507
