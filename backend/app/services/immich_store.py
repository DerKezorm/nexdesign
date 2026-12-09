"""The shared module immich (``vendor/neximmich``) over nexdesign's own tables and settings: "Aus Immich" in the
workbench's "Fotos".

- **The operator's settings** are ``immich_allowed`` (off on a new server) and ``immich_address``; the right per account
  is ``Account.immich_allowed`` (konten 1.4.1, on until the operator takes it). nexdesign adds nothing to the cards.
- **A person's connection** lies in ``immich_links``, sealed with the server's key in a context of the account.
- **What nexdesign takes:** photos only, of the kinds an upload may be (JPG, PNG, WebP, HEIC), as the original,
  up to the limit of an upload (50 MB), and the named people of Immich where the key may read them. A photo taken
  goes the way of an upload (``images.make``): it lands in "Meine Bilder" with the source ``immich`` and stays when
  Immich is gone.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from typing import Any

from fastapi import Request
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..errors import error
from ..models import Account
from ..models_immich import ImmichLink
from ..security import decrypt_secret, encrypt_secret
from ..vendor import neximmich
from . import images, settings_service

#: The kinds of photo an upload may be, by Immich's type of the original.
IMAGE_TYPES = ("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif")

CONFIG = neximmich.AppConfig(app_name="nexdesign", accepts=("image",), forms=("original",), people=True,
                             image_types=IMAGE_TYPES, logger_name="nexdesign.immich")


def configure() -> None:
    neximmich.configure(CONFIG)


def _context(account: Any) -> str:
    return f"immich|{int(account)}"


class ImmichStore:
    """``neximmich.Store`` inside one session."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- The operator -------------------------------------------------------------------------------------------

    def settings(self) -> neximmich.Settings:
        values = settings_service.get_all(self.db)
        return neximmich.Settings(address=str(values.get("immich_address") or ""),
                                  allowed=bool(values.get("immich_allowed")))

    def save_settings(self, settings: neximmich.Settings) -> None:
        settings_service.save(self.db, {"immich_address": settings.address, "immich_allowed": settings.allowed},
                              commit=False)

    def allowed(self, account: Any) -> bool:
        return bool(self.db.scalar(select(Account.immich_allowed).where(Account.id == account)))

    # --- The person's connection ---------------------------------------------------------------------------------

    def link(self, account: Any) -> str | None:
        return self.db.scalar(select(ImmichLink.sealed).where(ImmichLink.account_id == account))

    def save_link(self, account: Any, sealed: str) -> None:
        row = self.db.get(ImmichLink, account)
        if row is None:
            self.db.add(ImmichLink(account_id=account, sealed=sealed))
        else:
            row.sealed = sealed
        self.db.flush()

    def remove_link(self, account: Any) -> None:
        self.db.execute(delete(ImmichLink).where(ImmichLink.account_id == account))

    def links(self) -> int:
        return int(self.db.scalar(select(func.count()).select_from(ImmichLink)) or 0)

    def seal(self, account: Any, text: str) -> str:
        return encrypt_secret(text, _context(account))

    def unseal(self, account: Any, sealed: str) -> str:
        return decrypt_secret(sealed, _context(account))

    def time_zone(self, account: Any) -> str:
        # nexdesign keeps no time zone per account: the server's (``TZ`` of the container).
        return os.environ.get("TZ", "").strip().lstrip(":")

    # --- Taking a photo -----------------------------------------------------------------------------------------------

    def limit(self, viewer: neximmich.Viewer) -> int | None:
        return images.MAX_BYTES

    def admit(self, viewer: neximmich.Viewer, target: dict[str, Any], name: str, size: int | None) -> None:
        """Before anything is fetched: the design the photo goes into, which the person may change (who may only read
        inserts nothing), and a data folder with room."""
        from . import sharing
        from .designs import may_write

        if self.db.get(Account, viewer.id) is None:
            raise error("not_found", "Not found.", 404)
        sharing.reach_design(self.db, viewer.id, str(target.get("design") or "")[:32], "edit")
        may_write()

    def take(self, viewer: neximmich.Viewer, fetched: neximmich.Fetched, target: dict[str, Any]) -> dict[str, Any]:
        """The way of an upload (``POST /api/images``): the photo checked and kept, in "Meine Bilder" with its source;
        the page puts it onto the surface of ``target["design"]``."""
        self.admit(viewer, target, fetched.name, fetched.size)
        data = fetched.read()
        row = images.make(viewer.id, fetched.name, data, source="immich")
        self.db.add(row)
        self.db.flush()
        return images.summary(row)

    def commit(self) -> None:
        self.db.commit()


def request_store(request: Request) -> Iterator[ImmichStore]:
    """The dependency of the module's routes: a store over a session of its own."""
    from ..db import SessionLocal

    with SessionLocal() as db:
        yield ImmichStore(db)


def viewer_of(account: Account) -> neximmich.Viewer:
    return neximmich.Viewer(id=account.id, operator=account.role == "operator", language=account.language or "")
