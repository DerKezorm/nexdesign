"""Favourites of the signed-in account (Stern on designs and templates). The logic lives in
``services/favorites.py``; the lists of designs, shared designs and templates carry ``favorite`` and filter with
``favorites=true``."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Path
from pydantic import BaseModel

from ..deps import Account, DbSession
from ..services import favorites

router = APIRouter(prefix="/api", tags=["favorites"])


class FavoriteIn(BaseModel):
    favorite: bool


@router.put("/favorites/{kind}/{item_id}", summary="Set or take off the star of a design or a template")
def mark(payload: FavoriteIn, account: Account, db: DbSession, kind: str = Path(max_length=16),
         item_id: str = Path(max_length=64)) -> dict[str, Any]:
    return {"favorite": favorites.mark(db, account.id, kind, item_id, payload.favorite)}
