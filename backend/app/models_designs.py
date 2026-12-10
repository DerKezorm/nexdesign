"""The tables of the designs: folders, designs and what an account chose for its list.

A design keeps its whole content in one JSON document (``Design.document``, see ``services/document.py``): the format,
the pages and their elements. Everything else on the row is a copy of what the list needs (name, format, pages, the
first page as a preview, the words to search) or bookkeeping (revision, trash). "Design als Datei" packs
that document, "Fassungen" keep earlier documents of the same design.

The trash: a design or folder put into it gets ``trashed_at``; a folder takes everything below it
along, and every row it took gets the folder's id as ``trash_root``. One entry of the trash is a row with
``trashed_at`` and without ``trash_root`` (a design or folder trashed by itself) or a folder whose ``trash_root`` is its
own id. Nothing is moved while it lies there: ``parent_id`` and ``folder_id`` keep the place it comes back to.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, Float, ForeignKey, Index, Integer, String, Text, true
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class DesignFolder(Base):
    __tablename__ = "design_folders"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    #: The folder above; ``None`` at the top. A folder above that is deleted for good leaves its own trash entries at
    #: the top.
    parent_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("design_folders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    #: At most 60 characters, blanks at the edges gone.
    name: Mapped[str] = mapped_column(String(60))
    #: Its symbol, a lucide name of the kit's catalogue (``services/symbols.py``); empty shows the folder symbol.
    icon: Mapped[str] = mapped_column(String(40), default="")
    #: Its colour: a key of ``designs.FOLDER_COLORS``, an own ``#rrggbb``, or empty for none (as in nexnotes).
    color: Mapped[str] = mapped_column(String(16), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    trashed_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    trash_root: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    #: The name of the folder it lay in, once that folder was deleted for good while this waited in the trash: the
    #: trash still says where it came from and that it comes back at the top.
    origin_name: Mapped[str | None] = mapped_column(String(60), nullable=True)


class Design(Base):
    __tablename__ = "designs"
    __table_args__ = (
        Index("ix_designs_owner_live", "owner_id", "trashed_at"),
        # One design for one click on "Anlegen", however often the request arrives.
        Index("ux_designs_request", "owner_id", "request_id", unique=True),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    folder_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("design_folders.id", ondelete="SET NULL"), nullable=True, index=True
    )
    #: At most 120 characters.
    name: Mapped[str] = mapped_column(String(120))
    #: The format the design was made in (``services/formats.json``); "" for an own size. Its size stays the design's
    #: own even when a later version changes the list.
    format_key: Mapped[str] = mapped_column(String(40), default="")
    #: The group of the format for the filter; "" for an own size, which shows under "Alle" only.
    format_group: Mapped[str] = mapped_column(String(16), default="", index=True)
    width: Mapped[float] = mapped_column(Float)
    height: Mapped[float] = mapped_column(Float)
    #: px, mm or in: the unit the design was made in, kept in the workbench too.
    unit: Mapped[str] = mapped_column(String(2))
    pages: Mapped[int] = mapped_column(Integer, default=1)
    #: The whole design as JSON (``services/document.py``).
    document: Mapped[str] = mapped_column(Text)
    #: Counts up with every saved change of the document.
    revision: Mapped[int] = mapped_column(Integer, default=1)
    #: The texts of the design, folded, for the search.
    search_text: Mapped[str] = mapped_column(Text, default="")
    #: The first page, cut down to what a tile draws (JSON).
    preview: Mapped[str] = mapped_column(Text, default="")
    #: Where the design came from, for the badges of a tile: "" or "canva".
    source: Mapped[str] = mapped_column(String(16), default="")
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    trashed_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
    trash_root: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    #: The name of the folder it lay in, once that folder was deleted for good while this waited in the trash: the
    #: trash still says where it came from and that it comes back at the top.
    origin_name: Mapped[str | None] = mapped_column(String(60), nullable=True)
    #: Who saved last: the account, its name then, and the window (versions carry a person, a stale window's changes
    #: become a copy when somebody else saved meanwhile).
    edited_by: Mapped[int | None] = mapped_column(Integer, nullable=True)
    edited_name: Mapped[str] = mapped_column(String(100), default="")
    edited_session: Mapped[str] = mapped_column(String(64), default="")


class DesignVersion(Base):
    """An earlier state of a design: one per work session and one before every restore,
    thinned out by age. The name of the person stays as it was then, also after the account is gone."""

    __tablename__ = "design_versions"
    __table_args__ = (Index("ix_design_versions_design", "design_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    design_id: Mapped[str] = mapped_column(String(32), ForeignKey("designs.id", ondelete="CASCADE"))
    document: Mapped[str] = mapped_column(Text)
    preview: Mapped[str] = mapped_column(Text, default="")
    author_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    author_name: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class DesignLock(Base):
    """Who edits a design right now: one window at a time. It ends by itself after 5 minutes
    without a sign of life or 30 minutes without input."""

    __tablename__ = "design_locks"

    design_id: Mapped[str] = mapped_column(String(32), ForeignKey("designs.id", ondelete="CASCADE"), primary_key=True)
    account_id: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(100), default="")
    session: Mapped[str] = mapped_column(String(64))
    beat_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    input_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class DesignPrefs(Base):
    """What an account chose for its list: sort and view, on every device the same."""

    __tablename__ = "design_prefs"

    account_id: Mapped[int] = mapped_column(Integer, ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    #: updated | created | name
    sort: Mapped[str] = mapped_column(String(16), default="updated")
    #: tiles | list
    view: Mapped[str] = mapped_column(String(8), default="tiles")
    #: The tool of the workbench chosen last; "" until one was chosen.
    tool: Mapped[str] = mapped_column(String(16), default="")
    #: The mail "X hat Y mit dir geteilt": on unless the person switched it off under
    #: My account › Notifications.
    share_mail: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    #: The workbench's shortcuts of one letter (T, R, C, L): on unless the person switched them off under
    #: My account › Appearance.
    single_keys: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())


class DesignTemplate(Base):
    """A template of the gallery: a copy of a design from the moment it was offered, or opened from a
    ``.nexdesign`` file. Built-in templates are not rows: they come with nexdesign.

    Withdrawing only marks it (``withdrawn_at``), so "Rückgängig" brings it back unchanged. When the account
    that offered it is deleted for good, the template goes to the operator; ``former_owner_id`` remembers the
    account while it can still be brought back."""

    __tablename__ = "design_templates"
    __table_args__ = (
        Index("ix_design_templates_live", "withdrawn_at", "created_at"),
        # One template for one click on "Anbieten" or "Öffnen".
        Index("ux_design_templates_request", "owner_id", "request_id", unique=True),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    owner_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    former_owner_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    #: The name of who offered it, as it was then; the list shows the account's current name while it exists.
    owner_name: Mapped[str] = mapped_column(String(100), default="")
    name: Mapped[str] = mapped_column(String(120))
    #: one of ``services.templates.OCCASIONS``
    occasion: Mapped[str] = mapped_column(String(16))
    #: The words, as a JSON list.
    tags: Mapped[str] = mapped_column(Text, default="[]")
    description: Mapped[str] = mapped_column(Text, default="")
    format_key: Mapped[str] = mapped_column(String(40), default="")
    format_group: Mapped[str] = mapped_column(String(16), default="", index=True)
    width: Mapped[float] = mapped_column(Float)
    height: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(2))
    pages: Mapped[int] = mapped_column(Integer, default=1)
    document: Mapped[str] = mapped_column(Text)
    preview: Mapped[str] = mapped_column(Text, default="")
    #: Name and words, folded, for the search.
    search_text: Mapped[str] = mapped_column(Text, default="")
    #: "" or "canva".
    source: Mapped[str] = mapped_column(String(16), default="")
    #: Whether its document moves (``services.motion.moves``), for the filter "Bewegt" and the play mark of the tile.
    animated: Mapped[bool] = mapped_column(Boolean, default=False)
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)
    withdrawn_at: Mapped[datetime | None] = mapped_column(UtcDateTime, nullable=True)
