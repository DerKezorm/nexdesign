"""Entry point: the FastAPI app, routers, background tasks, the built frontend."""

from __future__ import annotations

import asyncio
import logging
import sqlite3
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exception_handlers import http_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import (  # noqa: F401  (the MCP tables)
    __version__,
    models_mcp,
    private,
)
from .config import get_settings
from .db import SessionLocal, init_db
from .errors import detail
from .middleware import ForwardedProtoMiddleware, GuardMiddleware, RequestContextMiddleware, unhandled_error
from .routers import (
    about,
    auth,
    connections,
    health,
    invites,
    mcp,
    oidc,
    server_mail,
    server_signin,
    space,
    whats_new,
)
from .routers import accounts as accounts_router
from .routers import ai as ai_router
from .routers import api_v1 as api_v1_router
from .routers import avatars as avatars_router
from .routers import backups as backups_router
from .routers import brands as brands_router
from .routers import comments as comments_router
from .routers import design_cards as design_cards_router
from .routers import designs as designs_router
from .routers import favorites as favorites_router
from .routers import fonts as fonts_router
from .routers import images as images_router
from .routers import immich as immich_router
from .routers import locales as locales_router
from .routers import logs as logs_router
from .routers import mockups as mockups_router
from .routers import passkeys as passkeys_router
from .routers import settings as settings_router
from .routers import sharing as sharing_router
from .routers import stock as stock_router
from .routers import templates as templates_router
from .routers import totp as totp_router
from .routers import verbinden as verbinden_router
from .routers import versions as versions_router
from .security import HashingBusy, purge_sessions
from .services import (
    backups,
    cleanup,
    immich_store,
    ki_store,
    locales,
    logs,
    oidc_store,
    post_store,
    settings_service,
    totp,
)
from .services import brands as brands_service
from .services import designs as designs_service
from .services import images as images_service
from .services import renderer as renderer_service
from .services import sharing as sharing_service
from .services import templates as templates_service
from .services import versions as versions_service
from .services.konten_store import KontenStore
from .vendor import nexoidc, nexwasneu
from .vendor.nexkonten import factor as konten_factor
from .vendor.nexkonten import setup as konten_setup

logger = logging.getLogger("nexdesign")

# "What's new" (the shared module ``vendor/nexwasneu``): the texts in ``app/whatsnew/``, before the first account is
# made (a new account starts on the running version) and before the first request.
nexwasneu.configure(nexwasneu.AppConfig(app_name="nexdesign", version=lambda: __version__,
                                        folder=Path(__file__).parent / "whatsnew", languages=("de", "en")))

#: The frame's routers. The design features add theirs here (``FEATURE_ROUTERS``), each a module with ``router``.
ROUTERS = [
    health, about, locales_router, logs_router, auth, totp_router, passkeys_router, oidc, accounts_router, invites,
    settings_router, server_signin, server_mail, connections, mcp, whats_new, backups_router, avatars_router, space,
]
#: Routers of the design features (designs, folders, the workbench ...), registered after the frame's.
FEATURE_ROUTERS: list = [designs_router, fonts_router, images_router, versions_router, templates_router,
                         sharing_router, brands_router, immich_router, stock_router, ai_router, api_v1_router,
                         verbinden_router, design_cards_router, comments_router,
                         favorites_router, mockups_router]


def _read_log_mode() -> tuple[str, datetime | None]:
    with SessionLocal() as db:
        mode = settings_service.get(db, "log_mode")
        raw = settings_service.get(db, "log_mode_until")
    until = datetime.fromisoformat(raw).astimezone(UTC) if raw else None
    return str(mode or logs.DEFAULT_MODE), until


def _write_log_mode(mode: str, until: datetime | None) -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"log_mode": mode, "log_mode_until": until.isoformat() if until else None})


async def _sweep_forever(stop: asyncio.Event) -> None:
    """Enrolments and sign-ins waiting for their second factor run out; what ran out goes from memory, ended
    sessions from the database once an hour (they stayed until someone showed them again)."""
    rounds = 0
    while not stop.is_set():
        totp.sweep()
        # System mail waiting in the outbox goes out (the shared post module), in a thread: SMTP blocks.
        try:
            await asyncio.to_thread(post_store.run_due)
        except Exception:
            logger.exception("Outbox round failed")
        if rounds % 5 == 0:
            # Revocations another nex app has not heard yet, tried again (module verbinden), in a thread: it asks out.
            try:
                await asyncio.to_thread(_retry_revocations)
            except Exception:
                logger.exception("Retrying revocations failed")
        if rounds % 60 == 0:
            with SessionLocal() as db:
                purge_sessions(db)
        rounds += 1
        try:
            await asyncio.wait_for(stop.wait(), 60)
        except TimeoutError:
            continue


