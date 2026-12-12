"""The mockup scenes for the gallery of the workbench. The logic lives in ``services/mockups.py``; their photos and
layers are served by ``routers/images.py`` like any image."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from ..deps import Account
from ..services import mockups

router = APIRouter(prefix="/api", tags=["mockups"])


@router.get("/mockups", summary="The mockup scenes, with the fields of a new mockup element")
def list_mockups(account: Account) -> dict[str, Any]:
    return {"groups": list(mockups.GROUPS), "scenes": mockups.listing()}
