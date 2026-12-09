"""Texte mit KI: the module's routes (Server › KI-Anbieter under ``/api/server/ai``, Mein Konto › KI under
``/api/me/ai``) and nexdesign's two tasks of the side part "Texte mit KI". The logic is in ``services/ai_texts.py``."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..deps import Account, DbSession, require_account, require_operator
from ..services import ai_texts
from ..services.ki_store import CONFIG, KiStore
from ..vendor.nexki import api as nexki_api


def _store(db: DbSession) -> KiStore:
    return KiStore(db)


module_router = nexki_api.router(config=CONFIG, store=_store, account=require_account, operator=require_operator)

router = APIRouter(tags=["ai"])


class WriteBody(BaseModel):
    task: Literal["rephrase", "shorten", "lengthen", "translate"]
    text: str = Field(max_length=ai_texts.MAX_TEXT)
    #: The language of "Nach:" for "Übersetzen".
    language: str = Field(default="", max_length=8)


class FieldIn(BaseModel):
    id: str = Field(max_length=64)
    text: str = Field(default="", max_length=ai_texts.MAX_TEXT)
    size: float = 0


class FillBody(BaseModel):
    description: str = Field(max_length=ai_texts.MAX_DESCRIPTION)
    fields: Annotated[list[FieldIn], Field(max_length=ai_texts.MAX_FIELDS)]


@router.post(
    "/api/designs/{design_id}/ai/write", summary="One proposal for a text: rephrase, shorten, lengthen, translate")
def write(design_id: str, body: WriteBody, account: Account, db: DbSession) -> dict[str, Any]:
    return {"text": ai_texts.write(db, account.id, design_id, body.task, body.text, body.language)}


@router.post("/api/designs/{design_id}/ai/fill", summary="Proposals for all text fields after a description")
def fill(design_id: str, body: FillBody, account: Account, db: DbSession) -> dict[str, Any]:
    found = ai_texts.fill(db, account.id, design_id, body.description, [one.model_dump() for one in body.fields])
    return {"fields": [{"id": key, "text": value} for key, value in found.items()]}


__all__ = ["module_router", "router"]
