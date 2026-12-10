"""Brand sets: the sets an account sees, a set with its logos, colours and fonts, uploading fonts, the
trash and "used last". Sharing goes through the module's routes (``/api/sharing/brand/…``). The logic lives in
``services/brands.py``."""

from __future__ import annotations

from typing import Any
from urllib.parse import unquote

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field

from ..db import in_thread
from ..deps import Account, DbSession
from ..services import brands

router = APIRouter(prefix="/api/brands", tags=["brands"])


class NameIn(BaseModel):
    name: str = Field(max_length=2000)


class ItemIn(BaseModel):
    kind: str = Field(max_length=8)
    value: str = Field(max_length=200)


class RoleIn(BaseModel):
    role: str = Field(max_length=16)


@router.get("", summary="Every brand set the account sees, own and shared, with their contents")
def listing(account: Account, db: DbSession, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-cache"
    return brands.listing(db, account.id)


@router.post("", status_code=201, summary="A new brand set")
def create(payload: NameIn, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.create(db, account.id, payload.name)


@router.get("/{brand_id}", summary="One brand set with its logos, colours and fonts")
def read(brand_id: str, account: Account, db: DbSession, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-cache"
    return brands.get(db, account.id, brand_id)


@router.put("/{brand_id}/name")
def rename(brand_id: str, payload: NameIn, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.rename(db, account.id, brand_id, payload.name)


@router.post("/{brand_id}/items", summary="Add a logo (image id), a colour (#rrggbb) or a Google font")
def add_item(brand_id: str, payload: ItemIn, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.add_item(db, account.id, brand_id, payload.kind, payload.value)


@router.delete("/{brand_id}/items/{item_id}", summary="Take an entry out of the set; designs keep it")
def remove_item(brand_id: str, item_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.remove_item(db, account.id, brand_id, item_id)


@router.put("/{brand_id}/items/{item_id}/role", summary="A font's role: heading, subheading, body or none")
def set_role(brand_id: str, item_id: str, payload: RoleIn, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.set_role(db, account.id, brand_id, item_id, payload.role)


@router.put("/{brand_id}/items/{item_id}/name", summary="The name of an uploaded font")
def rename_font(brand_id: str, item_id: str, payload: NameIn, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.rename_font(db, account.id, brand_id, item_id, payload.name)


@router.post("/{brand_id}/fonts", summary="Upload one font file (the body is the file; its name in X-File-Name)")
async def upload_font(brand_id: str, request: Request, account: Account, db: DbSession) -> dict[str, Any]:
    name = unquote(request.headers.get("x-file-name", ""))[:1000] or "Schrift"
    # Who may not change the set hears so before sending 20 MB.
    brands.reach(db, account.id, brand_id, "edit")
    size = request.headers.get("content-length")
    if size and size.isdigit() and int(size) > brands.FONT_MAX_BYTES:
        raise brands.font_refused(name)
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > brands.FONT_MAX_BYTES:
            raise brands.font_refused(name)
    owner, data = account.id, bytes(body)
    return await in_thread(lambda own: brands.upload_font(own, owner, brand_id, name, data))


@router.post("/{brand_id}/use", status_code=204, summary="The workbench took something from the set")
def use(brand_id: str, account: Account, db: DbSession) -> Response:
    brands.use(db, account.id, brand_id)
    return Response(status_code=204)


@router.post("/{brand_id}/trash", summary="Into the trash (only the owner)")
def trash(brand_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return brands.trash(db, account.id, brand_id)
