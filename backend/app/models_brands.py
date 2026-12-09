"""The tables of brand sets: a set with its logos, colours and fonts, the fonts uploaded into a set, and
which set an account used last.

A design never points at a set: what it takes from one (a colour, an image id, a font family) is copied into its
document. So a set can change, go into the trash or away for good, and every design stays as it is.

An uploaded font is a family of its own (``family`` = ``nd-<id>``, the name the documents carry) with one file per
weight and style. Its files stay on the server even when the font leaves its set: designs keep drawing with it.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class BrandSet(Base):
    __tablename__ = "brand_sets"
    __table_args__ = (Index("ix_brand_sets_owner_live", "owner_id", "trashed_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    #: At most 120 characters, blanks at the edges gone; two sets may have the same name.
    name: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    trashed_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)


class BrandItem(Base):
    """One logo, colour or font of a set, in the order they were added."""

    __tablename__ = "brand_items"
    __table_args__ = (
        Index("ix_brand_items_set", "brand_id", "kind", "position"),
        # The same colour, font or logo stands once in a set, also after a double click.
        Index("ux_brand_items_value", "brand_id", "kind", "value", unique=True),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    brand_id: Mapped[str] = mapped_column(String(32), ForeignKey("brand_sets.id", ondelete="CASCADE"))
    #: ``logo`` (an image id of "Eigene Bilder"), ``color`` (``#rrggbb``), ``font`` (a family: a Google font's name or
    #: ``nd-<id>`` of an uploaded one).
    kind: Mapped[str] = mapped_column(String(8))
    value: Mapped[str] = mapped_column(String(200))
    #: A font's role: ``heading``, ``subheading``, ``body`` or "".
    role: Mapped[str] = mapped_column(String(16), default="")
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class BrandFont(Base):
    """A font uploaded into a set: its name (taken from the file, changeable) and where it came from."""

    __tablename__ = "brand_fonts"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    #: The set it was uploaded into; files from several uploads of the same family join it.
    brand_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    #: The family's name in the font files, to join the cuts of one family.
    file_family: Mapped[str] = mapped_column(String(200), default="")
    #: The name of the first file, for "hochgeladen · VereinSans.otf".
    file_name: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class BrandFontFile(Base):
    __tablename__ = "brand_font_files"
    __table_args__ = (Index("ux_brand_font_files_cut", "font_id", "weight", "style", unique=True),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    font_id: Mapped[str] = mapped_column(String(32), ForeignKey("brand_fonts.id", ondelete="CASCADE"), index=True)
    weight: Mapped[int] = mapped_column(Integer, default=400)
    #: ``normal`` or ``italic``
    style: Mapped[str] = mapped_column(String(8), default="normal")
    #: ``ttf``, ``otf`` or ``woff2``
    format: Mapped[str] = mapped_column(String(8))
    file_name: Mapped[str] = mapped_column(String(255), default="")
    #: SHA-256 of the bytes: the same file twice stays once.
    digest: Mapped[str] = mapped_column(String(64), index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class BrandUse(Base):
    """When an account last used a set in the workbench: the set used last comes first."""

    __tablename__ = "brand_uses"

    account_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    brand_id: Mapped[str] = mapped_column(String(32), ForeignKey("brand_sets.id", ondelete="CASCADE"),
                                          primary_key=True)
    used_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
