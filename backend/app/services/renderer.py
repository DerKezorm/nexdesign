"""The server's own browser draws designs: Chromium in the container.

nexdesign draws in the browser only (``frontend/src/designs/render``, ``download``). Programs that export a design over
the API or MCP and the picture of a design in nexnotes and nexlore need the same pictures
without a person's browser, so the server keeps one of its own: a headless Chromium (Playwright) that opens the page
``render.html`` of the built interface (``src/serverRender.ts``) and draws with the very functions of "Herunterladen".
A file made here is the file the person gets in the browser.

- **One browser, started when asked, ended after ``IDLE_SECONDS`` without work**, so it costs memory only while it
  draws. One job at a time; a job waits for the one before.
- **Nothing leaves the server:** the page's requests never reach the network. The server's browser answers them
  itself: the built files from ``frontend_dist`` and the four routes the drawing asks (the files of a font family, a
  font file, a file of an uploaded font, a version of an image) straight from the services, without a session. Who may
  see a design is decided before a job starts, by the route that asks for it.
- **Development:** ``NEXDESIGN_RENDER_PAGE`` names the page of a running Vite (``http://localhost:5690/render.html``)
  instead of the built one; the routes of the server are answered the same way.
- **Pictures are kept** under ``<data_dir>/renders`` per design, revision and kind, so a note that asks again or a list
  of previews draws nothing new; a new revision leaves the older pictures of the design behind (``forget``). The
  folder stays small: pictures not asked for in ``KEEP_DAYS`` go, and beyond ``KEEP_BYTES`` the longest unused first
  (``prune``, every hour and after each new picture).
- **A queue of its own:** every job holds the thread that asked for it until it is done; at most ``QUEUE`` jobs wait
  or run at once, a further one is refused at once (503, "try again in a moment"), so waiting exports never take all
  the threads that answer the other requests.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import logging
import mimetypes
import os
import re
import secrets
import threading
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlsplit

from ..config import get_settings
from ..errors import error

logger = logging.getLogger("nexdesign.render")

#: The made-up origin the built page is served under inside the server's browser; nothing ever resolves it.
ORIGIN = "http://render.nexdesign.invalid"
#: Seconds without a job after which the browser ends.
IDLE_SECONDS = get_settings().render_idle_seconds
#: The longest a job may take, waiting in line included (a large print PDF of many pages takes a while).
JOB_SECONDS = get_settings().render_timeout_seconds
#: How many jobs one page serves before it is opened anew (its caches of fonts and images grow).
PAGE_JOBS = 200
#: The kinds of files a program may ask for.
KINDS = ("png", "jpg", "pdf")
#: The most jobs that wait or run at once.
QUEUE = 8
#: Kept pictures nobody asked for in this many days go.
KEEP_DAYS = 30
#: The most the kept pictures may take together; beyond it the longest unused go first.
KEEP_BYTES = 256 * 1024 * 1024

_FONT_FILE = re.compile(r"^/api/fonts/file/(\d+)$")
_UPLOADED = re.compile(r"^/api/fonts/uploaded/([A-Za-z0-9_-]{1,64})/(\d+)$")
_IMAGE = re.compile(r"^/api/images/([A-Za-z0-9_-]{1,64})/(original|full|display|thumb)$")


class RenderError(Exception):
    """The browser could not draw (it is missing, it broke, the job took too long)."""


class RenderBusy(RenderError):
    """As many jobs as the queue takes wait or run already."""


def failed(problem: RenderError | None = None) -> Exception:
    """The answer for a job that was not drawn: ``render_busy`` while the queue is full, else ``render_failed``."""
    if isinstance(problem, RenderBusy):
        return error("render_busy", "The server is drawing too many designs at once. Try again in a moment.", 503)
    return error("render_failed", "The design could not be drawn. Try again in a moment.", 503)


# ---- What the page asks the server --------------------------------------------------------------------------------


def answer(path: str, query: str) -> tuple[int, bytes, str]:
    """The server's answer to one request of the page: status, body, type. Only the routes the drawing needs."""
    from ..db import SessionLocal
    from ..routers.fonts import faces_of
    from . import brands, fonts, images

    try:
        with SessionLocal() as db:
            if path == "/api/fonts/faces":
                family = (parse_qs(query).get("family") or [""])[0]
                return 200, json.dumps(faces_of(db, family)).encode(), "application/json"
            if found := _FONT_FILE.match(path):
                return 200, fonts.face_file(db, int(found.group(1))), "font/woff2"
            if found := _UPLOADED.match(path):
                data, media = brands.face_file(db, found.group(1), int(found.group(2)))
                return 200, data, media
            if found := _IMAGE.match(path):
                data, media = images.variant(db, found.group(1), found.group(2))
                return 200, data, media
    except Exception as exc:  # noqa: BLE001  (an HTTPException of a service (not found, no internet for a font) or worse)
        status = getattr(exc, "status_code", 500)
        return int(status) if isinstance(status, int) else 500, b"{}", "application/json"
    return 404, b"{}", "application/json"


