"""Stock photos: the operator's card "Stockfotos" under Server › Dienste, the search in the side part
"Fotos", the previews through the server and taking a photo into "Meine Bilder". The logic lives in
``services/stock.py``."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field

from ..deps import Account, DbSession, OperatorAccount
from ..services import stock

router = APIRouter(tags=["stock"])


class KeyBody(BaseModel):
    key: str = Field(default="", max_length=400)


class TakeBody(BaseModel):
    source: str = Field(max_length=20)
    id: str = Field(max_length=100)
    design: str = Field(max_length=64)


@router.get("/api/server/stock", summary="The card Stockfotos: per service four characters of the key and its state")
def card(_operator: OperatorAccount, db: DbSession) -> dict[str, Any]:
    return stock.card(db)


@router.put("/api/server/stock/{service}", summary="Save (or with an empty key remove) a key; it is checked at once")
def set_key(service: str, body: KeyBody, _operator: OperatorAccount, db: DbSession) -> dict[str, Any]:
    return stock.set_key(db, service, body.key)


@router.post("/api/server/stock/{service}/check", summary="Check a saved key again at once")
def recheck(service: str, _operator: OperatorAccount, db: DbSession) -> dict[str, Any]:
    return stock.recheck(db, service)


@router.get("/api/stock/sources", summary="The stock services on for every account, and whether they are reached")
def sources(_account: Account, db: DbSession) -> dict[str, Any]:
    return {"sources": stock.sources(db), "online": stock.outside.reachable()}


@router.get("/api/stock/search", summary="Photos of the chosen services for a word, mixed one by one")
def search(
    account: Account, db: DbSession, q: str = Query("", max_length=400), page: int = Query(1, ge=1, le=50),
    sources: str = Query("", max_length=100),
) -> dict[str, Any]:
    wanted = [name for name in sources.split(",") if name in stock.SERVICES]
    lang = (account.language or account.browser_language or "en").split("-")[0].lower()
    return stock.search(db, q, wanted, page, lang)


@router.get("/api/stock/thumb", summary="A preview of Openverse, Pexels or Pixabay, through the server")
def thumb(_account: Account, u: str = Query(max_length=2000), s: str = Query(max_length=64)) -> Response:
    data, media = stock.thumb(u, s)
    return Response(data, media_type=media, headers={"Cache-Control": "private, max-age=86400"})


@router.post("/api/stock/take", status_code=201, summary="Take one photo into Meine Bilder, with its origin")
def take(body: TakeBody, account: Account, db: DbSession) -> dict[str, Any]:
    return stock.take(db, account.id, body.source, body.id, body.design)
