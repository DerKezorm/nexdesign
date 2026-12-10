"""The gallery of templates and designs as files. The logic lives in
``services/templates.py`` and ``services/nexfile.py``."""

from __future__ import annotations

import tempfile
from typing import Any, Literal
from urllib.parse import quote

from fastapi import APIRouter, Query, Request, Response
from pydantic import BaseModel, Field

from ..db import in_thread
from ..deps import Account, DbSession
from ..services import designs, nexfile, templates

router = APIRouter(prefix="/api", tags=["templates"])


def _lang(account: Any) -> str:
    return (account.language or "de").split("-")[0].lower()


def _download(name: str, data: bytes) -> Response:
    file_name = nexfile.file_name(name)
    ascii_name = file_name.encode("ascii", "replace").decode().replace("?", "_").replace('"', "_")
    return Response(data, media_type="application/zip", headers={
        "Content-Disposition": f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(file_name)}",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
    })


class OfferIn(BaseModel):
    design_id: str = Field(max_length=32)
    name: str = Field(max_length=400)
    occasion: str = Field(max_length=16)
    tags: list[str] = Field(default_factory=list, max_length=100)
    description: str = Field(default="", max_length=8000)
    request_id: str | None = Field(default=None, max_length=64)


class UseIn(BaseModel):
    request_id: str | None = Field(default=None, max_length=64)


class PickIn(BaseModel):
    picked: bool


# ---- Gallery ----


@router.get("/templates", summary="The gallery, newest first; found by words, group of formats, occasion")
def gallery(
    account: Account,
    db: DbSession,
    q: str = Query("", max_length=200),
    group: str = Query("", max_length=16),
    occasion: str = Query("", max_length=16),
    offset: int = Query(0, ge=0),
    limit: int = Query(60, ge=1, le=200),
    favorites: bool = Query(False),
    animated: bool = Query(False),
) -> dict[str, Any]:
    return templates.gallery(db, account.id, lang=_lang(account), query=q, group=group, occasion=occasion,
                             offset=offset, limit=limit, favorites_only=favorites, animated_only=animated)


@router.get("/templates/{template_id}", summary="One template with its document")
def view(template_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return templates.view(db, account.id, template_id, _lang(account))


@router.post("/templates", status_code=201, summary="Offer an own design as a template for all accounts")
def offer(payload: OfferIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = templates.offer(db, account.id, account.shown_name, payload.design_id, name=payload.name,
                          occasion=payload.occasion, tags=payload.tags, description=payload.description,
                          request_id=payload.request_id)
    return templates.summary(db, row, account.id)


@router.get("/designs/{design_id}/offer", summary="What the dialog 'Als Vorlage anbieten' says about a design")
def offer_facts(design_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return templates.offer_facts(db, account.id, design_id)


@router.post("/templates/{template_id}/withdraw", status_code=204, summary="Out of the gallery for everybody")
def withdraw(template_id: str, account: Account, db: DbSession) -> Response:
    templates.withdraw(db, account.id, template_id)
    return Response(status_code=204)


@router.post("/templates/{template_id}/restore", summary="Rückgängig after withdrawing")
def bring_back(template_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return templates.summary(db, templates.bring_back(db, account.id, template_id), account.id)


@router.post("/templates/{template_id}/use", status_code=201, summary="A copy in Meine Designs, to open")
def use(template_id: str, payload: UseIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = templates.use(db, account.id, template_id, lang=_lang(account), request_id=payload.request_id)
    return designs.summary(row)


class PagesIn(BaseModel):
    design_id: str = Field(max_length=32)
    pages: list[int] | None = Field(default=None, max_length=200)


@router.post("/templates/{template_id}/pages", summary="Pages of a template for an open design (images copied)")
def pages(template_id: str, payload: PagesIn, account: Account, db: DbSession) -> dict[str, Any]:
    return templates.pages_for(db, account.id, template_id, payload.design_id, lang=_lang(account),
                               pages=payload.pages)


@router.get("/templates/{template_id}/file", summary="The template as a .nexdesign file")
def template_file(template_id: str, account: Account, db: DbSession) -> Response:
    return _download(*templates.as_file(db, account.id, template_id, _lang(account)))


@router.put("/templates/{template_id}/pick", summary="The operator ticks a built-in draft (selection pending)")
def pick(template_id: str, payload: PickIn, account: Account, db: DbSession) -> dict[str, Any]:
    chosen = templates.set_pick(db, account.id, template_id, payload.picked)
    return {"picked": template_id in chosen, "count": len(chosen)}


# ---- Files ----


@router.get("/designs/{design_id}/file", summary="The design as a .nexdesign file")
def design_file(design_id: str, account: Account, db: DbSession) -> Response:
    return _download(*nexfile.design_file(db, account.id, design_id))


@router.post("/files/open", status_code=201, summary="Open a .nexdesign file (the body is the file)")
async def open_file(
    request: Request,
    account: Account,
    mode: Literal["design", "template"] = Query("design"),
    folder_id: str | None = Query(None, max_length=32),
    request_id: str | None = Query(None, max_length=64),
) -> dict[str, Any]:
    size = request.headers.get("content-length")
    if size and size.isdigit() and int(size) > nexfile.MAX_BYTES:
        raise nexfile.too_large()
    with tempfile.SpooledTemporaryFile(max_size=32 * 1024 * 1024) as spool:
        total = 0
        async for chunk in request.stream():
            total += len(chunk)
            if total > nexfile.MAX_BYTES:
                raise nexfile.too_large()
            spool.write(chunk)
        if not total:
            raise nexfile.broken()
        spool.seek(0)
        owner, owner_name = account.id, account.shown_name
        return await in_thread(lambda own: nexfile.open_file(own, owner, owner_name, spool, mode=mode,
                                                             folder_id=folder_id or None,
                                                             request_id=request_id or None))
