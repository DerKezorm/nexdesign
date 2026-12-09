"""Moving templates: 47 built-in templates move, the gallery says so, filters and finds them, and the API and MCP pass it on. ``services.motion.moves`` answers like the frontend's ``moves``."""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.db import SessionLocal, engine
from app.models import Account
from app.models_designs import DesignTemplate
from app.services import builtin, motion, settings_service, templates
from tests.conftest import make_account, new_client

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT.parent / "frontend" / "src" / "designs" / "present" / "motionCases.json"
MOVING = "b-86-geburtstag-countdown"  # a story that moves



def _number(item: builtin.Builtin) -> int:
    return int(item.id.removeprefix(builtin.PREFIX).split("-", 1)[0])


def test_moves_answers_like_the_frontend_for_every_shared_case() -> None:
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    assert len(cases) >= 20
    for case in cases:
        assert motion.moves({"pages": case["pages"]}) is case["moves"], case["name"]
    assert motion.moves(None) is False and motion.moves({"pages": "none"}) is False


def test_motion_words_are_found_from_three_letters_on() -> None:
    assert motion.split_query("animiert") == (True, "")
    assert motion.split_query("bewegt geburtstag") == (True, "geburtstag")
    assert motion.split_query("gif") == (True, "")
    assert motion.split_query("vid") == (True, "")
    assert motion.split_query("vi") == (False, "vi")
    assert motion.split_query("sommerfest") == (False, "sommerfest")


def test_some_templates_move() -> None:
    moving = {_number(item) for item in builtin.all_builtin() if item.animated}
    assert 40 <= len(moving) <= 50


def test_every_moving_template_has_its_own_choreography() -> None:
    shapes: list[tuple[Any, ...]] = []
    kinds: Counter[str] = Counter()
    for item in builtin.all_builtin():
        if not item.animated:
            continue
        pages = item.document["pages"]
        loops = {element["animation"]["loop"] for page in pages for element in page["elements"]
                 if isinstance(element.get("animation"), dict) and element["animation"].get("loop")}
        assert len(loops) <= 1, item.id  # at most one continuous motion as an accent
        assert all(isinstance(page.get("duration"), (int, float)) for page in pages), item.id
        assert all(isinstance(page.get("transition"), dict) for page in pages[1:]), item.id
        # Credit lines of the photos stay as they are.
        assert not any(element.get("creditLine") and element.get("animation")
                       for page in pages for element in page["elements"]), item.id
        motions = tuple(sorted(Counter(
            str(element["animation"].get("kind", "page")) for page in pages for element in page["elements"]
            if isinstance(element.get("animation"), dict)).items()))
        shape = (motions, tuple(sorted(loops)), tuple(str(page.get("transition", {}).get("kind")) for page in pages),
                 tuple(page.get("duration") for page in pages))
        shapes.append(shape)
        kinds.update(kind for kind, _count in motions)
    assert len(shapes) == len(set(shapes))
    # Varied: most of the motions of the panel are in use somewhere.
    assert len(kinds) >= 12


def test_the_gallery_says_which_move_filters_and_finds_them(client: TestClient, operator: Account) -> None:
    assert client.get(f"/api/templates/{MOVING}").json()["animated"] is True
    every = client.get("/api/templates", params={"limit": 200}).json()["items"]
    assert any(item["animated"] is False for item in every)
    only = client.get("/api/templates", params={"animated": "true", "limit": 200}).json()
    assert only["total"] == len([item for item in builtin.all_builtin() if item.animated])
    assert all(item["animated"] for item in only["items"])
    assert MOVING in {item["id"] for item in only["items"]}
    # The tile plays the first page: its preview carries the page's motion and the elements theirs.
    preview = next(item for item in only["items"] if item["id"] == MOVING)["preview"]
    assert isinstance(preview.get("duration"), (int, float))
    assert any(isinstance(element.get("animation"), dict) for element in preview["elements"])
    # Words for motion find every moving template, a further word narrows them down.
    for word in ("animiert", "bewegt", "Video", "GIF", "animated"):
        found = client.get("/api/templates", params={"q": word, "limit": 200}).json()
        ids = {item["id"] for item in found["items"]}
        assert {item["id"] for item in only["items"]} <= ids, word
    narrowed = client.get("/api/templates", params={"q": "bewegt Countdown", "limit": 200}).json()["items"]
    assert narrowed and all(item["animated"] for item in narrowed)
    assert MOVING in {item["id"] for item in narrowed}
    # Filters go together: moving and of one occasion.
    sale = client.get("/api/templates", params={"animated": "true", "occasion": "sale", "limit": 200}).json()
    assert sale["items"] and all(item["animated"] and item["occasion"] == "sale" for item in sale["items"])


