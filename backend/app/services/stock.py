"""Stock photos: Openverse without a key, Pexels, Pixabay and Unsplash with the operator's free keys.

* **The keys** lie sealed in the setting ``stock_keys`` (``{service: {key, state, checked_at}}``); a key is checked the
  moment it is saved: ``ok`` ("geprüft, an"), ``refused`` ("… kennt diesen Schlüssel nicht.") or
  ``pending`` (the service was not reached; the key stays and is checked again later). Only ``ok`` switches a service
  on for every account. A service that refuses a key later is marked ``refused``. The operator only ever
  sees four characters of a key.
* **What goes out:** the search word goes from the server to the services; the browser asks
  only nexdesign. Previews of Openverse and Pexels come through the server (``thumb``, signed addresses of known
  hosts only), so do Pixabay's (its rules allow its addresses only for showing search results).
  Unsplash wants its pictures shown from its own addresses, so the browser loads its previews from
  ``images.unsplash.com``; search and taking still go through the server.
* **Taking a photo**: the server asks the service again for the photo by its id (the page sends no
  addresses), reports the download to Unsplash, fetches the full picture (50 MB at most, never from a private
  address) and keeps it like an upload, with its origin, in "Meine Bilder". Openverse lists only CC0, public
  domain and CC BY.
* **Ohne Internet**: a search answers ``stock_offline`` while the server has no way out.
"""

from __future__ import annotations

import hashlib
import hmac
import ipaddress
import json
import logging
import socket
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from typing import Any
from urllib.parse import quote, urlencode, urlsplit

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..errors import error
from ..models_media import DesignImage
from ..security import decrypt_secret, encrypt_secret, server_key
from . import images, outside, settings_service

logger = logging.getLogger("nexdesign.stock")

SERVICES = ("openverse", "pexels", "pixabay", "unsplash")
KEYED = ("pexels", "pixabay", "unsplash")
NAMES = {"openverse": "Openverse", "pexels": "Pexels", "pixabay": "Pixabay", "unsplash": "Unsplash"}
#: Where the services answer; the tests point them at a stand-in.
BASES = {"openverse": "https://api.openverse.org", "pexels": "https://api.pexels.com", "pixabay": "https://pixabay.com",
         "unsplash": "https://api.unsplash.com"}
#: The hosts a preview may come from through the server.
THUMB_HOSTS = ("images.pexels.com", "api.openverse.org", "pixabay.com", "cdn.pixabay.com")
#: The languages Pixabay understands a search word in (its documentation); others search in English.
PIXABAY_LANGS = frozenset(("cs", "da", "de", "en", "es", "fr", "id", "it", "hu", "nl", "no", "pl", "pt", "ro", "sk",
                           "fi", "sv", "tr", "vi", "th", "bg", "ru", "el", "ja", "ko", "zh"))
#: Openverse licences nexdesign shows, as Openverse names them.
OPENVERSE_LICENSES = ("cc0", "pdm", "by")
PER_PAGE = 20
TIMEOUT = 8.0
#: Openverse is often slow without an account: answers can take 12 to 14 s, so it gets longer.
TIMEOUTS = {"openverse": 20.0}
#: What the side part shows before a word is typed (like a shop window): Pexels' curated photos, Unsplash's editorial
#: feed, and only where neither has a key, Openverse for this word.
FEATURED_WORD = "nature"
THUMB_MAX = 5 * 1024 * 1024
#: Unsplash's guidelines: links back to the author and to Unsplash carry the app's name.
UTM = "utm_source=nexdesign&utm_medium=referral"
AGENT = "nexdesign (self-hosted design tool)"
#: Tests replace this with a ``httpx.MockTransport``.
TRANSPORT: httpx.BaseTransport | None = None
KEY_CONTEXT = "stock-key"
RECHECK_SECONDS = 600


class Unanswered(Exception):
    """The service did not answer in time, is down or at its limit."""


class Refused(Exception):
    """The service does not take the key."""


def _client(timeout: float = TIMEOUT) -> httpx.Client:
    return httpx.Client(timeout=timeout, transport=TRANSPORT, headers={"User-Agent": AGENT}, follow_redirects=False)


# ---- Keys ------------------------------------------------------------------------------------------------------------


