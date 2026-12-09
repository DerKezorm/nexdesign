"""Favourites (Stern): designs and templates per account, the filter in the lists, API and MCP."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.models import Account
from app.models_favorites import Favorite
from app.services import settings_service
from tests.conftest import make_account, new_client

BUILTIN = "b-80-verein-saisonrueckblick"


def _design(client: TestClient, name: str) -> str:
    made = client.post("/api/designs", json={"name": name, "format_key": "flyer-a5"})
    assert made.status_code == 201, made.text
    return str(made.json()["id"])


def _star(client: TestClient, kind: str, item: str, on: bool = True) -> Any:
    return client.put(f"/api/favorites/{kind}/{item}", json={"favorite": on})


def _key(browser: TestClient, kind: str) -> str:
    made = browser.post("/api/connections/keys", json={"kind": kind, "name": "Skript", "right": "read"})
    assert made.status_code == 201, made.text
    return str(made.json()["secret"])


def test_a_design_gets_a_star_and_the_list_filters_by_it(client: TestClient, operator: Account) -> None:
    first = _design(client, "Sommerfest")
    second = _design(client, "Herbstfest")
    assert _star(client, "design", first).json() == {"favorite": True}
    # Twice is the same as once.
    assert _star(client, "design", first).json() == {"favorite": True}

    listed = {item["id"]: item["favorite"] for item in client.get("/api/designs").json()["items"]}
    assert listed == {first: True, second: False}
    only = client.get("/api/designs", params={"favorites": "true"}).json()
    assert [item["id"] for item in only["items"]] == [first] and only["total"] == 1

    assert _star(client, "design", first, on=False).json() == {"favorite": False}
    assert client.get("/api/designs", params={"favorites": "true"}).json()["items"] == []


def test_stars_belong_to_one_account(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    design = _design(client, "Sommerfest")
    # A design anna does not reach gets no star from her: as if it were not there.
    with new_client(anna) as other:
        assert _star(other, "design", design).status_code == 404
    client.put(f"/api/sharing/design/{design}/people/{anna.id}", json={"level": "read"})
    with new_client(anna) as other:
        assert _star(other, "design", design).status_code == 200
        shared = other.get("/api/shared").json()
        assert [item["favorite"] for item in shared["designs"]] == [True]
    # The owner's list does not show anna's star.
    assert [item["favorite"] for item in client.get("/api/designs").json()["items"]] == [False]


def test_templates_built_in_and_own_get_a_star(client: TestClient, operator: Account) -> None:
    assert _star(client, "template", BUILTIN).json() == {"favorite": True}
    assert _star(client, "template", "b-does-not-exist").status_code == 404
    assert _star(client, "something", "x").status_code == 404

    gallery = client.get("/api/templates", params={"limit": 200}).json()
    assert all(item["favorite"] is (item["id"] == BUILTIN) for item in gallery["items"])
    only = client.get("/api/templates", params={"favorites": "true"}).json()
    assert [item["id"] for item in only["items"]] == [BUILTIN] and only["total"] == 1
    assert client.get(f"/api/templates/{BUILTIN}").json()["favorite"] is True

    # An own template, offered to the gallery, takes a star as well and comes first in the filtered list.
    design = _design(client, "Vereinsplakat")
    offered = client.post("/api/templates", json={"design_id": design, "name": "Vereinsplakat", "occasion": "club",
                                                  "tags": ["verein"]})
    assert offered.status_code == 201, offered.text
    own = offered.json()["id"]
    assert _star(client, "template", own).json() == {"favorite": True}
    only = client.get("/api/templates", params={"favorites": "true"}).json()
    assert [item["id"] for item in only["items"]] == [own, BUILTIN]


def test_taking_a_star_off_works_for_what_is_gone_and_accounts_take_theirs_along(
        client: TestClient, operator: Account) -> None:
    assert _star(client, "design", "gone-for-good", on=False).json() == {"favorite": False}
    kim = make_account("kim")
    with new_client(kim) as browser:
        design = _design(browser, "Plakat")
        assert _star(browser, "design", design).status_code == 200
        # A design in the trash is out of the list, with its star.
        assert browser.post(f"/api/designs/{design}/trash").status_code == 200
        assert browser.get("/api/designs", params={"favorites": "true"}).json()["items"] == []
    with SessionLocal() as db:
        assert db.scalars(select(Favorite).where(Favorite.account_id == kim.id)).all()


def test_api_and_mcp_show_the_star_and_filter_by_it(client: TestClient, operator: Account) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"mcp_enabled": True})
    kim = make_account("kim")
    with new_client(kim) as browser:
        first = _design(browser, "Sommerfest")
        _design(browser, "Herbstfest")
        _star(browser, "design", first)
        _star(browser, "template", BUILTIN)
        api = _key(browser, "api")
        mcp = _key(browser, "mcp")
    headers = {"Authorization": f"Bearer {api}"}
    designs = client.get("/api/v1/designs", headers=headers).json()["items"]
    assert {item["name"]: item["favorite"] for item in designs} == {"Sommerfest": True, "Herbstfest": False}
    only = client.get("/api/v1/designs", headers=headers, params={"favorites": "true"}).json()["items"]
    assert [item["id"] for item in only] == [first]
    templates = client.get("/api/v1/templates", headers=headers, params={"favorites": "true"}).json()["items"]
    assert [(item["id"], item["favorite"]) for item in templates] == [(BUILTIN, True)]

    answer = client.post("/api/mcp", headers={"Authorization": f"Bearer {mcp}"}, json={
        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "search_designs", "arguments": {"favorites": True}}})
    found = answer.json()["result"]["structuredContent"]["items"]
    assert [(item["id"], item["favorite"]) for item in found] == [(first, True)]
    listed = client.post("/api/mcp", headers={"Authorization": f"Bearer {mcp}"},
                         json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"}).json()["result"]["tools"]
    schemas = {tool["name"]: tool["inputSchema"]["properties"] for tool in listed}
    assert "favorites" in schemas["search_designs"] and "favorites" in schemas["search_templates"]
