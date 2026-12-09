"""Sharing and links for guests: the routes of the shared module teilen under ``/api/sharing``, "Mit mir
geteilt", the mail switch of My account › Notifications, and what the page for guests reads without an account. The
logic lives in ``services/sharing.py``."""

from __future__ import annotations

import re
from typing import Any, Literal

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel

from ..deps import Account, DbSession
from ..errors import error
from ..services import brands, document, images, sharing
from ..vendor import nexteilen
from ..vendor.nexteilen import api as nexteilen_api

router = APIRouter(prefix="/api", tags=["sharing"])

#: Pages for guests are no business of search engines (Technical Requirements).
NO_INDEX = {"X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-cache"}


def _viewer(account: Account) -> nexteilen.Viewer:
    return sharing.viewer_of(account)


def _refuse(code: str, message: str, status: int, field: str = "") -> Exception:
    return error(code, message, status, field=field or None)


module_router = nexteilen_api.router(
    viewer=_viewer, store=sharing.request_store, prefix="/api/sharing", error=_refuse,
    schema_names={"LevelIn": "ShareLevelIn", "LinkIn": "ShareLinkIn"},
)


# ---- Mit mir geteilt -----------------------------------------------------------------------------------------------


@router.get("/shared", summary="The designs and folders others share with the account")
def shared(account: Account, db: DbSession) -> dict[str, Any]:
    return sharing.shared_with_me(db, account.id)


@router.get("/shared/folders/{folder_id}", summary="A shared folder: its folders and designs")
def shared_folder(folder_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return sharing.shared_folder(db, account.id, folder_id)


# ---- The mail when somebody shares (My account › Notifications) ------------------------------------------------------


class ShareMailIn(BaseModel):
    on: bool


@router.get("/me/share-mail", summary="Whether a mail comes when somebody shares something with the account")
def read_share_mail(account: Account, db: DbSession) -> dict[str, bool]:
    return {"on": sharing.share_mail_of(db, account.id)}


@router.put("/me/share-mail")
def save_share_mail(payload: ShareMailIn, account: Account, db: DbSession) -> dict[str, bool]:
    return {"on": sharing.set_share_mail(db, account.id, payload.on)}


# ---- The page for guests (no account) ------------------------------------------------------------------------------


def _gone() -> Exception:
    # The same answer for every reason: revoked, run out, unknown, in the trash, deleted, account resting.
    return error("guest_gone", "This design is no longer here.", 404)


def _guest(db: DbSession, token: str) -> Any:
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,100}", token or ""):
        raise _gone()
    row = sharing.guest_design(db, token)
    if row is None:
        raise _gone()
    return row


@router.get("/guest/{token}", summary="The design behind a link for guests: name, owner's name, pages")
def guest(token: str, db: DbSession, response: Response) -> dict[str, Any]:
    row = _guest(db, token)
    response.headers.update(NO_INDEX)
    doc = document.upgrade(document.loads(row.document))
    return {"name": row.name, "owner": sharing.owner_name(db, row), "pages": row.pages,
            "format_key": row.format_key, "width": row.width, "height": row.height, "unit": row.unit,
            "document": doc, "revision": row.revision}


@router.get("/guest/{token}/images/{image_id}/{which}", summary="An image of the design, for a guest")
def guest_image(token: str, image_id: str, which: Literal["full", "display", "thumb"], db: DbSession) -> Response:
    row = _guest(db, token)
    # Only images that stand in this design: a guest reads nothing else of the server.
    if not re.fullmatch(r"[0-9a-f]{32}", image_id) or image_id not in row.document:
        raise error("not_found", "Not found.", 404)
    data, media = images.variant(db, image_id, which)
    headers = {"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff",
               "X-Robots-Tag": "noindex"}
    if media == images.TYPES["svg"]:
        headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:"
    return Response(data, media_type=media, headers=headers)


@router.get("/guest/{token}/fonts/faces", summary="The files of a family the design uses, for a guest")
def guest_faces(token: str, db: DbSession, family: str = Query(max_length=200)) -> dict[str, Any]:
    row = _guest(db, token)
    if brands.font_id_of(family.strip()) is not None and family.strip() not in row.document:
        # An uploaded font only when this design uses it; Google fonts are anybody's.
        raise error("not_found", "Not found.", 404)
    from .fonts import faces_of

    return faces_of(db, family)

