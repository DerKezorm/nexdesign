"""Finding templates: every word counts, in any order; a typo is forgiven; the words of both languages find a template;
the exact finds come before the near ones."""

from __future__ import annotations

import time

from fastapi.testclient import TestClient

from app.models import Account
from app.services import builtin, search_words, templates


def _ids(client: TestClient, query: str) -> list[str]:
    """Every find, page by page."""
    found: list[str] = []
    while True:
        page = client.get("/api/templates", params={"q": query, "limit": 200, "offset": len(found)}).json()
        found += [item["id"] for item in page["items"]]
        if not page["items"] or len(found) >= page["total"]:
            return found


def test_every_word_counts_in_any_order(client: TestClient, operator: Account) -> None:
    both = _ids(client, "Markt Weihnachten")
    assert "b-226-feiertag-weihnachtsmarkt" in both
    assert set(both) == set(_ids(client, "Weihnachten Markt"))
    # Each word narrows: the two together find fewer than either alone.
    assert set(both) < set(_ids(client, "Weihnachten")) and set(both) < set(_ids(client, "Markt"))
    assert _ids(client, "Weihnachten Zahnarztpraxis") == []


def test_a_typo_is_forgiven_and_exact_finds_come_first(client: TestClient, operator: Account) -> None:
    exact = {item.id for item in builtin.all_builtin() if "weihnachten" in templates._builtin_text(item)}
    assert len(exact) > 10
    # Searched right, the templates with the word come first, then the ones with a near word ("Weihnachtsfeier").
    right = _ids(client, "Weihnachten")
    assert set(right[: len(exact)]) == exact and len(right) > len(exact)
    assert exact <= set(_ids(client, "Weinachten"))
    assert exact <= set(_ids(client, "weihnahcten"))  # two letters swapped
    # A template that carries the typo itself is an exact find and stands before the near ones.
    made = client.post("/api/designs", json={"name": "Karte", "format_key": "instagram-post"}).json()
    own = client.post("/api/templates", json={"design_id": made["id"], "name": "Weinachten im Verein", "occasion": "club"})
    assert own.status_code == 201, own.text
    found = _ids(client, "Weinachten")
    assert found[0] == own.json()["id"] and exact <= set(found[1:])


def test_short_words_and_motion_words_are_taken_as_they_are() -> None:
    assert search_words.allowed("clip") == 0 and search_words.allowed("markt") == 1 and search_words.allowed("weinachten") == 2
    assert search_words.near("clip", {"client", "clips"}) == frozenset()
    assert search_words.near("weinachten", {"weihnachten", "wein"}) == {"weihnachten"}
    assert search_words.near("weihnacht", {"weihnachtsmarkt"}) == frozenset()  # contained exactly: no near word
    assert search_words.near("weinacht", {"weihnachtsmarkt"}) == {"weihnachtsmarkt"}  # the start of a word


def test_both_languages_find_a_template(client: TestClient, operator: Account) -> None:
    german = client.get("/api/templates", params={"q": "christmas market"}).json()["items"]
    assert "b-226-feiertag-weihnachtsmarkt" in {item["id"] for item in german}
    assert all(item["name"] for item in german)


def test_a_search_over_every_template_stays_quick(client: TestClient, operator: Account) -> None:
    assert len(builtin.all_builtin()) >= 1000
    templates._NEAR_BUILTIN.clear()
    began = time.perf_counter()
    for query in ("Weinachten", "Geburstag Einladung", "Sommerfest Verein", "christmas"):
        client.get("/api/templates", params={"q": query})
    assert time.perf_counter() - began < 8  # generous for a busy machine; about 0.3 s each when measured