def _keys(db: Session) -> dict[str, dict[str, Any]]:
    value = settings_service.get(db, "stock_keys")
    value = value if isinstance(value, dict) else {}
    return {name: dict(value.get(name) or {}) for name in KEYED}


def _save_keys(db: Session, keys: dict[str, dict[str, Any]]) -> None:
    settings_service.save(db, {"stock_keys": keys})


def key_of(db: Session, service: str) -> str:
    sealed = _keys(db).get(service, {}).get("key") or ""
    return decrypt_secret(sealed, KEY_CONTEXT) if sealed else ""


def _now() -> str:
    return datetime.now(UTC).isoformat()


def card(db: Session) -> dict[str, Any]:
    """The card "Stockfotos" for the operator: per keyed service four characters of the key and its state."""
    out: dict[str, Any] = {}
    for name, entry in _keys(db).items():
        key = decrypt_secret(entry.get("key") or "", KEY_CONTEXT) if entry.get("key") else ""
        out[name] = {"set": bool(key), "last4": key[-4:] if key else "", "state": entry.get("state") if key else None}
    return {"services": out}


def check(service: str, key: str) -> str:
    """``ok``, ``refused`` or ``pending`` (not reached)."""
    try:
        if service == "pexels":
            _get_json(f"{BASES['pexels']}/v1/search", {"query": "nature", "per_page": 1}, {"Authorization": key})
        elif service == "pixabay":
            _get_json(f"{BASES['pixabay']}/api/", {"key": key, "q": "nature", "per_page": 3})
        else:
            _get_json(f"{BASES['unsplash']}/photos", {"per_page": 1}, {"Authorization": f"Client-ID {key}"})
    except Refused:
        return "refused"
    except Unanswered:
        return "pending"
    return "ok"


def recheck(db: Session, service: str) -> dict[str, Any]:
    """Checks a saved key again at once ("Erneut prüfen"): a key once refused is never asked about on its own."""
    if service not in KEYED:
        raise error("not_found", "Not found.", 404)
    key = key_of(db, service)
    if key:
        keys = _keys(db)
        keys[service].update(state=check(service, key), checked_at=_now())
        _save_keys(db, keys)
    return card(db)


def set_key(db: Session, service: str, key: str) -> dict[str, Any]:
    """Saves (or with an empty key removes) a key and checks it at once."""
    if service not in KEYED:
        raise error("not_found", "Not found.", 404)
    key = "".join(ch for ch in key if ch.isprintable() and not ch.isspace())[:200]
    keys = _keys(db)
    if not key:
        keys[service] = {}
    else:
        keys[service] = {"key": encrypt_secret(key, KEY_CONTEXT), "state": check(service, key), "checked_at": _now()}
    _save_keys(db, keys)
    return card(db)


def _mark(db: Session, service: str, state: str) -> None:
    keys = _keys(db)
    if keys.get(service, {}).get("key") and keys[service].get("state") != state:
        keys[service]["state"] = state
        keys[service]["checked_at"] = _now()
        _save_keys(db, keys)


_rechecking: set[str] = set()


def _recheck_later(service: str) -> None:
    """A key saved while its service was not reached is checked again in the background."""
    if service in _rechecking:
        return
    _rechecking.add(service)

    def run() -> None:
        from ..db import SessionLocal

        try:
            with SessionLocal() as db:
                key = key_of(db, service)
                if key:
                    state = check(service, key)
                    if state != "pending":
                        _mark(db, service, state)
                    else:
                        keys = _keys(db)
                        keys[service]["checked_at"] = _now()
                        _save_keys(db, keys)
        finally:
            _rechecking.discard(service)

    threading.Thread(target=run, daemon=True).start()


def sources(db: Session) -> list[str]:
    """The services switched on for every account: Openverse always, the others with a key that was taken."""
    on = ["openverse"]
    for name, entry in _keys(db).items():
        if not entry.get("key"):
            continue
        if entry.get("state") == "ok":
            on.append(name)
        elif entry.get("state") == "pending":
            checked = entry.get("checked_at") or ""
            try:
                age = (datetime.now(UTC) - datetime.fromisoformat(checked)).total_seconds()
            except ValueError:
                age = RECHECK_SECONDS
            if age >= RECHECK_SECONDS:
                _recheck_later(name)
    return [name for name in SERVICES if name in on]