def _dist_file(path: str) -> tuple[int, bytes, str]:
    dist = get_settings().frontend_dist.resolve()
    wanted = (dist / unquote(path).lstrip("/")).resolve()
    if not wanted.is_relative_to(dist) or not wanted.is_file():
        return 404, b"", "text/plain"
    media = mimetypes.guess_type(wanted.name)[0] or "application/octet-stream"
    return 200, wanted.read_bytes(), media


def page_address() -> str:
    """Where the server's browser opens the page: a running Vite in development, else the built one."""
    own = os.environ.get("NEXDESIGN_RENDER_PAGE", "").strip()
    return own or f"{ORIGIN}/render.html"


def available() -> bool:
    """Whether the page is there to open (the built ``render.html`` or a page of Vite)."""
    if os.environ.get("NEXDESIGN_RENDER_PAGE", "").strip():
        return True
    return (get_settings().frontend_dist / "render.html").is_file()


# ---- The browser, in a thread of its own --------------------------------------------------------------------------


class _Browser:
    def __init__(self) -> None:
        self.loop = asyncio.new_event_loop()
        self.thread = threading.Thread(target=self.loop.run_forever, name="nexdesign-render", daemon=True)
        self.thread.start()
        self.lock = asyncio.Lock()
        self.playwright: Any = None
        self.browser: Any = None
        self.page: Any = None
        self.jobs = 0
        self.last = time.monotonic()
        self.watch: asyncio.Task[None] | None = None

    async def _route(self, route: Any) -> None:
        url = urlsplit(route.request.url)
        own = f"{url.scheme}://{url.netloc}"
        page_origin = "{0.scheme}://{0.netloc}".format(urlsplit(page_address()))
        if url.path.startswith("/api/") and own == page_origin:
            status, body, media = await asyncio.to_thread(answer, url.path, url.query)
            await route.fulfill(status=status, body=body, content_type=media)
        elif own == ORIGIN:
            status, body, media = await asyncio.to_thread(_dist_file, url.path)
            await route.fulfill(status=status, body=body, content_type=media)
        elif own == page_origin or url.scheme in ("data", "blob"):
            await route.continue_()
        else:
            # Nothing of the drawing goes out to the network.
            await route.abort()

    async def _page(self) -> Any:
        if self.page is not None and self.jobs < PAGE_JOBS:
            return self.page
        if self.page is not None:
            await self.page.close()
            self.page = None
        if self.browser is None:
            from playwright.async_api import async_playwright

            self.playwright = await async_playwright().start()
            self.browser = await self.playwright.chromium.launch(args=["--disable-dev-shm-usage"])
            logger.info("The browser that draws designs started")
            if self.watch is None:
                self.watch = asyncio.ensure_future(self._idle())
        page = await self.browser.new_page(viewport={"width": 800, "height": 600})
        await page.route("**/*", self._route)
        await page.goto(page_address(), wait_until="load")
        await page.wait_for_function("() => !!window.nexdesignRender", timeout=30_000)
        self.page, self.jobs = page, 0
        return page

    async def _stop(self) -> None:
        for close in (self.page, self.browser):
            if close is not None:
                try:
                    await close.close()
                except Exception:  # noqa: BLE001, S110  (it is going anyway)
                    pass
        if self.playwright is not None:
            await self.playwright.stop()
        self.page = self.browser = self.playwright = None

    async def _idle(self) -> None:
        while True:
            await asyncio.sleep(15)
            if self.browser is not None and not self.lock.locked() and time.monotonic() - self.last > IDLE_SECONDS:
                async with self.lock:
                    await self._stop()
                logger.info("The browser that draws designs ended after a pause")

    async def run(self, call: Callable[[Any], Awaitable[Any]]) -> Any:
        async with self.lock:
            try:
                page = await self._page()
                self.jobs += 1
                return await call(page)
            except BaseException:
                # A broken page or browser starts anew with the next job. So does one whose job ran out of time (it is
                # cancelled, which is no ``Exception``): its page may still be drawing, and every later job would wait
                # behind that drawing until it ran out of time as well.
                await asyncio.shield(self._stop())
                raise
            finally:
                self.last = time.monotonic()


_browser: _Browser | None = None
_start = threading.Lock()
_queue = threading.BoundedSemaphore(QUEUE)


def _the_browser() -> _Browser:
    global _browser
    with _start:
        if _browser is None:
            _browser = _Browser()
        return _browser


def _job(call: Callable[[Any], Awaitable[Any]]) -> Any:
    if not available():
        raise RenderError("the page render.html is not built")
    if not _queue.acquire(blocking=False):
        logger.warning("Drawing a design refused: %s jobs wait already", QUEUE)
        raise RenderBusy("too many jobs wait")
    try:
        browser = _the_browser()
        future = asyncio.run_coroutine_threadsafe(browser.run(call), browser.loop)
        try:
            return future.result(JOB_SECONDS)
        except Exception as exc:
            future.cancel()
            logger.warning("Drawing a design failed kind=%s", type(exc).__name__)
            raise RenderError(str(exc)[:300]) from exc
    finally:
        _queue.release()