def test_an_offered_template_that_moves_says_so(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Clip", "format_key": "instagram-post"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["elements"] = [{"id": "e1", "type": "shape", "x": 10, "y": 10, "width": 100, "height": 100,
                                    "rotation": 0, "opacity": 1, "animation": {"kind": "pop"}}]
    doc["pages"][0]["duration"] = 4
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    still = client.post("/api/designs", json={"name": "Ruhig", "format_key": "instagram-post"}).json()
    offered = client.post("/api/templates", json={"design_id": made["id"], "name": "Clip", "occasion": "club"})
    assert offered.status_code == 201, offered.text
    quiet = client.post("/api/templates", json={"design_id": still["id"], "name": "Ruhig", "occasion": "club"})
    first = offered.json()
    assert first["animated"] is True and quiet.json()["animated"] is False
    assert first["preview"]["duration"] == 4
    only = client.get("/api/templates", params={"animated": "true", "limit": 200}).json()["items"]
    assert first["id"] in {item["id"] for item in only}
    assert quiet.json()["id"] not in {item["id"] for item in only}
    found = client.get("/api/templates", params={"q": "bewegt clip"}).json()["items"]
    assert [item["id"] for item in found] == [first["id"]]


def test_templates_offered_before_the_column_are_marked_once(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Alt", "format_key": "instagram-post"}).json()
    doc = client.get(f"/api/designs/{made['id']}").json()["document"]
    doc["pages"][0]["transition"] = {"kind": "fade"}
    assert client.put(f"/api/designs/{made['id']}/document", json={"document": doc}).status_code == 200
    offered = client.post("/api/templates", json={"design_id": made["id"], "name": "Alt", "occasion": "club"}).json()
    with SessionLocal() as db:
        row = db.get(DesignTemplate, offered["id"])
        assert row is not None
        row.animated = False  # as an older version stored it
        row.preview = row.preview.replace("transition", "x")
        db.commit()
    templates.mark_animated(engine)
    with SessionLocal() as db:
        row = db.get(DesignTemplate, offered["id"])
        assert row is not None and row.animated is True


def test_api_and_mcp_pass_on_whether_a_template_moves(client: TestClient, operator: Account) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"mcp_enabled": True})
    kim = make_account("kim")
    with new_client(kim) as browser:
        api = browser.post("/api/connections/keys", json={"kind": "api", "name": "Skript", "right": "read"})
        mcp = browser.post("/api/connections/keys", json={"kind": "mcp", "name": "Skript", "right": "read"})
    headers = {"Authorization": f"Bearer {api.json()['secret']}"}
    found = client.get("/api/v1/templates", headers=headers, params={"animated": "true", "limit": 50}).json()
    assert found["items"] and all(item["animated"] is True for item in found["items"])
    assert found["total"] == len([item for item in builtin.all_builtin() if item.animated])
    every = client.get("/api/v1/templates", headers=headers, params={"limit": 50}).json()["items"]
    assert {item["animated"] for item in every} == {True, False}

    bearer = {"Authorization": f"Bearer {mcp.json()['secret']}"}
    answer = client.post("/api/mcp", headers=bearer, json={
        "jsonrpc": "2.0", "id": 1, "method": "tools/call",
        "params": {"name": "search_templates", "arguments": {"animated": True, "limit": 5}}})
    items = answer.json()["result"]["structuredContent"]["items"]
    assert len(items) == 5 and all(item["animated"] is True for item in items)
    listed = client.post("/api/mcp", headers=bearer,
                         json={"jsonrpc": "2.0", "id": 2, "method": "tools/list"}).json()["result"]["tools"]
    schemas = {tool["name"]: tool["inputSchema"]["properties"] for tool in listed}
    assert "animated" in schemas["search_templates"]