def _retry_revocations() -> None:
    from .services.verbinden_store import CONFIG, VerbindenStore
    from .vendor import nexverbinden

    with SessionLocal() as db:
        nexverbinden.retry_waiting(VerbindenStore(db), CONFIG, datetime.now(UTC))


async def _warm_builtin_images(stop: asyncio.Event) -> None:
    """The thumbnails of the images the gallery shows first, made one after the other in the background after a start:
    the first gallery would otherwise wait some 0.2 s for each of its photos. Not all of them: the rest is made when
    asked for, and making every one took minutes."""
    from .services import builtin
    from .services import images as images_service

    await asyncio.sleep(2)
    made = 0
    for image_id in builtin.warm_image_ids():
        if stop.is_set():
            return
        try:
            await asyncio.to_thread(images_service.warm_shipped, image_id)
            made += 1
        except Exception:  # one broken image must not stop the others
            logger.warning("A built-in image could not be prepared: %s", image_id, exc_info=True)
    logger.info("Images of the built-in templates ready: %d", made)


async def _tidy_images(stop: asyncio.Event) -> None:
    """Once, some time after a start: the full versions of stored images that nobody needs any more go."""
    from .services import image_tidy

    await asyncio.sleep(30)
    try:
        await image_tidy.run(stop)
    except Exception:
        logger.exception("Tidying the images failed; the next start tries again")


def _backup_before_update() -> None:
    """A new version starting on data of an older one: a backup first, the way back if the new version goes wrong.
    Nothing to keep on a fresh data folder."""
    from sqlalchemy import inspect

    from .db import engine

    if not inspect(engine).has_table("settings"):
        return
    with SessionLocal() as db:
        known = str(settings_service.get(db, "running_version") or "")
    if known and known != __version__:
        logger.info("nexdesign %s starts on data of %s; a backup comes first", __version__, known)
        backups.create(kind=backups.UPDATE, note=f"before {__version__}")


def _remember_version() -> None:
    with SessionLocal() as db:
        if settings_service.get(db, "running_version") != __version__:
            settings_service.save(db, {"running_version": __version__})


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logs.setup()
    settings = get_settings()
    # The shared backup module on this data folder (a test may have moved it since the import).
    backups.configure()
    # What a stopped copy left (a hidden part, an empty archive) goes before anything lists the backups.
    backups.tidy_at_start()
    # Said at every start while it lasts: a database on a share can lose data.
    backups.warn_at_start()
    backups.apply_pending()
    _backup_before_update()
    init_db()
    # A restore that failed at this start: the operators hear it once (the log; the page says it too).
    backups.report_failed_restore()
    _remember_version()
    # The AI module's defaults where nothing was ever stored (the way "Einer für alle", the main switch off).
    with SessionLocal() as db:
        ki_store.adopt(db)
    # The TLS context of the calls to providers and authentik, read once here outside the event loop (vendor/nexoidc).
    await nexoidc.warm()
    private.tighten_all()
    logs.attach_store(_read_log_mode, _write_log_mode)
    logs.apply_stored_mode()
    if settings.locales_dir is not None:
        settings.locales_dir.mkdir(parents=True, exist_ok=True)
    # The shared language module on this folder (a test may have moved it since the import); what a stopped upload
    # left goes before anything lists the languages.
    locales.configure()
    locales.tidy_at_start()
    added = locales.available()
    if added:
        logger.info("Languages added by the operator: %s", ", ".join(locale.code for locale in added))
    stop = asyncio.Event()
    tasks: list[asyncio.Task[None]] = []
    settings.resolved_secret_key()
    if not settings.disable_background:
        tasks.append(asyncio.create_task(logs.run_forever(stop)))
        tasks.append(asyncio.create_task(backups.run_forever(stop)))
        tasks.append(asyncio.create_task(cleanup.run_forever(stop)))
        tasks.append(asyncio.create_task(_sweep_forever(stop)))
        tasks.append(asyncio.create_task(_warm_builtin_images(stop)))
        tasks.append(asyncio.create_task(_tidy_images(stop)))
    logger.info("nexdesign %s started sqlite=%s", __version__, sqlite3.sqlite_version)
    with SessionLocal() as db:
        konten_setup.announce_setup(KontenStore(db))
    # NEXDESIGN_SECOND_FACTOR_OFF: a warning in the log while the emergency hammer holds.
    konten_factor.announce_switched_off()
    try:
        yield
    finally:
        stop.set()
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        logger.info("nexdesign stopped")


app = FastAPI(
    title="nexdesign",
    version=__version__,
    lifespan=lifespan,
    docs_url="/api/docs" if get_settings().api_docs else None,
    openapi_url="/api/openapi.json" if get_settings().api_docs else None,
    redoc_url=None,
)
# Added last, runs first: the request id and headers wrap everything, the guard sits inside it.
app.add_middleware(GuardMiddleware)
app.add_middleware(RequestContextMiddleware)
# Outermost: the scheme a trusted proxy reports is known before anything looks at the request.
app.add_middleware(ForwardedProtoMiddleware)


