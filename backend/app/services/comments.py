"""Comments on a design (Werkzeugleisten): who may write, answer, mark as done, change and delete them.

Everyone who reaches the design (also with "read") writes and answers, and marks a thread as done or open again. A
comment's text is changed by its author only; deleting is for the author and for "manage" and the owner. Deleting
the first comment of a thread takes its answers along.
"""

from __future__ import annotations

import logging
import secrets
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..errors import error
from ..models import Account, utcnow
from ..models_comments import DesignComment
from ..security import account_out
from . import sharing

logger = logging.getLogger("nexdesign.comments")

#: Longer texts are refused, not cut.
MOST_CHARACTERS = 2000
#: Comments of one design, answers included.
MOST_COMMENTS = 1000


def _person(row: Account | None) -> dict[str, Any] | None:
    if row is None:
        return None
    # The stamp of the profile picture, as the page's avatars take it; none for an account that is out.
    stamp = row.avatar_at.isoformat() if row.avatar_at is not None and not account_out(row) else None
    return {"id": row.id, "name": row.display_name or row.name, "avatar": stamp}


def _clean(text: str) -> str:
    text = (text or "").strip()
    if not text:
        raise error("comment_empty", "A comment needs a text.")
    if len(text) > MOST_CHARACTERS:
        raise error("comment_too_long", "A comment has at most 2000 characters.", most=MOST_CHARACTERS)
    return text


def _out(row: DesignComment, people: dict[int, Account], me: int, level: str) -> dict[str, Any]:
    mine = row.author_id == me
    return {
        "id": row.id,
        "page_id": row.page_id,
        "element_id": row.element_id,
        "author": _person(people.get(row.author_id)) if row.author_id is not None else None,
        "text": row.text,
        "created_at": row.created_at.isoformat(),
        "edited": row.edited_at is not None,
        "mine": mine,
        "can_delete": mine or sharing.allows(level, "manage"),
    }


def listing(db: Session, account: Account, design_id: str) -> dict[str, Any]:
    """The threads of a design, oldest first, each with its answers."""
    _, level = sharing.reach_design(db, account.id, design_id)
    rows = list(db.scalars(select(DesignComment).where(DesignComment.design_id == design_id)
                           .order_by(DesignComment.created_at, DesignComment.id)))
    authors = {row.author_id for row in rows if row.author_id is not None}
    people = {row.id: row for row in db.scalars(select(Account).where(Account.id.in_(authors)))} if authors else {}
    threads: list[dict[str, Any]] = []
    answers: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        if row.parent_id is None:
            threads.append({**_out(row, people, account.id, level), "resolved": row.resolved_at is not None,
                            "answers": answers.setdefault(row.id, [])})
        else:
            answers.setdefault(row.parent_id, []).append(_out(row, people, account.id, level))
    return {"comments": threads}


def _thread(db: Session, design_id: str, comment_id: str) -> DesignComment:
    row = db.get(DesignComment, comment_id) if comment_id and len(comment_id) <= 32 else None
    if row is None or row.design_id != design_id:
        raise error("not_found", "Not found.", 404)
    return row


def create(db: Session, account: Account, design_id: str, *, page_id: str, element_id: str | None,
           parent_id: str | None, text: str) -> dict[str, Any]:
    sharing.reach_design(db, account.id, design_id)
    text = _clean(text)
    if parent_id:
        parent = _thread(db, design_id, parent_id)
        # An answer to an answer goes below the thread's first comment.
        if parent.parent_id is not None:
            parent = _thread(db, design_id, parent.parent_id)
        page_id, element_id, parent_id = parent.page_id, parent.element_id, parent.id
    elif not page_id:
        raise error("comment_without_page", "A comment belongs to a page.")
    count = db.scalar(select(func.count()).select_from(DesignComment).where(DesignComment.design_id == design_id))
    if (count or 0) >= MOST_COMMENTS:
        raise error("too_many_comments", "This design has as many comments as it can take.", most=MOST_COMMENTS)
    row = DesignComment(id=secrets.token_hex(16), design_id=design_id, parent_id=parent_id, page_id=page_id[:64],
                        element_id=(element_id or None) and element_id[:64], author_id=account.id, text=text)
    db.add(row)
    if parent_id:
        # Somebody answers: the thread is open again.
        db.get(DesignComment, parent_id).resolved_at = None  # type: ignore[union-attr]
    db.commit()
    logger.info("Comment added design=%s comment=%s answer=%s", design_id, row.id, bool(parent_id))
    return listing(db, account, design_id)


def change(db: Session, account: Account, design_id: str, comment_id: str, *, text: str | None,
           resolved: bool | None) -> dict[str, Any]:
    sharing.reach_design(db, account.id, design_id)
    row = _thread(db, design_id, comment_id)
    if text is not None:
        if row.author_id != account.id:
            raise error("not_allowed", "Only its author changes a comment.", 403)
        row.text = _clean(text)
        row.edited_at = utcnow()
    if resolved is not None:
        if row.parent_id is not None:
            raise error("not_allowed", "Only a whole thread is marked as done.", 403)
        row.resolved_at = utcnow() if resolved else None
    db.commit()
    return listing(db, account, design_id)


def remove(db: Session, account: Account, design_id: str, comment_id: str) -> dict[str, Any]:
    _, level = sharing.reach_design(db, account.id, design_id)
    row = _thread(db, design_id, comment_id)
    if row.author_id != account.id and not sharing.allows(level, "manage"):
        raise error("not_allowed", "Only its author or who manages the design deletes a comment.", 403)
    db.delete(row)
    db.commit()
    logger.info("Comment deleted design=%s comment=%s", design_id, comment_id)
    return listing(db, account, design_id)
