"""The tables of sharing: who has a design, a folder or a brand set at which level, and the
links for guests of designs. The shared module teilen (``vendor/nexteilen``) reads and writes them through
``services/sharing.py``; the tables stay the app's.

A share lives as long as its thing: a design or folder deleted for good takes its shares with it (the database
cascades), one in the trash keeps them for the way back. The same for the account shared with:
deleted for good, its shares go; while it waits its 30 days, the shares wait too.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class DesignShare(Base):
    __tablename__ = "design_shares"
    __table_args__ = (
        # One share per thing and person (teilen: sharing twice changes nothing).
        Index("ux_design_shares_design", "design_id", "account_id", unique=True),
        Index("ux_design_shares_folder", "folder_id", "account_id", unique=True),
        Index("ux_design_shares_brand", "brand_id", "account_id", unique=True),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    account_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    #: ``read``, ``edit`` or ``manage`` (brand sets: ``read`` and ``edit``).
    level: Mapped[str] = mapped_column(String(16))
    design_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("designs.id", ondelete="CASCADE"), nullable=True
    )
    folder_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("design_folders.id", ondelete="CASCADE"), nullable=True
    )
    brand_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("brand_sets.id", ondelete="CASCADE"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class DesignGuestLink(Base):
    """The link for guests of a design: one per design, its token as a hash (to find it) and sealed
    with the server's key (to copy the same address again)."""

    __tablename__ = "design_guest_links"

    design_id: Mapped[str] = mapped_column(String(32), ForeignKey("designs.id", ondelete="CASCADE"), primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    token_enc: Mapped[str] = mapped_column(String(512), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    #: The first moment it no longer holds; ``None``: until revoked.
    expires_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    #: The last day as chosen (``YYYY-MM-DD``), "" until revoked.
    expires_on: Mapped[str] = mapped_column(String(10), default="")
    #: Who made it (whose clock counts its last day).
    made_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
