"""Fonts: the list, the files of a family, previews and "Zuletzt benutzt". The logic lives in
``services/fonts.py``."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field

from ..deps import Account, DbSession
from ..services import brands, fonts

router = APIRouter(prefix="/api/fonts", tags=["fonts"])

#: A font file never changes under its address.
FOREVER = "public, max-age=31536000, immutable"


class UseIn(BaseModel):
    family: str = Field(max_length=200)


@router.get("", summary="Every font to choose from, whether new ones load, and the account's recent ones")
def listing(account: Account, db: DbSession, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "private, no-cache"
    # The fonts uploaded into the brand sets the account sees.
    return {**fonts.listing(db, account.id), "uploaded": brands.names(db, account.id)}


def faces_of(db: DbSession, family: str) -> dict[str, Any]:
    """The files of a Google font or of a font uploaded into a brand set (with its own address)."""
    uploaded = brands.faces(db, family)
    if uploaded is not None:
        return {"family": family.strip(), "faces": uploaded}
    rows = fonts.faces(db, family)
    return {"family": family.strip(), "faces": [
        {"id": row.id, "style": row.style, "weight": row.weight, "range": row.unicode_range} for row in rows
    ]}


@router.get("/faces", summary="The files of a family, for the browser's FontFace")
def faces(account: Account, db: DbSession, family: str = Query(max_length=200)) -> dict[str, Any]:
    return faces_of(db, family)


@router.get("/file/{face_id}", summary="One font file")
def face_file(face_id: int, db: DbSession) -> Response:
    return Response(fonts.face_file(db, face_id), media_type="font/woff2", headers={"Cache-Control": FOREVER})


@router.get("/uploaded/{font_id}/{cut_id}", summary="One file of a font uploaded into a brand set")
def uploaded_file(font_id: str, cut_id: int, db: DbSession) -> Response:
    data, media = brands.face_file(db, font_id, cut_id)
    return Response(data, media_type=media, headers={"Cache-Control": "private, max-age=86400",
                                                     "X-Content-Type-Options": "nosniff"})


@router.get("/preview", summary="The font's name written in it")
def preview(db: DbSession, family: str = Query(max_length=200)) -> Response:
    return Response(fonts.preview(db, family), media_type="font/woff2", headers={"Cache-Control": FOREVER})


@router.put("/recent", summary="A font was set: it goes in front of the recent ones")
def use(payload: UseIn, account: Account, db: DbSession) -> dict[str, Any]:
    return {"recent": fonts.use(db, account.id, payload.family)}