# ---- Asking the services ---------------------------------------------------------------------------------------------


def _limited(answer: httpx.Response) -> bool:
    """Unsplash answers 403 once the hour's requests are used up: that is a busy service, not a bad key."""
    return answer.headers.get("x-ratelimit-remaining") == "0" or "rate limit" in answer.text[:200].lower()


def _get_json(url: str, params: dict[str, Any], headers: dict[str, str] | None = None, timeout: float = TIMEOUT) -> Any:
    try:
        with _client(timeout) as client:
            answer = client.get(url, params=params, headers=headers or {})
    except httpx.HTTPError as exc:
        raise Unanswered(str(exc)) from exc
    if answer.status_code in (401, 403) and not _limited(answer):
        raise Refused(str(answer.status_code))
    # Pixabay answers a key it does not know with 400 "Invalid or missing API key".
    if answer.status_code == 400 and "api key" in answer.text[:200].lower():
        raise Refused(str(answer.status_code))
    if answer.status_code != 200:
        raise Unanswered(str(answer.status_code))
    try:
        return answer.json()
    except ValueError as exc:
        raise Unanswered("not json") from exc


def _sign(url: str) -> str:
    return hmac.new(server_key(), b"stock-thumb|" + url.encode(), hashlib.sha256).hexdigest()[:32]


def thumb_address(url: str) -> str:
    return f"/api/stock/thumb?{urlencode({'u': url, 's': _sign(url)})}"


def _openverse_license(item: dict[str, Any]) -> tuple[str, str] | None:
    """The licence line as the side part writes it and its address, or None for a licence nexdesign leaves out."""
    license = str(item.get("license") or "").lower()
    if license not in OPENVERSE_LICENSES:
        return None
    version = str(item.get("license_version") or "").strip()
    named = {"cc0": "CC0", "pdm": "PDM", "by": f"CC BY {version}".strip()}[license]
    return named, str(item.get("license_url") or "")


def _openverse(query: str, page: int, key: str) -> tuple[list[dict[str, Any]], bool]:
    data = _get_json(f"{BASES['openverse']}/v1/images/",
                     {"q": query, "page": page, "page_size": PER_PAGE, "license": ",".join(OPENVERSE_LICENSES),
                      "mature": "false"}, timeout=TIMEOUTS["openverse"])
    out = []
    for item in data.get("results") or []:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        found = _openverse_license(item)
        if found is None:
            continue
        thumb = str(item.get("thumbnail") or "")
        if item.get("url"):
            _remember(str(item["id"]), str(item["url"]), {
                "service": "openverse", "author": item.get("creator"), "author_url": item.get("creator_url"),
                "license": found[0], "license_url": found[1], "page_url": item.get("foreign_landing_url"),
            }, str(item.get("title") or "Openverse"))
        out.append({
            "id": str(item["id"]), "source": "openverse", "width": int(item.get("width") or 0),
            "height": int(item.get("height") or 0), "thumb": thumb_address(thumb) if thumb else "",
            "author": str(item.get("creator") or ""), "author_url": str(item.get("creator_url") or ""),
            "license": found[0], "license_url": found[1], "page_url": str(item.get("foreign_landing_url") or ""),
            "title": str(item.get("title") or ""),
        })
    pages = int(data.get("page_count") or 0)
    return out, page < pages


def _pexels(query: str, page: int, key: str) -> tuple[list[dict[str, Any]], bool]:
    if query:
        data = _get_json(f"{BASES['pexels']}/v1/search", {"query": query, "page": page, "per_page": PER_PAGE},
                         {"Authorization": key})
    else:
        data = _get_json(f"{BASES['pexels']}/v1/curated", {"page": page, "per_page": PER_PAGE}, {"Authorization": key})
    out = []
    for item in data.get("photos") or []:
        if not isinstance(item, dict) or not item.get("id"):
            continue
        src = item.get("src") if isinstance(item.get("src"), dict) else {}
        thumb = str(src.get("medium") or src.get("small") or "")
        out.append({
            "id": str(item["id"]), "source": "pexels", "width": int(item.get("width") or 0),
            "height": int(item.get("height") or 0), "thumb": thumb_address(thumb) if thumb else "",
            "author": str(item.get("photographer") or ""), "author_url": str(item.get("photographer_url") or ""),
            "license": "Pexels", "license_url": "https://www.pexels.com/license/",
            "page_url": str(item.get("url") or ""), "title": str(item.get("alt") or ""),
        })
    return out, bool(data.get("next_page"))


