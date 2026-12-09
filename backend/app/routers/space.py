"""The room left in the data folder, for the band "Datenordner fast voll" on the card "Speicher", and
whether the server reaches the internet, for the card "Ohne Internet" under Server › Dienste; operator
only. The card "Speicher" itself (used, parts, free of total) comes from the shared module ``sicherung``; the room each
account takes is in the list of accounts (``storage_used``)."""

from __future__ import annotations

from fastapi import APIRouter

from ..config import get_settings
from ..deps import OperatorAccount
from ..services import outside, storage

router = APIRouter(prefix="/api/server/space", tags=["storage"])


@router.get("", summary="How much room is left in the data folder, and whether it is nearly full or full")
def room(_operator: OperatorAccount) -> dict[str, int | bool]:
    found = storage.space(get_settings().data_dir)
    return {"free": found.free, "nearly_full": found.nearly_full, "full": found.full,
            "nearly_full_below": storage.NEARLY_FULL_BYTES}


@router.get("/outside", summary="Whether the server reaches the internet (Google Fonts, stock photos, update check)")
def way_out(_operator: OperatorAccount) -> dict[str, bool]:
    return {"online": outside.reachable()}
