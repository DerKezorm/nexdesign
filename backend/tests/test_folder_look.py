"""Symbol and colour of a folder, as in nexnotes: the symbol is a lucide name of the kit's catalogue, the colour one of
the twelve keys or an own ``#rrggbb``; empty is the folder symbol and no colour. The sidebar, the pages, sharing, the
trash and a backup keep both."""

from __future__ import annotations

import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import db as app_db
from app.models import Account
from app.services import backups, designs, symbols
from app.vendor.nexsicherung import restore

from .conftest import PASSWORD, make_account, new_client

CATALOGUE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "vendor" / "nexui" / "symbolCatalogue.ts"
PALETTE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "designs" / "palette.ts"


def _folder(client: TestClient, name: str, parent: str | None = None, **look: str) -> dict:
    answer = client.post("/api/folders", json={"name": name, "parent_id": parent, **look})
    assert answer.status_code == 201, answer.text
    return answer.json()


def _look(client: TestClient, folder: str) -> tuple[str, str, str]:
    row = next(row for row in client.get("/api/folders").json()["folders"] if row["id"] == folder)
    return row["name"], row["icon"], row["color"]


def test_the_server_knows_the_kits_catalogue() -> None:
    names = re.findall(r"^  \{ name: '([a-z0-9-]+)',", CATALOGUE.read_text(encoding="utf-8"), re.MULTILINE)
    assert len(names) == 272
    assert symbols.SYMBOLS == tuple(names)


def test_the_page_knows_the_same_twelve_colours() -> None:
    found = dict(re.findall(r"\{ key: '([a-z]+)', hex: '(#[0-9a-f]{6})' \}", PALETTE.read_text(encoding="utf-8")))
    assert found == designs.FOLDER_COLORS
    assert len(found) == 12


def test_a_folder_starts_without_symbol_and_colour_and_takes_both(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein")
    assert (club["icon"], club["color"]) == ("", "")
    assert _look(client, club["id"]) == ("Verein", "", "")
    changed = client.patch(f"/api/folders/{club['id']}", json={"icon": "party-popper", "color": "berry"})
    assert changed.status_code == 200, changed.text
    assert (changed.json()["icon"], changed.json()["color"]) == ("party-popper", "berry")
    assert _look(client, club["id"]) == ("Verein", "party-popper", "berry")
    # An own colour is stored in lower case; what is left out stays.
    client.patch(f"/api/folders/{club['id']}", json={"color": "#1A2B3C"})
    assert _look(client, club["id"]) == ("Verein", "party-popper", "#1a2b3c")
    client.patch(f"/api/folders/{club['id']}", json={"name": "Sportverein"})
    assert _look(client, club["id"]) == ("Sportverein", "party-popper", "#1a2b3c")
    # Empty is the folder symbol again and no colour.
    client.patch(f"/api/folders/{club['id']}", json={"icon": "", "color": ""})
    assert _look(client, club["id"]) == ("Sportverein", "", "")
    # A new folder may bring both at once.
    kita = _folder(client, "Kita", icon="baby", color="#00AA00")
    assert _look(client, kita["id"]) == ("Kita", "baby", "#00aa00")


@pytest.mark.parametrize(
    "change",
    [{"icon": "unicorn"}, {"icon": "Folder"}, {"color": "#fff"}, {"color": "purple"}, {"color": "#12345g"},
     {"color": "honey "}, {"name": "Neu", "icon": "unicorn"}, {"name": "Neu", "color": "#fff"}],
)
def test_only_symbols_of_the_catalogue_and_valid_colours(client: TestClient, operator: Account,
                                                         change: dict[str, str]) -> None:
    club = _folder(client, "Verein", icon="star", color="lime")
    answer = client.patch(f"/api/folders/{club['id']}", json=change)
    assert answer.status_code == 422 and answer.json()["detail"]["code"] == "folder_style_unknown"
    # Nothing is stored, not even the name that came along.
    assert _look(client, club["id"]) == ("Verein", "star", "lime")
    made = client.post("/api/folders", json={"name": "Anders", **{k: v for k, v in change.items() if k != "name"}})
    assert made.status_code == 422 and made.json()["detail"]["code"] == "folder_style_unknown"


def test_another_account_cannot_style_my_folder(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein")
    with new_client(make_account("ben")) as other:
        assert other.patch(f"/api/folders/{club['id']}", json={"icon": "star"}).status_code == 404
    assert _look(client, club["id"]) == ("Verein", "", "")


def test_sharing_shows_the_owners_look(client: TestClient, operator: Account) -> None:
    ben = make_account("ben")
    outer = _folder(client, "Verein", icon="trophy", color="orange")["id"]
    inner = _folder(client, "Sommer", outer, icon="sun", color="#abcdef")["id"]
    answer = client.put(f"/api/sharing/folder/{outer}/people/{ben.id}", json={"level": "read"})
    assert answer.status_code == 200, answer.text
    with new_client(ben) as other:
        listed = other.get("/api/shared").json()["folders"]
        assert [(row["icon"], row["color"]) for row in listed] == [("trophy", "orange")]
        opened = other.get(f"/api/shared/folders/{outer}").json()
        assert (opened["folder"]["icon"], opened["folder"]["color"]) == ("trophy", "orange")
        assert [(row["icon"], row["color"]) for row in opened["folders"]] == [("sun", "#abcdef")]
        assert other.get(f"/api/shared/folders/{inner}").json()["folder"]["icon"] == "sun"


def test_the_trash_shows_and_keeps_the_look(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein", icon="trophy", color="teal")["id"]
    assert client.post(f"/api/folders/{club}/trash").status_code == 200
    entry = next(row for row in client.get("/api/trash").json()["entries"] if row["id"] == club)
    assert (entry["icon"], entry["color"]) == ("trophy", "teal")
    assert client.post(f"/api/trash/folder/{club}/restore").status_code == 200
    assert _look(client, club) == ("Verein", "trophy", "teal")


def test_a_backup_brings_the_look_back(client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    club = _folder(client, "Verein", icon="trophy", color="#123456")["id"]
    name = backups.create().name
    client.patch(f"/api/folders/{club}", json={"icon": "", "color": ""})
    monkeypatch.setattr(restore, "restart_soon", lambda: None)
    answer = client.post(f"/api/server/storage/backups/{name}/restore", json={"password": PASSWORD})
    assert answer.status_code == 202, answer.text
    assert backups.apply_pending() is True
    with app_db.SessionLocal() as db:
        row = db.execute(text("SELECT icon, color FROM design_folders WHERE id = :id"), {"id": club}).one()
    assert tuple(row) == ("trophy", "#123456")


def test_folders_of_before_get_both_columns_empty(client: TestClient, operator: Account) -> None:
    club = _folder(client, "Verein", icon="trophy", color="teal")["id"]
    with app_db.engine.begin() as connection:
        connection.execute(text('ALTER TABLE design_folders DROP COLUMN "icon"'))
        connection.execute(text('ALTER TABLE design_folders DROP COLUMN "color"'))
    added = app_db._add_missing_columns()
    assert {"design_folders.icon", "design_folders.color"} <= set(added)
    assert _look(client, club) == ("Verein", "", "")
