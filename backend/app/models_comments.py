"""Comments on a design (Werkzeugleisten): on one element or on a page, with answers below the first comment.

Accounts that reach the design comment, guests do not. A comment goes with its design; an account that is deleted
leaves its comments behind without a name. A comment on an element that is gone later stays with its page.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class DesignComment(Base):
    __tablename__ = "design_comments"
    __table_args__ = (Index("ix_design_comments_design", "design_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    design_id: Mapped[str] = mapped_column(String(32), ForeignKey("designs.id", ondelete="CASCADE"))
    #: The first comment of a thread has none; an answer names it.
    parent_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("design_comments.id", ondelete="CASCADE"), nullable=True, index=True)
    page_id: Mapped[str] = mapped_column(String(64))
    element_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    author_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="SET NULL"),
                                                  nullable=True, index=True)
    text: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    edited_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: Set on the first comment of a thread: done, hidden unless asked for.
    resolved_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