def _pixabay_item(item: dict[str, Any]) -> dict[str, Any]:
    user = str(item.get("user") or "")
    user_id = str(item.get("user_id") or "")
    thumb = str(item.get("webformatURL") or item.get("previewURL") or "")
    return {
        "id": str(item["id"]), "source": "pixabay", "width": int(item.get("imageWidth") or 0),
        "height": int(item.get("imageHeight") or 0), "thumb": thumb_address(thumb) if thumb else "",
        "author": user,
        "author_url": str(item.get("userURL") or "")
        or (f"https://pixabay.com/users/{quote(user, safe='')}-{user_id}/" if user and user_id else ""),
        "license": "Pixabay", "license_url": "https://pixabay.com/service/license-summary/",
        "page_url": str(item.get("pageURL") or ""), "title": str(item.get("tags") or ""),
    }


def _pixabay_full(item: dict[str, Any]) -> str:
    """The largest picture the key may have: the original and Full HD only with Pixabay's full access, else 1280 px."""
    return str(item.get("imageURL") or item.get("fullHDURL") or item.get("largeImageURL") or "")


def _pixabay(query: str, page: int, key: str, lang: str = "en") -> tuple[list[dict[str, Any]], bool]:
    params: dict[str, Any] = {"key": key, "page": page, "per_page": PER_PAGE, "safesearch": "true",
                              "lang": lang if lang in PIXABAY_LANGS else "en"}
    if query:
        params["q"] = query[:100]
    else:
        params["editors_choice"] = "true"
    data = _get_json(f"{BASES['pixabay']}/api/", params)
    out = []
    for item in data.get("hits") or []:
        # Pixabay marks some pictures as poor; a design tool leaves them out.
        if not isinstance(item, dict) or not item.get("id") or item.get("isLowQuality"):
            continue
        shown = _pixabay_item(item)
        full = _pixabay_full(item)
        if full:
            # Taking it then asks Pixabay nothing more (its limits; its rules ask for answers kept a day).
            _remember(f"pixabay-{shown['id']}", full, {
                "service": "pixabay", **{name: shown[name] for name in ("author", "author_url", "license",
                                                                        "license_url", "page_url")},
            }, f"pixabay-{shown['id']}")
        out.append(shown)
    return out, page * PER_PAGE < min(int(data.get("totalHits") or 0), 500)


def _utm(url: str) -> str:
    if not url:
        return ""
    return url + ("&" if "?" in url else "?") + UTM


def _unsplash_item(item: dict[str, Any]) -> dict[str, Any]:
    urls = item.get("urls") if isinstance(item.get("urls"), dict) else {}
    user = item.get("user") if isinstance(item.get("user"), dict) else {}
    links = user.get("links") if isinstance(user.get("links"), dict) else {}
    own = item.get("links") if isinstance(item.get("links"), dict) else {}
    thumb = str(urls.get("small") or "")
    return {
        "id": str(item["id"]), "source": "unsplash", "width": int(item.get("width") or 0),
        "height": int(item.get("height") or 0),
        # Unsplash's previews come from its own address (its guidelines).
        "thumb": thumb if thumb.startswith("https://images.unsplash.com/") else "",
        "author": str(user.get("name") or ""), "author_url": _utm(str(links.get("html") or "")),
        "license": "Unsplash", "license_url": _utm("https://unsplash.com/license"),
        "page_url": _utm(str(own.get("html") or "")), "title": str(item.get("alt_description") or ""),
    }


