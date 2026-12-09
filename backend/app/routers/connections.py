"""API keys (module schluessel): the routes of the shared key module for the cards "API-Schlüssel" (Mein Konto ›
Verbindungen), "Schnittstellen" (Server › Verbindungen) and "API-Schlüssel aller Konten" (Server › Konten) under
``/api/connections``, browser sessions only; and the first route a key reaches, ``GET /api/v1/me``.

A key reads ("Lesen") or also makes designs from templates ("Schreiben"); its routes are in ``routers/api_v1.py``.
``GET /api/v1/docs`` describes the interface for a signed-in browser (the link "Beschreibung der Schnittstelle").
"""

from __future__ import annotations

import html
from collections.abc import Iterator
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse

from ..deps import DbSession, require_account, require_operator
from ..services import settings_service
from ..services.schluessel_store import CONFIG, SchluesselStore
from ..vendor import nexschluessel
from ..vendor.nexschluessel import api


def _store(db: DbSession) -> Iterator[SchluesselStore]:
    yield SchluesselStore(db)


def _address(request: Request) -> str:
    from ..db import SessionLocal

    with SessionLocal() as db:
        public = settings_service.public_url(db)
    return public or str(request.base_url).rstrip("/")


router = APIRouter()
router.include_router(api.router(config=CONFIG, store=_store, account=require_account, operator=require_operator,
                                 address=_address, tags=["keys"]))


@router.get("/api/v1/me", tags=["api"], summary="Who a key acts for, and its right")
def me(request: Request, db: DbSession) -> dict[str, Any]:
    try:
        found = nexschluessel.authenticate(SchluesselStore(db), CONFIG,
                                           nexschluessel.tokens.bearer(request.headers.get("authorization")))
    except nexschluessel.KeyRefused as refusal:
        raise HTTPException(status_code=refusal.status, detail=refusal.as_dict()) from None
    db.commit()
    return {"id": found.holder.id, "name": found.holder.name, "display_name": found.holder.display_name,
            "right": found.key.right}


#: What the description says of each route for programs (method, path, what it answers).
ROUTES = [
    ("GET", "/api/v1/me", "Who the key acts for: id, name, display name, and the key's right (read or write)."),
    ("GET", "/api/v1/designs?q=&offset=&limit=", (
        "Designs the key sees, newest change first, found by name and the words on them: id, name, format, pages, "
        "folder, a link to a preview. A key with folders sees only its own designs in them; without folders also the "
        "designs shared with its account.")),
    ("GET", "/api/v1/designs/{id}", (
        "One design: its pages with text fields (id, text) and image fields (id, kind, filled, size).")),
    ("GET", "/api/v1/designs/{id}/export?format=png|jpg|pdf&pages=1,2&scale=1|2", (
        "The file as 'Download' makes it from the last saved state: PNG or JPG (a ZIP for several pages) or the print "
        "PDF.")),
    ("GET", "/api/v1/templates?q=&offset=&limit=", (
        "Templates of the gallery: id, name, format, pages, occasion, tags, a link to a preview.")),
    ("GET", "/api/v1/templates/{id}", "One template: its pages with text fields and image fields."),
    ("POST", "/api/v1/designs", (
        "Write keys: a new design from a template, like 'Use' in the gallery. Body: template_id; optional name, "
        "folder_id (an own folder), texts {field id: text}, images {field id: {image_id} or {file: base64, name}}. "
        "Images from internet addresses are refused. An Idempotency-Key header makes a repeated request give the same "
        "design. Answers 201 with the design as GET /api/v1/designs/{id}.")),
    ("GET", "/api/v1/files/{token}", (
        "A preview or an exported file behind a link of an answer; no key needed, it holds 30 minutes and only while "
        "its key does.")),
]


@router.get("/api/v1/docs", include_in_schema=False)
def docs(request: Request, db: DbSession) -> HTMLResponse:
    """The description of the interface, for a member signed in in the browser (never a key: a program reads the
    routes themselves)."""
    if request.headers.get("authorization"):
        raise HTTPException(status_code=401, detail={"code": "sign_in_required", "message": "Sign in first."})
    require_account(request)
    off = not SchluesselStore(db).switch(nexschluessel.SWITCH_API)
    notice = ("<p><strong>The operator has switched the API off.</strong> Keys work again once it is switched on.</p>"
              if off else "")
    rows = "".join(
        f"<tr><td><code>{html.escape(method)}</code></td><td><code>{html.escape(path)}</code></td>"
        f"<td>{html.escape(text)}</td></tr>"
        for method, path, text in ROUTES
    )
    page = (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1"><title>nexdesign API</title></head><body>'
        f"<h1>nexdesign API</h1>{notice}"
        "<p>Every request carries an API key in <code>Authorization: Bearer ds_api_…</code>. A key reads, or with the "
        "level write also makes designs from templates, and never reaches more than its account. Make one under "
        "Settings › My account › Connections › API keys.</p>"
        "<p>Errors answer as <code>{\"detail\": {\"code\", \"message\"}}</code>: 401 <code>token_invalid</code> "
        "(unknown, blocked, expired, or its account out), 401 <code>second_factor_required</code> (the account owes a "
        "second factor), 403 <code>api_off</code> (the operator switched the interface off).</p>"
        f"<table><thead><tr><th>Method</th><th>Path</th><th>Answer</th></tr></thead><tbody>{rows}</tbody></table>"
        "</body></html>"
    )
    return HTMLResponse(page, headers={"Cache-Control": "no-store"})
