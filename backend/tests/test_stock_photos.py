"""Stock photos: keys and their check, the search over three services, previews through the server and
taking a photo with its origin. The services are stand-ins (``httpx.MockTransport``); nothing leaves the machine."""

from __future__ import annotations

import io
import time
from collections.abc import Callable, Iterator
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.models import Account
from app.services import outside, settings_service, stock
from tests.conftest import make_account, new_client


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (200, 90, 20)).save(out, "PNG")
    return out.getvalue()


PNG = _png()

OPENVERSE_ITEM = {
    "id": "ov-1", "title": "Herbstwald", "creator": "Jana Berg", "creator_url": "https://example.org/jana",
    "license": "by", "license_version": "4.0", "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "foreign_landing_url": "https://example.org/photo/1", "url": "https://files.example.org/ov-1.png",
    "thumbnail": "https://api.openverse.org/v1/images/ov-1/thumb/", "width": 1200, "height": 800,
}
OPENVERSE_NC = {**OPENVERSE_ITEM, "id": "ov-2", "license": "by-nc"}
PEXELS_ITEM = {
    "id": 42, "width": 3000, "height": 2000, "url": "https://www.pexels.com/photo/42/", "photographer": "J. Berg",
    "photographer_url": "https://www.pexels.com/@jberg", "alt": "Wald",
    "src": {"original": "https://images.pexels.com/photos/42/original.png", "medium": "https://images.pexels.com/photos/42/m.png"},
}
UNSPLASH_ITEM = {
    "id": "u-7", "width": 4000, "height": 3000, "alt_description": "Wald im Nebel",
    "urls": {"small": "https://images.unsplash.com/photo-7?w=400", "full": "https://images.unsplash.com/photo-7"},
    "user": {"name": "Ola Nord", "links": {"html": "https://unsplash.com/@ola"}},
    "links": {"html": "https://unsplash.com/photos/u-7", "download_location": "https://api.unsplash.com/photos/u-7/download"},
}


PIXABAY_KEY = "1234567-aaaaaaaa1234"
PIXABAY_ITEM = {
    "id": 195893, "pageURL": "https://pixabay.com/photos/blossom-195893/", "type": "photo", "tags": "Blüte, Baum",
    "previewURL": "https://cdn.pixabay.com/photo/2013/10/15/blossom-195893_150.jpg",
    "webformatURL": "https://pixabay.com/get/35bbf209e13e39d2_640.jpg",
    "largeImageURL": "https://pixabay.com/get/ed6a99fd0a76647_1280.jpg", "imageWidth": 4000, "imageHeight": 2250,
    "user": "Josch13", "user_id": 48777,
}


