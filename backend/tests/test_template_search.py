"""Finding templates: every word counts, in any order; a typo is forgiven, but only within whole words of the same
first letter; accents do not count; the words of both languages find a template; the exact finds come before the near
ones; a search of punctuation alone finds nothing."""

from __future__ import annotations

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
    assert set(right[: len(exact)]) == exact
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


def test_a_typo_is_forgiven_only_within_a_whole_word_of_the_same_first_letter() -> None:
    # The start of a longer word with a typo is another word.
    assert search_words.near("party", {"partner"}) == frozenset()
    assert search_words.near("markt", {"marketing"}) == frozenset()
    assert search_words.near("sommer", {"sommelier"}) == frozenset()
    assert search_words.near("weinacht", {"weihnachtsmarkt"}) == frozenset()
    # Another first letter is another word.
    assert search_words.near("kinder", {"rinder"}) == frozenset()
    # Two neighbours swapped are one typo.
    assert search_words.near("feier", {"fieer"}) == {"fieer"}
    assert search_words.near("geburstag", {"geburtstag"}) == {"geburtstag"}


def test_accents_do_not_count_and_punctuation_alone_finds_nothing(client: TestClient, operator: Account) -> None:
    made = client.post("/api/designs", json={"name": "Karte", "format_key": "instagram-post"}).json()
    own = client.post("/api/templates", json={"design_id": made["id"], "name": "Café am Hafen", "occasion": "gastro"})
    assert own.status_code == 201, own.text
    assert own.json()["id"] in _ids(client, "cafe hafen")
    assert own.json()["id"] in _ids(client, "CAFÉ")
    nothing = client.get("/api/templates", params={"q": "!!!"}).json()
    assert nothing["items"] == [] and nothing["total"] == 0


def test_both_languages_find_a_template(client: TestClient, operator: Account) -> None:
    german = client.get("/api/templates", params={"q": "christmas market"}).json()["items"]
    assert "b-226-feiertag-weihnachtsmarkt" in {item["id"] for item in german}
    assert all(item["name"] for item in german)


def test_a_filtered_search_leaves_the_unfiltered_one_whole(client: TestClient, operator: Account) -> None:
    exact = {item.id for item in builtin.all_builtin() if "weihnachten" in templates._builtin_text(item)}
    templates._shipped().near.clear()
    # Among the birthday templates nothing is near "Weinachten"; the next search, without a filter, still finds all.
    assert client.get("/api/templates", params={"q": "Weinachten", "occasion": "birthday"}).json()["items"] == []
    assert exact <= set(_ids(client, "Weinachten"))


def test_the_built_in_words_are_gathered_once_and_their_near_words_kept(client: TestClient, operator: Account, monkeypatch) -> None:
    every = templates._shipped()
    assert templates._shipped() is every
    every.near.clear()
    looked: list[str] = []
    real = search_words.near

    def counting(word: str, vocabulary: object) -> frozenset[str]:
        if vocabulary is every.vocabulary:
            looked.append(word)
        return real(word, vocabulary)  # type: ignore[arg-type]

    monkeypatch.setattr(search_words, "near", counting)
    client.get("/api/templates", params={"q": "Geburstag Einladung"})
    client.get("/api/templates", params={"q": "Einladung Geburstag", "occasion": "birthday"})
    assert sorted(looked) == ["einladung", "geburstag"]