def _unsplash(query: str, page: int, key: str) -> tuple[list[dict[str, Any]], bool]:
    if not query:
        listed = _get_json(f"{BASES['unsplash']}/photos", {"page": page, "per_page": PER_PAGE},
                           {"Authorization": f"Client-ID {key}"})
        items = [_unsplash_item(item) for item in listed or [] if isinstance(item, dict) and item.get("id")]
        return items, len(items) == PER_PAGE
    data = _get_json(f"{BASES['unsplash']}/search/photos", {"query": query, "page": page, "per_page": PER_PAGE},
                     {"Authorization": f"Client-ID {key}"})
    out = [_unsplash_item(item) for item in data.get("results") or [] if isinstance(item, dict) and item.get("id")]
    return out, page < int(data.get("total_pages") or 0)


ASK = {"openverse": _openverse, "pexels": _pexels, "pixabay": _pixabay, "unsplash": _unsplash}

#: Recent answers per service, word and page: paging back and forth asks nobody twice (and spares the limits).
_cache: OrderedDict[tuple[str, str, int], tuple[float, list[dict[str, Any]], bool]] = OrderedDict()
_cache_lock = threading.Lock()
CACHE_SECONDS = 600
#: Pixabay's rules: "requests must be cached for 24 hours".
CACHE_SECONDS_OF = {"pixabay": 24 * 3600}
CACHE_SIZE = 300


def _asked(service: str, query: str, page: int, key: str, lang: str = "en") -> tuple[list[dict[str, Any]], bool]:
    lang = lang if service == "pixabay" and lang in PIXABAY_LANGS else "en"
    mark = (service, f"{lang}|{query.casefold()}", page)
    with _cache_lock:
        found = _cache.get(mark)
        if found and time.monotonic() - found[0] < CACHE_SECONDS_OF.get(service, CACHE_SECONDS):
            return found[1], found[2]
    items, more = _pixabay(query, page, key, lang) if service == "pixabay" else ASK[service](query, page, key)
    with _cache_lock:
        _cache[mark] = (time.monotonic(), items, more)
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return items, more


#: What a search of Openverse said about each photo: taking it then needs no second question to a service that is often
#: slow. Only from the server's own requests, never from the browser.
_seen: OrderedDict[str, tuple[float, str, dict[str, Any], str]] = OrderedDict()
#: Pixabay's addresses of a picture hold for a day; Openverse's answers are kept as long as the search.
SEEN_SECONDS_OF = {"pixabay": 23 * 3600}
SEEN_SIZE = 3000


def _remember(photo_id: str, url: str, origin: dict[str, Any], name: str) -> None:
    with _cache_lock:
        _seen[photo_id] = (time.monotonic(), url, origin, name)
        _seen.move_to_end(photo_id)
        while len(_seen) > SEEN_SIZE:
            _seen.popitem(last=False)


def _recalled(photo_id: str, service: str = "openverse") -> tuple[str, dict[str, Any], str] | None:
    with _cache_lock:
        found = _seen.get(photo_id)
    if found is None or time.monotonic() - found[0] > SEEN_SECONDS_OF.get(service, CACHE_SECONDS):
        return None
    return found[1], dict(found[2]), found[3]


def forget() -> None:
    with _cache_lock:
        _cache.clear()
        _seen.clear()


def search(db: Session, query: str, wanted: list[str], page: int, lang: str = "en") -> dict[str, Any]:
    """Hits of the chosen services, mixed one by one; a service that does not answer is named in
    ``failed`` and the others still show. Without a word the side part shows photos to browse: curated ones of the
    services with a key, Openverse for ``FEATURED_WORD`` only where none has one."""
    query = " ".join(query.split())[:200]
    on = sources(db)
    chosen = [name for name in on if name in wanted] if wanted else on
    if not query:
        keyed = [name for name in chosen if name in KEYED]
        chosen = keyed or [name for name in chosen if name == "openverse"]
    if not chosen:
        return {"items": [], "failed": [], "more": False, "sources": on}
    if not outside.reachable():
        raise error("stock_offline", "No connection to the outside. Stock photos come back once it is.", 503)
    keys = {name: key_of(db, name) for name in chosen if name in KEYED}
    results: dict[str, tuple[list[dict[str, Any]], bool]] = {}
    failed: list[str] = []
    refused: list[str] = []

    def one(name: str) -> tuple[str, Any]:
        try:
            word = FEATURED_WORD if not query and name == "openverse" else query
            return name, _asked(name, word, page, keys.get(name, ""), lang)
        except Refused:
            return name, "refused"
        except Unanswered as exc:
            logger.info("A stock service did not answer service=%s why=%s", name, exc)
            return name, None

    with ThreadPoolExecutor(max_workers=len(chosen)) as pool:
        for name, answer in pool.map(one, chosen):
            if answer == "refused":
                refused.append(name)
            elif answer is None:
                failed.append(name)
            else:
                results[name] = answer
    for name in refused:
        _mark(db, name, "refused")
    lists = [results[name][0] for name in chosen if name in results]
    mixed = [item for row in _zip(lists) for item in row]
    return {"items": mixed, "failed": failed + refused, "more": any(more for _items, more in results.values()),
            "sources": sources(db) if refused else on}


