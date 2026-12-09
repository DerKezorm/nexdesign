"""Favourites ("Favoriten"): designs and templates an account marked with a star, for itself alone.

A favourite names its design or template by id and kind; it goes with the account. One whose design or template is
gone stays as a row without effect (every list joins with what is there) and is dropped when the star is taken off.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class Favorite(Base):
    __tablename__ = "favorites"

    account_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    #: "design" or "template" (built-in templates with their id "b-…").
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)
    item_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
