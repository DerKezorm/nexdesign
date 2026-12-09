"""Comments on a design (Werkzeugleisten). The rules live in ``services/comments.py``."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..deps import Account, DbSession
from ..services import comments

router = APIRouter(prefix="/api/designs/{design_id}/comments", tags=["comments"])


class CommentIn(BaseModel):
    page_id: str = Field(default="", max_length=64)
    element_id: str | None = Field(default=None, max_length=64)
    parent_id: str | None = Field(default=None, max_length=32)
    text: str = Field(max_length=4000)


class CommentChange(BaseModel):
    text: str | None = Field(default=None, max_length=4000)
    resolved: bool | None = None


@router.get("", summary="The comments of a design, as threads with their answers")
def listing(design_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return comments.listing(db, account, design_id)


@router.post("", status_code=201, summary="Comment on an element or a page, or answer a comment")
def create(design_id: str, payload: CommentIn, account: Account, db: DbSession) -> dict[str, Any]:
    return comments.create(db, account, design_id, page_id=payload.page_id, element_id=payload.element_id,
                           parent_id=payload.parent_id, text=payload.text)


@router.patch("/{comment_id}", summary="Change the own text, or mark a thread as done or open")
def change(design_id: str, comment_id: str, payload: CommentChange, account: Account, db: DbSession) -> dict[str, Any]:
    return comments.change(db, account, design_id, comment_id, text=payload.text, resolved=payload.resolved)


@router.delete("/{comment_id}", summary="Delete a comment; the first one of a thread takes its answers along")
def remove(design_id: str, comment_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return comments.remove(db, account, design_id, comment_id)