def _zip(lists: list[list[dict[str, Any]]]) -> list[list[dict[str, Any]]]:
    rows = []
    for index in range(max((len(one) for one in lists), default=0)):
        rows.append([one[index] for one in lists if index < len(one)])
    return rows


# ---- Previews through the server -------------------------------------------------------------------------------------


def _public(host: str) -> bool:
    """Whether every address of ``host`` lies outside: never this server, the own network or link-local."""
    try:
        found = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    except OSError:
        return False
    for entry in found:
        address = ipaddress.ip_address(entry[4][0])
        if not address.is_global or address.is_multicast:
            return False
    return bool(found)


#: Replaced in the tests (their stand-in answers at a made-up host).
public_host = _public


def _fetch(url: str, limit: int) -> tuple[bytes, str]:
    """A picture from outside: http(s) only, public hosts only, at most three hops, at most ``limit`` bytes."""
    for _hop in range(4):
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname or not public_host(parts.hostname):
            raise Unanswered("address refused")
        try:
            with _client(30.0) as client, client.stream("GET", url) as answer:
                if answer.status_code in (301, 302, 303, 307, 308) and answer.headers.get("location"):
                    url = str(httpx.URL(url).join(answer.headers["location"]))
                    continue
                if answer.status_code != 200:
                    raise Unanswered(str(answer.status_code))
                body = bytearray()
                for chunk in answer.iter_bytes():
                    body.extend(chunk)
                    if len(body) > limit:
                        raise Unanswered("too large")
                return bytes(body), answer.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        except httpx.HTTPError as exc:
            raise Unanswered(str(exc)) from exc
    raise Unanswered("too many hops")


def thumb(url: str, signature: str) -> tuple[bytes, str]:
    if not hmac.compare_digest(signature, _sign(url)) or urlsplit(url).hostname not in THUMB_HOSTS:
        raise error("not_found", "Not found.", 404)
    try:
        data, _media = _fetch(url, THUMB_MAX)
    except Unanswered as exc:
        raise error("stock_unreachable", "The service did not answer.", 502) from exc
    if images.kind_of(data[:64]) not in ("jpg", "png", "webp"):
        raise error("stock_unreachable", "The service did not answer.", 502)
    return data, {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}[images.kind_of(data[:64]) or "jpg"]


# ---- Taking a photo --------------------------------------------------------------------------------------------------


