"""The tables of fonts and images.

Both live in the database as blobs, so a backup (only the database and the key, ``services/backup_hooks.py``) holds
every font and image a design uses, and a server without internet shows a restored design as it was.
What can be made again (previews of fonts, smaller versions of images) is thinned out of backups by ``keep_out`` steps.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import ForeignKey, Index, Integer, LargeBinary, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class FontFace(Base):
    """One file of a Google font: a weight and style for a range of characters (Google cuts a family into such files,
    the browser loads only the ones its text needs). The file itself comes from Google the first time a browser asks
    for it and stays."""

    __tablename__ = "font_faces"
    __table_args__ = (Index("ix_font_faces_family", "family"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    family: Mapped[str] = mapped_column(String(120))
    #: normal | italic
    style: Mapped[str] = mapped_column(String(8))
    weight: Mapped[int] = mapped_column(Integer)
    unicode_range: Mapped[str] = mapped_column(Text, default="")
    #: Where Google keeps the file (always under https://fonts.gstatic.com/).
    source_url: Mapped[str] = mapped_column(Text)
    data: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class FontPreview(Base):
    """The name of a font written in itself, as a tiny font file holding only those letters (for the list of fonts).
    Fetched once, never in a backup."""

    __tablename__ = "font_previews"

    family: Mapped[str] = mapped_column(String(120), primary_key=True)
    data: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class FontRecent(Base):
    """A font an account set, for "Zuletzt benutzt": the newest 8 are kept, on every device."""

    __tablename__ = "font_recent"

    account_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    family: Mapped[str] = mapped_column(String(120), primary_key=True)
    used_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class DesignImage(Base):
    """An image of "Meine Bilder": the file as it came, a version every browser draws in full size (for the
    export), a smaller one for the workbench and a thumbnail for the list. Deleting only hides it from the list:
    designs and their versions keep showing it."""

    __tablename__ = "design_images"
    __table_args__ = (Index("ix_design_images_owner", "owner_id", "deleted_at", "created_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"))
    #: The file's name as it came (or "Eingefügtes Bild"), at most 255 characters.
    name: Mapped[str] = mapped_column(String(255))
    #: jpg | png | webp | heic | svg
    kind: Mapped[str] = mapped_column(String(8))
    width: Mapped[int] = mapped_column(Integer)
    height: Mapped[int] = mapped_column(Integer)
    size: Mapped[int] = mapped_column(Integer)
    original: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
    #: Full size in a form every browser draws (HEIC turned into JPG or PNG, a turned photo turned upright, colours for
    #: print made RGB); ``None`` when the original is that already.
    full: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    full_type: Mapped[str] = mapped_column(String(32), default="")
    #: At most 2048 pixels on the long side, for the workbench; made again when missing.
    display: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    #: At most 320 pixels on the long side, for "Meine Bilder"; made again when missing.
    thumb: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True, deferred=True)
    #: Where it came from: "" (uploaded), "immich" or a stock service.
    source: Mapped[str] = mapped_column(String(16), default="")
    credit: Mapped[str] = mapped_column(String(200), default="")
    #: A stock photo's origin as JSON: service, author, author_url, license, license_url,
    #: page_url; "" for every other image.
    origin: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
