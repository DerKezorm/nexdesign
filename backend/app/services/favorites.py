"""Favourites (Stern): an account marks designs it reaches and templates of the gallery; the lists show the star and
filter by it. Nobody else sees another account's favourites."""

from __future__ import annotations

from sqlalchemy import Select, delete, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.orm import Session

from ..errors import error
from ..models_favorites import Favorite

KINDS = ("design", "template")


def _kind(kind: str) -> str:
    if kind not in KINDS:
        raise error("not_found", "Not found.", 404)
    return kind


def ids_of(account_id: int, kind: str) -> Select[tuple[str]]:
    """The ids of the account's favourites of one kind, as a query to filter with."""
    return select(Favorite.item_id).where(Favorite.account_id == account_id, Favorite.kind == _kind(kind))


def ids(db: Session, account_id: int, kind: str) -> set[str]:
    return set(db.scalars(ids_of(account_id, kind)).all())


def _reach(db: Session, account_id: int, kind: str, item_id: str) -> None:
    """Only what the account reaches gets a star: a design it may read, a template of the gallery."""
    if kind == "design":
        from . import sharing

        sharing.reach_design(db, account_id, item_id)
        return
    from . import builtin, templates

    if builtin.by_id(item_id) is None:
        templates._row(db, item_id)


def mark(db: Session, account_id: int, kind: str, item_id: str, on: bool) -> bool:
    """Sets or takes off the star; taking off always works, also for something that is gone. Answers the new state."""
    _kind(kind)
    if not on:
        db.execute(delete(Favorite).where(Favorite.account_id == account_id, Favorite.kind == kind,
                                          Favorite.item_id == item_id))
        db.commit()
        return False
    _reach(db, account_id, kind, item_id)
    if db.get(Favorite, (account_id, kind, item_id)) is None:
        from . import designs

        designs.may_write()
        # Two clicks on the star at once both find no star; the second insert is then a star that is already there.
        db.execute(insert(Favorite).values(account_id=account_id, kind=kind, item_id=item_id)
                   .on_conflict_do_nothing())
        db.commit()
    return True
