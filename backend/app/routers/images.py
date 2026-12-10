"""Own images: upload, "Meine Bilder", the versions, delete and bring back. The logic lives in
``services/images.py``."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Query, Request, Response

from ..db import in_thread
from ..deps import Account, DbSession
from ..errors import error
from ..services import images

router = APIRouter(prefix="/api/images", tags=["images"])

FOREVER = "private, max-age=31536000, immutable"
#: An SVG is drawn as an image; should it be opened on its own, it may still run and load nothing.
SVG_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:"


@router.post("", status_code=201, summary="Upload one image (the body is the file; its name in X-File-Name)")
async def upload(request: Request, account: Account, hidden: bool = Query(False)) -> dict[str, Any]:
    from urllib.parse import unquote

    name = unquote(request.headers.get("x-file-name", ""))[:1000] or "Bild"
    size = request.headers.get("content-length")
    if size and size.isdigit() and int(size) > images.MAX_BYTES:
        raise images.refused(name)
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > images.MAX_BYTES:
            raise images.refused(name)
    if not body:
        raise error("image_broken", "The file cannot be opened.", 422, name=name)
    owner, data = account.id, bytes(body)
    return await in_thread(lambda own: images.summary(images.upload(own, owner, name, data, hidden=hidden)))


@router.get("", summary="Meine Bilder, newest first")
def listing(
    account: Account, db: DbSession, offset: int = Query(0, ge=0), limit: int = Query(60, ge=1, le=200)
) -> dict[str, Any]:
    return images.listing(db, account.id, offset, limit)


@router.get("/{image_id}", summary="Name and size of an image")
def info(image_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return images.summary(images.info(db, image_id))


@router.get("/{image_id}/{which}", summary="One version of an image")
def variant(
    image_id: str, which: Literal["original", "full", "display", "thumb"], account: Account, db: DbSession
) -> Response:
    data, media = images.variant(db, image_id, which)
    headers = {"Cache-Control": FOREVER, "X-Content-Type-Options": "nosniff"}
    if media == images.TYPES["svg"]:
        headers["Content-Security-Policy"] = SVG_POLICY
    return Response(data, media_type=media, headers=headers)


@router.delete("/{image_id}", status_code=204, summary="Out of Meine Bilder; designs keep it")
def delete(image_id: str, account: Account, db: DbSession) -> Response:
    images.delete(db, account.id, image_id)
    return Response(status_code=204)


@router.post("/{image_id}/restore", summary="Back into Meine Bilder (Rückgängig)")
def restore(image_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return images.summary(images.restore(db, account.id, image_id))
