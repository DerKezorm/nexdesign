"""Versions of a design and the lock of the workbench. The logic lives in ``services/versions.py``."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field

from ..deps import Account, DbSession
from ..services import designs, versions

router = APIRouter(prefix="/api/designs/{design_id}", tags=["versions"])


class SessionIn(BaseModel):
    session: str = Field(max_length=64)


class BeatIn(SessionIn):
    #: Whether there was input since the last sign (the lock ends after 30 minutes without).
    input: bool = False


class CopyIn(BaseModel):
    name: str = Field(max_length=400)
    request_id: str | None = Field(default=None, max_length=64)


@router.post("/open", summary="A window opens the workbench: edit or only look")
def open_design(design_id: str, payload: SessionIn, account: Account, db: DbSession) -> dict[str, Any]:
    return versions.open_design(db, account, design_id, payload.session)


@router.post("/beat", summary="The window's sign of life")
def beat(design_id: str, payload: BeatIn, account: Account, db: DbSession) -> dict[str, Any]:
    return versions.beat(db, account, design_id, payload.session, payload.input)


@router.post("/take", summary="'Hier bearbeiten': the same account moves the editing here")
def take(design_id: str, payload: SessionIn, account: Account, db: DbSession) -> dict[str, Any]:
    return versions.take(db, account, design_id, payload.session)


@router.post("/release", status_code=204, summary="The window left: the lock ends")
def release(design_id: str, payload: SessionIn, account: Account, db: DbSession) -> Response:
    versions.release(db, account, design_id, payload.session)
    return Response(status_code=204)


@router.get("/versions", summary="Versions, newest first")
def listing(
    design_id: str, account: Account, db: DbSession, offset: int = Query(0, ge=0), limit: int = Query(30, ge=1, le=100)
) -> dict[str, Any]:
    return versions.listing(db, account, design_id, offset, limit)


@router.get("/versions/{version_id}", summary="One version with its document")
def read(design_id: str, version_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return versions.read(db, account, design_id, version_id)


@router.post("/versions/{version_id}/restore", summary="This version becomes the current state")
def restore(design_id: str, version_id: str, payload: SessionIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = versions.restore(db, account, design_id, version_id, payload.session)
    return designs.full(row)


@router.post("/versions/{version_id}/copy", status_code=201, summary="A new design with this version")
def copy(design_id: str, version_id: str, payload: CopyIn, account: Account, db: DbSession) -> dict[str, Any]:
    return designs.summary(versions.copy(db, account, design_id, version_id, payload.name, payload.request_id))
