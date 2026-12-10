"""The interface for programs with an API key: search designs and templates, read one, export it, make a
design from a template; and the links to previews and exported files. The work is done in ``services/programs.py``,
which the MCP tools share.

A key reads with the level "Lesen" and makes designs from templates with "Schreiben"; a key with folders sees
only its own designs in them. Anything the key does not see answers 404 "Not found.".
"""

from __future__ import annotations

from dataclasses import replace
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from ..db import in_thread
from ..deps import DbSession
from ..models import Account as AccountRow
from ..models import ApiToken
from ..services import programs
from ..services.schluessel_store import CONFIG, SchluesselStore
from ..vendor import nexschluessel

router = APIRouter(prefix="/api/v1", tags=["api"])


def _scope(request: Request, db: DbSession) -> programs.Scope:
    try:
        found = nexschluessel.authenticate(SchluesselStore(db), CONFIG,
                                           nexschluessel.tokens.bearer(request.headers.get("authorization")))
    except nexschluessel.KeyRefused as refusal:
        raise HTTPException(status_code=refusal.status, detail=refusal.as_dict()) from None
    db.commit()
    row = db.get(ApiToken, int(found.key.id))  # type: ignore[call-overload]
    scope = programs.scope_of_key(db, row) if row is not None else None
    if scope is None:
        raise HTTPException(status_code=401, detail={"code": "token_invalid", "message": "The key is not valid."})
    return scope


def _attachment(name: str) -> str:
    plain = "".join(ch if ch.isascii() and ch.isprintable() and ch not in '"\\' else "_" for ch in name)
    return f"attachment; filename=\"{plain}\"; filename*=UTF-8''{quote(name)}"


@router.get("/designs", summary="Designs the key sees, found by name and words on them, newest change first")
def search_designs(request: Request, db: DbSession, q: Annotated[str, Query(max_length=200)] = "",
                   offset: Annotated[int, Query(ge=0, le=100000)] = 0,
                   limit: Annotated[int, Query(ge=1, le=programs.PAGE_MAX)] = 20,
                   favorites: bool = False) -> dict[str, Any]:
    return programs.search_designs(db, _scope(request, db), q, offset, limit, favorites_only=favorites)


@router.get("/templates", summary="Templates of the gallery, found by name and tags")
def search_templates(request: Request, db: DbSession, q: Annotated[str, Query(max_length=200)] = "",
                     offset: Annotated[int, Query(ge=0, le=100000)] = 0,
                     limit: Annotated[int, Query(ge=1, le=programs.PAGE_MAX)] = 20,
                     favorites: bool = False, animated: bool = False) -> dict[str, Any]:
    return programs.search_templates(db, _scope(request, db), q, offset, limit, favorites_only=favorites,
                                     animated_only=animated)


@router.get("/designs/{design_id}", summary="A design: its pages with text fields and image fields")
def read_design(design_id: str, request: Request, db: DbSession) -> dict[str, Any]:
    return programs.read_design(db, _scope(request, db), design_id)


@router.get("/templates/{template_id}", summary="A template: its pages with text fields and image fields")
def read_template(template_id: str, request: Request, db: DbSession) -> dict[str, Any]:
    return programs.read_template(db, _scope(request, db), template_id)


@router.get("/designs/{design_id}/export", summary="The design as PNG, JPG (a ZIP for several pages) or print PDF")
def export(design_id: str, request: Request, db: DbSession,
           format: Annotated[str, Query(pattern="^(png|jpg|pdf)$")],
           pages: Annotated[str | None, Query(max_length=400, pattern=r"^[0-9]+(,[0-9]+)*$")] = None,
           scale: Annotated[int, Query(ge=1, le=2)] = 1) -> Response:
    chosen = [int(number) for number in pages.split(",")] if pages else None
    name, media, data = programs.export(db, _scope(request, db), design_id, format, chosen, scale)
    return Response(data, media_type=media, headers={"Content-Disposition": _attachment(name),
                                                     "Cache-Control": "private, no-store"})


class ImageIn(BaseModel):
    image_id: str | None = Field(default=None, max_length=64)
    file: str | None = None
    name: str | None = Field(default=None, max_length=255)
    #: Never fetched: named only so that the answer says why.
    url: str | None = Field(default=None, max_length=4096)


class FromTemplate(BaseModel):
    template_id: str = Field(min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=120)
    folder_id: str | None = Field(default=None, max_length=32)
    texts: dict[Annotated[str, Field(max_length=64)], str] = Field(default_factory=dict)
    images: dict[Annotated[str, Field(max_length=64)], ImageIn | Annotated[str, Field(max_length=4096)]] = Field(
        default_factory=dict)


#: The body of ``POST /designs`` in the API description; the route reads it itself, after the key.
_FROM_TEMPLATE_BODY = {"requestBody": {"required": True, "content": {"application/json": {
    "schema": FromTemplate.model_json_schema(ref_template="#/components/schemas/{model}")}}}}


@router.post("/designs", status_code=201, summary="A new design from a template, with new texts and images",
             openapi_extra=_FROM_TEMPLATE_BODY)
async def create(request: Request) -> dict[str, Any]:
    # The body may carry 70 MB of images: the key is checked before a byte of it is read or parsed.
    scope = await in_thread(lambda own: _scope(request, own))
    raw = await request.body()
    try:
        body = FromTemplate.model_validate_json(raw or b"null")
    except ValidationError as problem:
        raise RequestValidationError(problem.errors(include_url=False, include_context=False)) from None
    pictures = {key: value if isinstance(value, str) else value.model_dump(exclude_none=True)
                for key, value in body.images.items()}
    request_id = (request.headers.get("idempotency-key") or "")[:64] or None

    def make(own: Session) -> dict[str, Any]:
        # The account as a row of this thread's session; the one the key was checked with stayed in its own.
        mine = replace(scope, account=own.get(AccountRow, scope.account_id))
        made = programs.create_from_template(own, mine, body.template_id, name=body.name, folder_id=body.folder_id,
                                             texts=body.texts, pictures=pictures, request_id=request_id)
        own.commit()
        return made

    return await in_thread(make)


@router.get("/files/{token}", summary="A preview or an exported file behind a link of a search or an export")
def file(token: str, db: DbSession) -> Response:
    name, media, data, cache = programs.file_of(db, token)
    disposition = "inline" if media.startswith("image/") else "attachment"
    return Response(data, media_type=media, headers={
        "Content-Disposition": _attachment(name).replace("attachment", disposition, 1),
        "Cache-Control": cache, "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox"})
