"""Designs and folders of the signed-in account, formats and pages, saving the workbench.
The logic lives in ``services/designs.py``."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from ..deps import Account, DbSession
from ..services import designs, sharing, versions

router = APIRouter(prefix="/api", tags=["designs"])


class FolderIn(BaseModel):
    name: str = Field(max_length=400)
    parent_id: str | None = Field(default=None, max_length=32)
    #: Symbol (a lucide name of the kit's catalogue) and color (a key of ``FOLDER_COLORS`` or ``#rrggbb``).
    icon: str = Field(default="", max_length=40)
    color: str = Field(default="", max_length=16)


class NameIn(BaseModel):
    name: str = Field(max_length=400)


class FolderChangeIn(BaseModel):
    """Rename, symbol and color of a folder; what is left out stays."""

    name: str | None = Field(default=None, max_length=400)
    icon: str | None = Field(default=None, max_length=40)
    color: str | None = Field(default=None, max_length=16)


class PlaceIn(BaseModel):
    #: The folder to go into; ``None`` for the top.
    folder_id: str | None = Field(default=None, max_length=32)


class FormatIn(BaseModel):
    #: The name in the page's language: the format's name for a new design, "{Name} ({Format})" for another format.
    name: str = Field(max_length=400)
    format_key: str | None = Field(default=None, max_length=40)
    width: float | None = None
    height: float | None = None
    unit: Literal["px", "mm", "in"] | None = None
    #: One request id for one click: a second request with it gives the first design back.
    request_id: str | None = Field(default=None, max_length=64)


class NewDesignIn(FormatIn):
    folder_id: str | None = Field(default=None, max_length=32)
    #: What the first page holds from the start (a mockup made on its own page); checked like every saved document.
    elements: list[dict[str, Any]] | None = Field(default=None, max_length=50)


class CopyIn(BaseModel):
    name: str = Field(max_length=400)
    request_id: str | None = Field(default=None, max_length=64)
    #: The workbench's own state instead of the saved one.
    document: dict[str, Any] | None = None


class DocumentIn(BaseModel):
    document: dict[str, Any]
    #: The window that saves and the revision its changes start from; both needed, so that a save never passes the
    #: lock of another window or overwrites a change it did not see.
    session: str = Field(min_length=1, max_length=64)
    base_revision: int = Field(ge=0)
    #: "canva" once something from Canva was pasted; the mark stays for good.
    source: Literal["canva"] | None = None


class PrefsIn(BaseModel):
    sort: str | None = Field(default=None, max_length=16)
    view: str | None = Field(default=None, max_length=8)
    tool: str | None = Field(default=None, max_length=16)
    single_keys: bool | None = None


def _prefs_out(row: Any) -> dict[str, Any]:
    return {"sort": row.sort, "view": row.view, "tool": row.tool, "single_keys": row.single_keys is not False}


def _folder_out(row: Any) -> dict[str, Any]:
    return {"id": row.id, "parent_id": row.parent_id, "name": row.name, **designs.folder_look(row)}


# ---- Folders ----


@router.get("/folders", summary="The folders with their numbers, and the numbers of the sidebar")
def folders(account: Account, db: DbSession) -> dict[str, Any]:
    return designs.folder_tree(db, account.id)


@router.post("/folders", status_code=201)
def create_folder(payload: FolderIn, account: Account, db: DbSession) -> dict[str, Any]:
    return _folder_out(
        designs.create_folder(db, account.id, payload.name, payload.parent_id, icon=payload.icon, color=payload.color)
    )


@router.patch("/folders/{folder_id}", summary="Rename a folder, or give it a symbol and a color")
def change_folder(folder_id: str, payload: FolderChangeIn, account: Account, db: DbSession) -> dict[str, Any]:
    return _folder_out(
        designs.change_folder(db, account.id, folder_id, name=payload.name, icon=payload.icon, color=payload.color)
    )


@router.post("/folders/{folder_id}/move")
def move_folder(folder_id: str, payload: PlaceIn, account: Account, db: DbSession) -> dict[str, Any]:
    return _folder_out(designs.move_folder(db, account.id, folder_id, payload.folder_id))


@router.get("/folders/{folder_id}/impact", summary="What goes into the trash with the folder")
def folder_impact(folder_id: str, account: Account, db: DbSession) -> dict[str, int]:
    return designs.folder_impact(db, account.id, folder_id)


@router.post("/folders/{folder_id}/trash")
def trash_folder(folder_id: str, account: Account, db: DbSession) -> dict[str, int]:
    return designs.trash_folder(db, account.id, folder_id)


# ---- Designs ----


@router.get("/designs")
def list_designs(
    account: Account,
    db: DbSession,
    folder: str | None = Query(default=None, max_length=32),
    q: str = Query(default="", max_length=200),
    group: str = Query(default="", max_length=16),
    sort: str = Query(default="updated", max_length=16),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=60, ge=1, le=200),
    favorites: bool = Query(default=False),
) -> dict[str, Any]:
    return designs.list_designs(
        db, account.id, folder_id=folder, query=q, group=group, sort=sort, offset=offset, limit=limit,
        favorites_only=favorites,
    )


@router.post("/designs", status_code=201)
def create_design(payload: NewDesignIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = designs.create_design(
        db,
        account.id,
        name=payload.name,
        folder_id=payload.folder_id,
        format_key=payload.format_key,
        width=payload.width,
        height=payload.height,
        unit=payload.unit,
        request_id=payload.request_id,
        elements=payload.elements,
    )
    return designs.summary(row)


@router.get("/designs/{design_id}", summary="One design with its document, for the workbench")
def read_design(design_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    row, level = designs.reach(db, account.id, design_id)
    return designs.full(row, level, sharing.badges(db, [row.id]))


@router.patch("/designs/{design_id}")
def rename_design(design_id: str, payload: NameIn, account: Account, db: DbSession) -> dict[str, Any]:
    return designs.summary(designs.rename_design(db, account.id, design_id, payload.name))


@router.post("/designs/{design_id}/move")
def move_design(design_id: str, payload: PlaceIn, account: Account, db: DbSession) -> dict[str, Any]:
    return designs.summary(designs.move_design(db, account.id, design_id, payload.folder_id))


@router.post("/designs/{design_id}/copy", status_code=201)
def copy_design(design_id: str, payload: CopyIn, account: Account, db: DbSession) -> dict[str, Any]:
    return designs.summary(designs.copy_design(db, account.id, design_id, payload.name, payload.request_id,
                                                       payload.document))


@router.post("/designs/{design_id}/reformat", status_code=201, summary="A fitted copy in another format")
def reformat_design(design_id: str, payload: FormatIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = designs.reformat_design(
        db,
        account.id,
        design_id,
        name=payload.name,
        format_key=payload.format_key,
        width=payload.width,
        height=payload.height,
        unit=payload.unit,
        request_id=payload.request_id,
        elements=payload.elements,
    )
    return designs.summary(row)


class AdaptIn(BaseModel):
    document: dict[str, Any]
    format_key: str | None = Field(default=None, max_length=40)
    width: float | None = None
    height: float | None = None
    unit: Literal["px", "mm", "in"] | None = None


@router.post("/designs/{design_id}/adapt", summary="The workbench's document adapted to another format")
def adapt_design(design_id: str, payload: AdaptIn, account: Account, db: DbSession) -> dict[str, Any]:
    doc = designs.adapted(db, account.id, design_id, payload.document, payload.format_key, payload.width,
                          payload.height, payload.unit)
    return {"document": doc}


@router.put("/designs/{design_id}/document", summary="Save what the workbench changed")
def save_document(design_id: str, payload: DocumentIn, account: Account, db: DbSession) -> dict[str, Any]:
    row = versions.save(db, account, design_id, payload.document, payload.session, payload.base_revision,
                        payload.source)
    return {"revision": row.revision, "updated_at": row.updated_at.isoformat(), "pages": row.pages,
            "source": row.source}


@router.post("/designs/{design_id}/trash")
def trash_design(design_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    row = designs.trash_design(db, account.id, design_id)
    return {"id": row.id}


# ---- Trash ----


@router.get("/trash")
def trash(account: Account, db: DbSession) -> dict[str, Any]:
    return designs.trash_list(db, account.id)


@router.post("/trash/{kind}/{entry_id}/restore")
def restore(kind: str, entry_id: str, account: Account, db: DbSession) -> dict[str, Any]:
    return designs.restore(db, account.id, kind, entry_id)


@router.delete("/trash/{kind}/{entry_id}", status_code=204)
def purge(kind: str, entry_id: str, account: Account, db: DbSession) -> None:
    designs.purge(db, account.id, kind, entry_id)


@router.delete("/trash")
def empty_trash(account: Account, db: DbSession) -> dict[str, int]:
    return {"removed": designs.empty_trash(db, account.id)}


# ---- What the account chose ----


@router.get("/design-prefs")
def read_prefs(account: Account, db: DbSession) -> dict[str, Any]:
    return _prefs_out(designs.prefs(db, account.id))


@router.put("/design-prefs")
def save_prefs(payload: PrefsIn, account: Account, db: DbSession) -> dict[str, Any]:
    return _prefs_out(designs.save_prefs(db, account.id, payload.model_dump(exclude_none=True)))