def stop() -> None:
    """Ends the browser now (tests, the end of the app)."""
    if _browser is None:
        return
    future = asyncio.run_coroutine_threadsafe(_browser._stop(), _browser.loop)
    try:
        future.result(30)
    except Exception:  # noqa: BLE001, S110
        pass


# ---- Jobs ---------------------------------------------------------------------------------------------------------


def _bytes(made: dict[str, Any]) -> bytes:
    return base64.b64decode(made["data"])


def export_file(doc: dict[str, Any], name: str, pages: list[int], kind: str, scale: int = 1) -> tuple[str, str, bytes]:
    """The chosen pages (indices) as "Herunterladen" makes them: one PNG or JPG, several in a ZIP, or the PDF.
    Returns file name, type and bytes."""
    if kind not in KINDS:
        raise ValueError(kind)

    async def call(page: Any) -> Any:
        return await page.evaluate(
            "([doc, name, pages, kind, scale]) => window.nexdesignRender.exportFile(doc, name, pages, kind, scale)",
            [doc, name, pages, kind, 2 if scale == 2 else 1],
        )

    made = _job(call)
    return str(made["name"]), str(made["type"]), _bytes(made)


def picture(doc: dict[str, Any], width: int, page: int = 0) -> bytes:
    """One page (the first by default) as a JPEG ``width`` pixels wide on white."""

    async def call(browser_page: Any) -> Any:
        return await browser_page.evaluate(
            "([doc, page, width]) => window.nexdesignRender.picture(doc, page, width)", [doc, page, width]
        )

    return _bytes(_job(call))


def fill(doc: dict[str, Any], texts: dict[str, str], images: dict[str, dict[str, Any]] | None = None,
         lang: str = "en") -> dict[str, Any]:
    """The design with new texts in the fields named by their ids, each grown or shrunk like typing, and new images
    (``{field id: {id, width, height, origin}}``) cut to cover their frames; a stock photo brings its credit line in
    ``lang``."""

    async def call(page: Any) -> Any:
        return await page.evaluate(
            "([doc, texts, images, lang]) => window.nexdesignRender.fill(doc, texts, images, lang)",
            [doc, texts, images or {}, lang],
        )

    found = _job(call)
    if not isinstance(found, dict) or not isinstance(found.get("pages"), list):
        raise RenderError("fill gave no design")
    return found


# ---- Kept pictures ------------------------------------------------------------------------------------------------


def _folder() -> Path:
    return get_settings().data_dir / "renders"


def kept_picture(design_id: str, revision: int, doc: dict[str, Any], width: int) -> bytes:
    """The first page ``width`` pixels wide, drawn once per revision of the design."""
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", design_id):
        raise ValueError(design_id)
    folder = _folder()
    mark = hashlib.sha256(f"{revision}:{width}".encode()).hexdigest()[:16]
    path = folder / f"{design_id}-{revision}-{mark}.jpg"
    kept = _read_kept(path)
    if kept is not None:
        return kept
    data = picture(doc, width)
    folder.mkdir(parents=True, exist_ok=True)
    forget(design_id, keep=revision)
    # A name of its own per writer: two requests for the same picture never write into one half-written file.
    temporary = path.with_name(f"{path.name}.{secrets.token_hex(6)}.part")
    temporary.write_bytes(data)
    temporary.replace(path)
    prune()
    return data


def _read_kept(path: Path) -> bytes | None:
    """A kept picture, marked as used now (the oldest unused go first); None when there is none."""
    try:
        data = path.read_bytes()
    except OSError:
        return None
    try:
        os.utime(path)
    except OSError:
        pass
    return data


def prune(now: float | None = None) -> int:
    """Kept pictures go: those not asked for in ``KEEP_DAYS``, then the longest unused beyond ``KEEP_BYTES``, and
    files a writer left half done. Answers how many went."""
    folder = _folder()
    if not folder.is_dir():
        return 0
    now = time.time() if now is None else now
    gone = 0
    kept: list[tuple[float, int, Path]] = []
    for found in folder.iterdir():
        try:
            stat = found.stat()
        except OSError:
            continue
        if found.suffix == ".part":
            if now - stat.st_mtime > 3600:
                found.unlink(missing_ok=True)
                gone += 1
        elif found.suffix == ".jpg":
            if now - stat.st_mtime > KEEP_DAYS * 86400:
                found.unlink(missing_ok=True)
                gone += 1
            else:
                kept.append((stat.st_mtime, stat.st_size, found))
    total = sum(size for _used, size, _path in kept)
    for _used, size, found in sorted(kept):
        if total <= KEEP_BYTES:
            break
        found.unlink(missing_ok=True)
        total -= size
        gone += 1
    return gone


_installed = False


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import cleanup

    cleanup.register("renders", prune, every=3600)


def forget(design_id: str, keep: int | None = None) -> None:
    """The kept pictures of a design go (all, or those of other revisions than ``keep``)."""
    folder = _folder()
    if not folder.is_dir() or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", design_id):
        return
    for found in folder.glob(f"{design_id}-*.jpg"):
        if keep is None or not found.name.startswith(f"{design_id}-{keep}-"):
            found.unlink(missing_ok=True)
