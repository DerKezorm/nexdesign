"""What a connection of nexnotes or nexlore opens at nexdesign (module verbinden 0.5.0): designs for
"Einfügen › Design", found by words or by id, and the picture of a design's first page for the picture in a note or a
page and its "Auffrischen". Only with the purpose ``designs.read``, only in the folders the account gave the
connection (with every folder below); designs shared with the account only for a connection without folders, as for a
key. A design there names only its id, name, when it changed, the way to its picture and the path
that opens it, never its texts, folder or shares. The picture comes as JSON (the module reads JSON only).
"""

from __future__ import annotations

import base64
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from ..db import SessionLocal
from ..errors import error
from ..models import Account
from ..services import document, programs, renderer
from ..services.verbinden_store import CONFIG, VerbindenStore
from ..vendor import nexverbinden

router = APIRouter(prefix="/api/v1", tags=["connect"])

#: The purpose nexnotes and nexlore read designs by.
DESIGNS_READ = "designs.read"
#: How many designs one answer names at most, by words or by id.
MAX_DESIGN_CARDS = 50
DesignId = Annotated[str, Query(min_length=1, max_length=32, pattern=r"^[A-Za-z0-9_-]+$")]


class Connection:
    """Who a partner reads for: the account and the folders given (None: all, shared designs too)."""

    def __init__(self, account_id: int, areas: list[str] | None, connection_id: Any, partner: str) -> None:
        self.account_id = account_id
        self.areas = areas
        self.connection_id = connection_id
        self.partner = partner


def _token(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    return header[7:].strip() if header[:7].lower() == "bearer " else None


def connected(request: Request) -> Connection:
    """The connection behind a partner's token with ``designs.read``. Refusals in the module's form; a page of a browser
    never reaches here."""
    from datetime import UTC, datetime

    if request.headers.get("origin"):
        raise error("origin_refused", "The API is for programs, not web pages.", 403)
    with SessionLocal() as db:
        try:
            found = nexverbinden.authenticate(VerbindenStore(db), CONFIG, _token(request), datetime.now(UTC))
            nexverbinden.require(found, DESIGNS_READ)
        except nexverbinden.Refused as refusal:
            raise HTTPException(status_code=refusal.status, detail=refusal.as_dict()) from None
    areas = [str(area) for area in found.areas] if found.areas is not None else None
    return Connection(int(found.account_id), areas, found.connection_id, found.partner)


Connected = Annotated[Connection, Depends(connected)]


def _scope(db: Any, connection: Connection) -> programs.Scope:
    account = db.get(Account, connection.account_id)
    if account is None:
        raise HTTPException(status_code=401, detail=nexverbinden.Refused("token_invalid").as_dict())
    return programs.Scope(account=account, areas=connection.areas, write=False, key_id=0,
                          key_name=connection.partner, kind="connection")


def _card(item: dict[str, Any]) -> dict[str, Any]:
    """A design for a note or a page, and nothing more."""
    return {"id": item["id"], "name": item["name"], "updated": item["updated"],
            "picture": f"/api/v1/design-cards/{item['id']}/picture", "open": f"/design/{item['id']}"}


@router.get("/design-cards", summary="Designs for another nex app: by words, by id, or the ones changed last")
def design_cards(
    connection: Connected,
    q: Annotated[str, Query(max_length=200)] = "",
    design_id: Annotated[list[str] | None, Query(alias="id")] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_DESIGN_CARDS)] = 20,
) -> dict[str, Any]:
    """With ``id`` (repeated, at most 50) these designs in that order, leaving out any that is gone or out of reach;
    with ``q`` the designs whose name or words hold the words; else the ones changed last."""
    with SessionLocal() as db:
        scope = _scope(db, connection)
        if design_id is not None:
            wanted = list(dict.fromkeys(design_id))
            if len(wanted) > MAX_DESIGN_CARDS:
                raise error("invalid_input", f"At most {MAX_DESIGN_CARDS} designs at once.", 422)
            cards = []
            for one in wanted:
                try:
                    row, _level = programs.reach(db, scope, one)
                except HTTPException:
                    continue
                cards.append(_card({"id": row.id, "name": row.name, "updated": row.updated_at.isoformat()}))
            return {"designs": cards, "more": False}
        found = programs.search_designs(db, scope, q, 0, limit, links=False)
        return {"designs": [_card(item) for item in found["items"]], "more": found["more"]}


@router.get("/design-cards/{design_id}/picture", summary="The picture of a design's first page, as JSON")
def design_card_picture(
    design_id: str,
    connection: Connected,
    width: Annotated[int, Query(ge=120, le=1600)] = 960,
) -> dict[str, Any]:
    """The first page as a JPEG on white, ``width`` pixels wide, from the last saved state (base64 in JSON: the module
    reads JSON only). Drawn once per revision and width."""
    with SessionLocal() as db:
        row, _level = programs.reach(db, _scope(db, connection), design_id)
        doc, revision, updated = document.loads(row.document), row.revision, row.updated_at.isoformat()
        name, the_id = row.name, row.id
    try:
        data = renderer.kept_picture(the_id, revision, doc, width)
    except renderer.RenderError as problem:
        raise renderer.failed(problem) from None
    return {"type": "image/jpeg", "data": base64.b64encode(data).decode(), "name": name, "updated": updated,
            "pages": len(doc["pages"])}
