"""The routes of the shared module immich: ``/api/immich`` for the page, with connecting under My account ›
Connections and the operator's card under Server › Connections. Who asks comes from ``deps.require_account``;
refusals in nexdesign's form (``errors.error``). The iPhone app comes with DESIGNIOS."""

from __future__ import annotations

from typing import Any

from ..deps import Account
from ..errors import error
from ..services.immich_store import request_store, viewer_of
from ..vendor.neximmich import api as immich_api

#: The module's bodies under names of their own in the description, beside nexdesign's own schemas.
SCHEMA_NAMES = {"KeyIn": "ImmichKeyIn", "SearchIn": "ImmichSearchIn", "TakeIn": "ImmichTakeIn",
                "AdminIn": "ImmichAdminIn"}


def _viewer(account: Account) -> Any:
    return viewer_of(account)


def _refusal(code: str, message: str, status: int, values: dict[str, Any]) -> Exception:
    return error(code, message, status, **values)


router = immich_api.router(viewer=_viewer, store=request_store, prefix="/api/immich", setup=True, error=_refusal,
                           tags=["immich"], schema_names=SCHEMA_NAMES)