@app.exception_handler(RequestValidationError)
async def _validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [".".join(str(part) for part in error.get("loc", ()) if part != "body") for error in exc.errors()]
    return JSONResponse(
        status_code=422, content={"detail": detail("invalid_input", "The input is not valid.", fields=fields)}
    )


@app.exception_handler(OverflowError)
async def _too_large_a_number(_request: Request, _exc: OverflowError) -> JSONResponse:
    # A number past what SQLite holds (an id like 99999999999999999999 in the address): not a fault of the server.
    return JSONResponse(status_code=422, content={"detail": detail("invalid_input", "The input is not valid.")})


@app.exception_handler(HashingBusy)
async def _hashing_busy(_request: Request, _exc: HashingBusy) -> JSONResponse:
    # Every slot for checking a password stayed taken for 15 s: many sign-ins at once, as in a flood of guesses.
    return JSONResponse(status_code=503, headers={"Retry-After": "5"},
                        content={"detail": detail("busy", "The server is busy. Try again in a moment.")})


@app.exception_handler(UnicodeEncodeError)
async def _not_unicode(_request: Request, _exc: UnicodeEncodeError) -> JSONResponse:
    # JSON may carry a lone surrogate ("\ud800"); no file name, path or database text can hold it.
    return JSONResponse(status_code=422, content={"detail": detail("invalid_input", "The input is not valid.")})


@app.exception_handler(StarletteHTTPException)
async def _plain_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    # FastAPI's own 400 for a body that is not JSON carries only a text; give it a code like every other answer.
    if exc.status_code == 400 and isinstance(exc.detail, str):
        return JSONResponse(status_code=400, content={"detail": detail("invalid_input", "The input is not valid.")})
    # A file under /assets/ that is not there (an old page after an update), or a path no route knows: the same
    # answer as every other "not found", not Starlette's bare text.
    if exc.status_code == 404 and isinstance(exc.detail, str):
        return JSONResponse(status_code=404, content={"detail": detail("not_found", "Not found.")})
    return await http_exception_handler(request, exc)


app.add_exception_handler(Exception, unhandled_error)

designs_service.install()
images_service.install()
versions_service.install()
templates_service.install()
sharing_service.install()
brands_service.install()
renderer_service.install()
# The shared module immich: what nexdesign takes from Immich.
immich_store.configure()

for module in ROUTERS + FEATURE_ROUTERS:
    app.include_router(module.router)
# The shared module teilen's routes (the dialog).
app.include_router(sharing_router.module_router)
app.include_router(ai_router.module_router)

# The shared sign-in module learns who it runs in before the first request (vendor/nexoidc).
oidc_store.configure()


#: The service worker and the manifest are asked anew each time: a new build is a new worker.
_ALWAYS_ASKED = {"sw.js": "text/javascript", "manifest.webmanifest": "application/manifest+json"}
#: The mark of the start page: the one answer to a page the service worker may keep (``public/sw.js``). Pages the
#: server draws itself never carry it.
SHELL_HEADER = "X-Nexdesign-Shell"


def _mount_frontend(target: FastAPI, dist: Path) -> None:
    index = dist / "index.html"
    if not index.exists():
        return
    if (dist / "assets").is_dir():
        target.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")
    root = dist.resolve()
    start_page = index.resolve()

    @target.get("/{path:path}", include_in_schema=False, response_model=None)
    def spa(path: str) -> FileResponse | JSONResponse:
        if path == "api" or path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": detail("not_found", "Not found.")})
        candidate = (dist / path).resolve()
        if path and candidate.is_file() and root in candidate.parents and candidate != start_page:
            if path in _ALWAYS_ASKED:
                return FileResponse(candidate, media_type=_ALWAYS_ASKED[path], headers={"Cache-Control": "no-cache"})
            if path.startswith("bgtool/"):
                # The tool that removes backgrounds: its folder names its version, its files their hash;
                # the browser keeps them, so a second use loads nothing.
                return FileResponse(candidate, headers={"Cache-Control": "public, max-age=31536000, immutable"})
            # Everything else outside assets/ (mark, symbols, theme.js) has no hash in its name: the browser asks again
            # before it uses it, so a new mark reaches an installed app too.
            return FileResponse(candidate, headers={"Cache-Control": "no-cache"})
        headers = {"Cache-Control": "no-cache", SHELL_HEADER: "1"}
        if path.startswith("g/"):
            # The page for guests is no business of search engines.
            headers["X-Robots-Tag"] = "noindex, nofollow"
        return FileResponse(index, headers=headers)


_mount_frontend(app, get_settings().frontend_dist)