class Services:
    """The three services and the picture hosts as one stand-in; ``asked`` lists every address that was asked."""

    def __init__(self) -> None:
        self.asked: list[str] = []
        self.keys = {"pexels": "pexels-good-key-3f9a", "unsplash": "unsplash-good-key-77ab"}
        self.down: set[str] = set()
        self.limited = False

    def __call__(self, request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        self.asked.append(url)
        host = request.url.host
        if host == "api.openverse.org":
            if "openverse" in self.down:
                return httpx.Response(503)
            if request.url.path.endswith("/thumb/"):
                return httpx.Response(200, content=PNG, headers={"content-type": "image/png"})
            if request.url.path.startswith("/v1/images/ov-1"):
                return httpx.Response(200, json=OPENVERSE_ITEM)
            return httpx.Response(200, json={"results": [OPENVERSE_ITEM, OPENVERSE_NC], "page_count": 3})
        if host == "api.pexels.com":
            if "pexels" in self.down:
                raise httpx.ConnectTimeout("down")
            if request.headers.get("authorization") != self.keys["pexels"]:
                return httpx.Response(401)
            if request.url.path.startswith("/v1/photos/"):
                return httpx.Response(200, json=PEXELS_ITEM)
            return httpx.Response(200, json={"photos": [PEXELS_ITEM], "next_page": None})
        if host == "api.unsplash.com":
            if self.limited:
                return httpx.Response(403, text="Rate Limit Exceeded", headers={"x-ratelimit-remaining": "0"})
            if request.headers.get("authorization") != f"Client-ID {self.keys['unsplash']}":
                return httpx.Response(401)
            if request.url.path.endswith("/download"):
                return httpx.Response(200, json={"url": "x"})
            if request.url.path.startswith("/photos/u-7"):
                return httpx.Response(200, json=UNSPLASH_ITEM)
            if request.url.path == "/photos":
                return httpx.Response(200, json=[UNSPLASH_ITEM])
            return httpx.Response(200, json={"results": [UNSPLASH_ITEM], "total_pages": 1})
        if host == "pixabay.com" and request.url.path == "/api/":
            if request.url.params.get("key") != PIXABAY_KEY:
                return httpx.Response(400, text="[ERROR 400] Invalid or missing API key (https://pixabay.com/api/docs/).")
            if request.url.params.get("id"):
                return httpx.Response(200, json={"totalHits": 1, "hits": [PIXABAY_ITEM]})
            poor = {**PIXABAY_ITEM, "id": 1, "isLowQuality": True}
            return httpx.Response(200, json={"totalHits": 120, "hits": [PIXABAY_ITEM, poor]})
        if host in ("files.example.org", "images.pexels.com", "images.unsplash.com", "pixabay.com", "cdn.pixabay.com"):
            return httpx.Response(200, content=PNG, headers={"content-type": "image/png"})
        return httpx.Response(404)


@pytest.fixture
def services(monkeypatch: pytest.MonkeyPatch) -> Iterator[Services]:
    fake = Services()
    monkeypatch.setattr(stock, "TRANSPORT", httpx.MockTransport(fake))
    monkeypatch.setattr(stock, "public_host", lambda host: True)
    monkeypatch.setattr(outside, "reachable", lambda: True)
    stock.forget()
    yield fake
    stock.forget()


def _design(client: TestClient) -> str:
    made = client.post("/api/designs", json={"name": "Wald", "format_key": "instagram-post"})
    assert made.status_code == 201, made.text
    return made.json()["id"]


def _keys(client: TestClient, services: Services) -> None:
    for name, key in services.keys.items():
        answer = client.put(f"/api/server/stock/{name}", json={"key": key})
        assert answer.status_code == 200, answer.text


def test_a_key_is_checked_at_once_and_shown_with_four_characters(
        client: TestClient, operator: Account, services: Services) -> None:
    answer = client.put("/api/server/stock/pexels", json={"key": " pexels-good-key-3f9a "})
    shown = answer.json()["services"]["pexels"]
    assert shown == {"set": True, "last4": "3f9a", "state": "ok"}
    assert "pexels-good-key" not in answer.text
    # A key the service does not know.
    refused = client.put("/api/server/stock/unsplash", json={"key": "wrong"}).json()["services"]["unsplash"]
    assert refused["state"] == "refused"
    # The service is not reached; the key stays and waits.
    services.down.add("pexels")
    waiting = client.put("/api/server/stock/pexels", json={"key": "aaaaaaaa1234"}).json()["services"]["pexels"]
    assert waiting == {"set": True, "last4": "1234", "state": "pending"}
    # Unsplash's hour is used up (403 "Rate Limit Exceeded"): the key waits instead of being refused.
    services.limited = True
    busy = client.put("/api/server/stock/unsplash", json={"key": services.keys["unsplash"]}).json()["services"]
    assert busy["unsplash"]["state"] == "pending"
    services.limited = False
    assert client.put("/api/server/stock/unsplash", json={"key": services.keys["unsplash"]}).json()[
        "services"]["unsplash"]["state"] == "ok"
    services.limited = True
    found = client.get("/api/stock/search", params={"q": "Wald", "sources": "unsplash"}).json()
    assert found["failed"] == ["unsplash"]
    assert client.get("/api/server/stock").json()["services"]["unsplash"]["state"] == "ok"
    services.limited = False
    # The key lies sealed.
    with SessionLocal() as db:
        assert "aaaaaaaa" not in str(settings_service.get(db, "stock_keys"))
    # Removing.
    gone = client.put("/api/server/stock/pexels", json={"key": ""}).json()["services"]["pexels"]
    assert gone == {"set": False, "last4": "", "state": None}


def test_the_card_is_for_the_operator_only(client: TestClient, operator: Account, services: Services) -> None:
    with new_client(make_account("mia")) as member:
        assert member.get("/api/server/stock").status_code == 403
        assert member.put("/api/server/stock/pexels", json={"key": "x"}).status_code == 403
        assert member.get("/api/stock/sources").json() == {"sources": ["openverse"], "online": True}


def test_the_search_mixes_the_services_and_leaves_out_other_licences(
        client: TestClient, operator: Account, services: Services) -> None:
    assert client.get("/api/stock/sources").json()["sources"] == ["openverse"]
    _keys(client, services)
    assert client.get("/api/stock/sources").json()["sources"] == ["openverse", "pexels", "unsplash"]
    found = client.get("/api/stock/search", params={"q": "  Wald  "}).json()
    assert [item["source"] for item in found["items"]] == ["openverse", "pexels", "unsplash"], "one by one"
    assert found["failed"] == [] and found["more"] is True
    openverse, pexels, unsplash = found["items"]
    assert openverse["license"] == "CC BY 4.0" and openverse["author"] == "Jana Berg"
    assert openverse["thumb"].startswith("/api/stock/thumb?") and pexels["thumb"].startswith("/api/stock/thumb?")
    assert unsplash["thumb"] == "https://images.unsplash.com/photo-7?w=400", "Unsplash from its own address"
    assert "utm_source=nexdesign" in unsplash["author_url"]
    # Only some services.
    only = client.get("/api/stock/search", params={"q": "Wald", "sources": "pexels"}).json()
    assert [item["source"] for item in only["items"]] == ["pexels"]
    # The answer is kept: asking again asks nobody.
    before = len(services.asked)
    client.get("/api/stock/search", params={"q": "wald"})
    assert len(services.asked) == before
    # Without a word: photos to browse, curated ones of the keyed services.
    shown = client.get("/api/stock/search", params={"q": "   "}).json()
    assert [item["source"] for item in shown["items"]] == ["pexels", "unsplash"]
    asked = services.asked[before:]
    assert any("/v1/curated" in url for url in asked) and any(url.split("?")[0].endswith("api.unsplash.com/photos") for url in asked)
    assert not any("openverse" in url for url in asked), "Openverse only where no service has a key"


def test_without_a_word_and_without_keys_openverse_shows_its_featured_word(
        client: TestClient, operator: Account, services: Services) -> None:
    shown = client.get("/api/stock/search").json()
    assert [item["source"] for item in shown["items"]] == ["openverse"]
    assert any("openverse" in url and f"q={stock.FEATURED_WORD}" in url for url in services.asked)


def test_a_service_that_does_not_answer_is_named_and_the_others_show(
        client: TestClient, operator: Account, services: Services) -> None:
    _keys(client, services)
    services.down.add("pexels")
    found = client.get("/api/stock/search", params={"q": "See"}).json()
    assert found["failed"] == ["pexels"]
    assert {item["source"] for item in found["items"]} == {"openverse", "unsplash"}


def test_a_key_refused_later_is_marked(client: TestClient, operator: Account, services: Services) -> None:
    _keys(client, services)
    services.keys["unsplash"] = "changed"
    found = client.get("/api/stock/search", params={"q": "Berg"}).json()
    assert "unsplash" in found["failed"] and "unsplash" not in found["sources"]
    assert client.get("/api/server/stock").json()["services"]["unsplash"]["state"] == "refused"


def test_without_internet_the_search_says_so(
        client: TestClient, operator: Account, services: Services, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(outside, "reachable", lambda: False)
    answer = client.get("/api/stock/search", params={"q": "Wald"})
    assert answer.status_code == 503 and answer.json()["detail"]["code"] == "stock_offline"


def test_previews_come_only_signed_and_from_known_hosts(
        client: TestClient, operator: Account, services: Services) -> None:
    found = client.get("/api/stock/search", params={"q": "Wald"}).json()
    address = found["items"][0]["thumb"]
    shown = client.get(address)
    assert shown.status_code == 200 and shown.headers["content-type"] == "image/png"
    assert client.get(address.replace("&s=", "&s=0")).status_code == 404
    other = "http://10.0.0.1/secret.png"
    assert client.get("/api/stock/thumb", params={"u": other, "s": stock._sign(other)}).status_code == 404


def test_taking_keeps_the_photo_with_its_origin_and_reports_unsplash(
        client: TestClient, operator: Account, services: Services) -> None:
    _keys(client, services)
    design = _design(client)
    for source, photo in (("openverse", "ov-1"), ("pexels", "42"), ("unsplash", "u-7")):
        taken = client.post("/api/stock/take", json={"source": source, "id": photo, "design": design})
        assert taken.status_code == 201, taken.text
        image = taken.json()
        assert image["source"] == source and image["origin"]["service"] == source
    assert "https://api.unsplash.com/photos/u-7/download" in services.asked, "Unsplash hears of the download"
    listed = client.get("/api/images").json()
    items = listed["items"] if isinstance(listed, dict) else listed
    by_source = {item["source"]: item for item in items}
    assert by_source["openverse"]["origin"]["license"] == "CC BY 4.0"
    assert by_source["openverse"]["credit"] == "Jana Berg"
    assert by_source["pexels"]["origin"]["author"] == "J. Berg"


def test_a_photo_from_a_search_of_openverse_is_taken_without_asking_again(
        client: TestClient, operator: Account, services: Services) -> None:
    design = _design(client)
    assert client.get("/api/stock/search", params={"q": "wald"}).status_code == 200
    services.asked.clear()
    taken = client.post("/api/stock/take", json={"source": "openverse", "id": "ov-1", "design": design})
    assert taken.status_code == 201, taken.text
    assert taken.json()["origin"]["author"] == "Jana Berg"
    assert services.asked == ["https://files.example.org/ov-1.png"], "only the picture itself is fetched"


def test_a_photo_that_does_not_come_leaves_nothing(
        client: TestClient, operator: Account, services: Services, monkeypatch: pytest.MonkeyPatch) -> None:
    design = _design(client)
    monkeypatch.setattr(stock, "public_host", lambda host: False)
    taken = client.post("/api/stock/take", json={"source": "openverse", "id": "ov-1", "design": design})
    assert taken.status_code == 502 and taken.json()["detail"]["code"] == "stock_not_taken"
    listed = client.get("/api/images").json()
    assert not (listed["items"] if isinstance(listed, dict) else listed)


def test_taking_needs_the_right_to_change_the_design(
        client: TestClient, operator: Account, services: Services) -> None:
    design = _design(client)
    with new_client(make_account("ola")) as other:
        taken = other.post("/api/stock/take", json={"source": "openverse", "id": "ov-1", "design": design})
        assert taken.status_code in (403, 404)


def test_the_origin_is_cleaned(client: TestClient, operator: Account) -> None:
    from app.services import images

    clean: Callable[[Any], Any] = images.clean_origin
    assert clean({"service": "evil", "author": "x"}) is None
    kept = clean({"service": "pexels", "author": "A", "author_url": "javascript:alert(1)", "extra": "y"})
    assert kept == {"service": "pexels", "author": "A"} or kept.get("author_url", "") == ""


def test_pixabay_is_a_fourth_service_with_its_own_rules(
        client: TestClient, operator: Account, services: Services) -> None:
    """Pixabay: a free key like Pexels and Unsplash; previews through the server, answers kept a
    day, the word in the person's language, the source under every hit, the picture onto the server."""
    refused = client.put("/api/server/stock/pixabay", json={"key": "wrong"}).json()["services"]["pixabay"]
    assert refused["state"] == "refused"
    shown = client.put("/api/server/stock/pixabay", json={"key": PIXABAY_KEY}).json()["services"]["pixabay"]
    assert shown == {"set": True, "last4": "1234", "state": "ok"}
    assert client.get("/api/stock/sources").json()["sources"] == ["openverse", "pixabay"]
    with SessionLocal() as db:
        db.get(Account, operator.id).language = "de"
        db.commit()
    found = client.get("/api/stock/search", params={"q": "Blüte", "sources": "pixabay"}).json()
    assert [item["id"] for item in found["items"]] == ["195893"], "poor pictures stay out"
    hit = found["items"][0]
    assert hit["source"] == "pixabay" and hit["author"] == "Josch13" and hit["license"] == "Pixabay"
    assert hit["author_url"] == "https://pixabay.com/users/Josch13-48777/" and found["more"] is True
    assert hit["thumb"].startswith("/api/stock/thumb?"), "never hotlinked"
    asked = [url for url in services.asked if "pixabay.com/api/" in url and "q=" in url]
    assert "lang=de" in asked[-1] and "safesearch=true" in asked[-1]
    assert client.get(hit["thumb"]).status_code == 200
    # Answers are kept a day (Pixabay's rule), not ten minutes.
    stock._cache[next(mark for mark in stock._cache if mark[0] == "pixabay")] = (
        time.monotonic() - 3 * 3600, *stock._cache[next(mark for mark in stock._cache if mark[0] == "pixabay")][1:])
    before = len(services.asked)
    client.get("/api/stock/search", params={"q": "blüte", "sources": "pixabay"})
    assert len(services.asked) == before
    # Taking it asks Pixabay nothing more and keeps the picture on the server with its origin.
    design = _design(client)
    taken = client.post("/api/stock/take", json={"source": "pixabay", "id": "195893", "design": design})
    assert taken.status_code == 201, taken.text
    assert not any("pixabay.com/api/" in url for url in services.asked[before:])
    assert services.asked[-1] == PIXABAY_ITEM["largeImageURL"]
    assert taken.json()["origin"]["service"] == "pixabay" and taken.json()["origin"]["author"] == "Josch13"
    # Without the remembered answer (and without the copy in "Meine Bilder") it asks by id.
    assert client.delete(f"/api/images/{taken.json()['id']}").status_code in (200, 204)
    stock.forget()
    again = client.post("/api/stock/take", json={"source": "pixabay", "id": "195893", "design": design})
    assert again.status_code == 201 and any("id=195893" in url for url in services.asked)


def test_a_photo_taken_before_comes_from_my_images_and_asks_no_service(
        client: TestClient, operator: Account, services: Services) -> None:
    """The services limit their requests, so a photo the account already has is not fetched
    again; the side part's "In Meine Bilder" takes a hit without placing it (same call)."""
    _keys(client, services)
    design = _design(client)
    first = client.post("/api/stock/take", json={"source": "unsplash", "id": "u-7", "design": design}).json()
    assert first["kept"] is False and first["origin"]["photo_id"] == "u-7"
    before = len(services.asked)
    again = client.post("/api/stock/take", json={"source": "unsplash", "id": "u-7", "design": design}).json()
    assert again["kept"] is True and again["id"] == first["id"]
    assert services.asked[before:] == [], "nothing asked, nothing reported, nothing fetched"
    listed = client.get("/api/images").json()
    items = listed["items"] if isinstance(listed, dict) else listed
    assert len([item for item in items if item["source"] == "unsplash"]) == 1, "no second copy"
    # Another photo, another service with a look-alike id: fetched as usual.
    other = client.post("/api/stock/take", json={"source": "pexels", "id": "42", "design": design}).json()
    assert other["kept"] is False
    # Even without a way out, a kept photo still comes.
    services.down.add("openverse")
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(outside, "reachable", lambda: False)
        offline = client.post("/api/stock/take", json={"source": "unsplash", "id": "u-7", "design": design})
        assert offline.status_code == 201 and offline.json()["kept"] is True
    # A deleted copy no longer counts: the photo is fetched again.
    assert client.delete(f"/api/images/{first['id']}").status_code in (200, 204)
    fresh = client.post("/api/stock/take", json={"source": "unsplash", "id": "u-7", "design": design}).json()
    assert fresh["kept"] is False and fresh["id"] != first["id"]
    # Somebody else has their own copy.
    with new_client(make_account("ole")) as ole:
        own = _design(ole)
        theirs = ole.post("/api/stock/take", json={"source": "unsplash", "id": "u-7", "design": own}).json()
        assert theirs["kept"] is False


def test_a_refused_key_can_be_checked_again(client: TestClient, operator: Account, services: Services) -> None:
    """A key once marked unknown (say during Unsplash's used-up hour, before that counted as busy) is asked about
    again only on "Erneut prüfen"."""
    _keys(client, services)
    services.keys["unsplash"] = "something-else"
    client.get("/api/stock/search", params={"q": "Wald", "sources": "unsplash"})
    assert client.get("/api/server/stock").json()["services"]["unsplash"]["state"] == "refused"
    services.keys["unsplash"] = "unsplash-good-key-77ab"
    again = client.post("/api/server/stock/unsplash/check").json()["services"]["unsplash"]
    assert again["state"] == "ok"
    assert client.post("/api/server/stock/openverse/check").status_code == 404
    with new_client(make_account("mia")) as member:
        assert member.post("/api/server/stock/unsplash/check").status_code == 403