def _photo(db: Session, service: str, photo_id: str) -> tuple[str, dict[str, Any], str]:
    """The address of the full picture, the origin and a name, asked again by id."""
    if service not in sources(db):
        raise error("stock_unreachable", "The service did not answer.", 502)
    quoted = quote(photo_id, safe="")
    if service == "openverse":
        known = _recalled(photo_id)
        if known is not None:
            return known
        item = _get_json(f"{BASES['openverse']}/v1/images/{quoted}/", {})
        found = _openverse_license(item) if isinstance(item, dict) else None
        if found is None:
            raise Unanswered("licence")
        origin = {"service": "openverse", "author": item.get("creator"), "author_url": item.get("creator_url"),
                  "license": found[0], "license_url": found[1], "page_url": item.get("foreign_landing_url")}
        return str(item.get("url") or ""), origin, str(item.get("title") or "Openverse")
    if service == "pixabay":
        known = _recalled(f"pixabay-{photo_id}", "pixabay")
        if known is not None:
            return known
        data = _get_json(f"{BASES['pixabay']}/api/", {"key": key_of(db, "pixabay"), "id": photo_id})
        hits = [item for item in data.get("hits") or [] if isinstance(item, dict) and item.get("id")]
        if not hits:
            raise Unanswered("not found")
        shown = _pixabay_item(hits[0])
        origin = {name: shown[name] for name in ("author", "author_url", "license", "license_url", "page_url")}
        return _pixabay_full(hits[0]), {"service": "pixabay", **origin}, f"pixabay-{photo_id}"
    if service == "pexels":
        item = _get_json(f"{BASES['pexels']}/v1/photos/{quoted}", {}, {"Authorization": key_of(db, "pexels")})
        src = item.get("src") if isinstance(item.get("src"), dict) else {}
        origin = {"service": "pexels", "author": item.get("photographer"), "author_url": item.get("photographer_url"),
                  "license": "Pexels", "license_url": "https://www.pexels.com/license/", "page_url": item.get("url")}
        return str(src.get("original") or src.get("large2x") or ""), origin, f"pexels-{photo_id}"
    key = key_of(db, "unsplash")
    item = _get_json(f"{BASES['unsplash']}/photos/{quoted}", {}, {"Authorization": f"Client-ID {key}"})
    shown = _unsplash_item(item)
    own = item.get("links") if isinstance(item.get("links"), dict) else {}
    # Unsplash's guidelines: a download is reported to its "download_location".
    tracking = str(own.get("download_location") or "")
    if tracking.startswith(BASES["unsplash"] + "/"):
        try:
            _get_json(tracking, {}, {"Authorization": f"Client-ID {key}"})
        except (Unanswered, Refused) as exc:
            raise Unanswered("download not reported") from exc
    urls = item.get("urls") if isinstance(item.get("urls"), dict) else {}
    origin = {key: shown[key] for key in ("author", "author_url", "license", "license_url", "page_url")}
    return str(urls.get("full") or urls.get("regular") or ""), {"service": "unsplash", **origin}, f"unsplash-{photo_id}"


def _kept(db: Session, owner: int, service: str, photo_id: str) -> DesignImage | None:
    """The account's own copy of this photo in "Meine Bilder", if it took it before (its origin names the photo)."""
    named = json.dumps(photo_id, ensure_ascii=False)
    needle = '%"photo_id":' + named.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
    return db.scalars(select(DesignImage).where(
        DesignImage.owner_id == owner, DesignImage.source == service, DesignImage.deleted_at.is_(None),
        DesignImage.origin.like(needle, escape="\\")).order_by(DesignImage.created_at).limit(1)).first()


def take(db: Session, owner: int, service: str, photo_id: str, design_id: str) -> dict[str, Any]:
    """One photo into the account's images with its origin; nothing at all when it does not come. A photo the account
    took before comes from "Meine Bilder" and asks no service (the services limit their requests); ``kept`` then says
    so."""
    from . import sharing
    from .designs import may_write

    if service not in SERVICES or not photo_id or len(photo_id) > 100:
        raise error("not_found", "Not found.", 404)
    sharing.reach_design(db, owner, design_id[:32], "edit")
    may_write()
    kept = _kept(db, owner, service, photo_id)
    if kept is not None:
        return {**images.summary(kept), "kept": True}
    if not outside.reachable():
        raise error("stock_offline", "No connection to the outside. Stock photos come back once it is.", 503)
    try:
        url, origin, name = _photo(db, service, photo_id)
        if not url:
            raise Unanswered("no address")
        data, _media = _fetch(url, images.MAX_BYTES)
    except Refused as exc:
        _mark(db, service, "refused")
        raise error("stock_not_taken", "The photo did not come.", 502) from exc
    except Unanswered as exc:
        logger.info("A stock photo did not come service=%s why=%s", service, exc)
        raise error("stock_not_taken", "The photo did not come.", 502) from exc
    if images.kind_of(data[:4096]) in (None, "svg", "heic"):
        raise error("stock_not_taken", "The photo did not come.", 502)
    cleaned = images.clean_origin({**origin, "photo_id": photo_id}) or {}
    row = images.make(owner, name, data, source=service, credit=cleaned.get("author", ""), origin=cleaned)
    db.add(row)
    db.commit()
    return {**images.summary(row), "kept": False}
