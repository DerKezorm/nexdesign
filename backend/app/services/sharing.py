"""Sharing over the shared module teilen (``vendor/nexteilen``): designs and folders with other accounts at
``read``, ``edit`` or ``manage``, brand sets at ``read`` or ``edit``, and the link for guests of a design.

- **Who reaches what:** the owner everything; others what is shared with them, a design directly or through any folder
  above it, at the highest of these levels (inherited as in nexnotes). ``read`` looks, presents,
  downloads and copies; ``edit`` changes in the workbench; ``manage`` shares on top. Only the owner moves and
  deletes.
- **Resting:** a design or folder in the trash, or one whose owner's account is deleted and waits its 30 days, is gone
  for everybody else and its link shows no design; brought back, sharing and link hold as before.
  A blocked owner's designs stay for the accounts they are shared with, but the links for guests rest.
- **The link for guests:** only designs, while the operator allows links for guests (the setting ``guest_links``, on
  from the start). Its token is sealed with the server's key, so the same address can be copied again; the page is
  ``/g/<token>``.

The tables are the app's (``models_sharing.py``); the module brings the dialog's routes, the people with
their pictures (never their addresses) and the mail "X hat Y mit dir geteilt", which a person switches off under My
account › Notifications (``DesignPrefs.share_mail``).
"""

from __future__ import annotations

import logging
import os
from collections.abc import Iterator
from datetime import UTC, tzinfo
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..errors import error
from ..models import Account
from ..models_brands import BrandSet
from ..models_designs import Design, DesignFolder, DesignPrefs
from ..models_sharing import DesignGuestLink, DesignShare
from ..security import account_out, decrypt_secret, encrypt_secret
from ..vendor import nexpost, nexteilen
from . import settings_service

logger = logging.getLogger("nexdesign.sharing")

DESIGN = "design"
FOLDER = "folder"
BRAND = "brand"
KINDS = (DESIGN, FOLDER, BRAND)
OWNER = "owner"
RANK = {"read": 1, "edit": 2, "manage": 3, OWNER: 4}
#: The context the token of a link for guests is sealed with.
TOKEN_CONTEXT = "guest-link"
#: Where the mail's button leads.
LINKS = {DESIGN: "/design/{id}", FOLDER: "/shared/folder/{id}", BRAND: "/brands/{id}"}
#: Folders nest at most this deep in practice; the walk upwards stops here whatever happens.
DEPTH = 200


def _text_id(text: str) -> str:
    if not text or len(text) > 32:
        raise ValueError(text)
    return text


def configure() -> None:
    nexteilen.configure(nexteilen.AppConfig(
        app_name="nexdesign",
        kinds=(
            nexteilen.Kind(DESIGN, levels=(nexteilen.READ, nexteilen.EDIT, nexteilen.MANAGE), guest=True,
                           thing_id=_text_id,
                           phrase={"de": "das Design „{name}“", "en": "the design “{name}”",
                                   "fr": "le design « {name} »"}),
            nexteilen.Kind(FOLDER, levels=(nexteilen.READ, nexteilen.EDIT, nexteilen.MANAGE), guest=False,
                           thing_id=_text_id,
                           phrase={"de": "den Ordner „{name}“", "en": "the folder “{name}”",
                                   "fr": "le dossier « {name} »"}),
            nexteilen.Kind(BRAND, levels=(nexteilen.READ, nexteilen.EDIT), guest=False, thing_id=_text_id,
                           phrase={"de": "das Marken-Set „{name}“", "en": "the brand set “{name}”",
                                   "fr": "le kit de marque « {name} »"}),
        ),
        guest_path=lambda kind, token: f"/g/{token}",
    ))


# ---- Who reaches what --------------------------------------------------------------------------------------------


def _owner_gone(db: Session, owner_id: int) -> bool:
    """A deleted owner's things rest for everybody else; a blocked owner's stay."""
    owner = db.get(Account, owner_id)
    return owner is None or owner.deleted_at is not None


def _chain(db: Session, folder_id: str | None) -> list[str]:
    """The folder and every folder above it."""
    found: list[str] = []
    while folder_id and folder_id not in found and len(found) < DEPTH:
        found.append(folder_id)
        folder_id = db.scalar(select(DesignFolder.parent_id).where(DesignFolder.id == folder_id))
    return found


def _best(levels: list[str]) -> str | None:
    return max(levels, key=lambda level: RANK.get(level, 0)) if levels else None


def _folder_shares(db: Session, account_id: int, folders: list[str]) -> list[str]:
    if not folders:
        return []
    return list(db.scalars(select(DesignShare.level).where(DesignShare.account_id == account_id,
                                                           DesignShare.folder_id.in_(folders))))


def design_level(db: Session, account_id: int, row: Design) -> str | None:
    """``owner``, ``manage``, ``edit``, ``read`` or None. Others reach no design in the trash."""
    if row.owner_id == account_id:
        return OWNER
    if row.trashed_at is not None or _owner_gone(db, row.owner_id):
        return None
    levels = list(db.scalars(select(DesignShare.level).where(DesignShare.account_id == account_id,
                                                             DesignShare.design_id == row.id)))
    levels += _folder_shares(db, account_id, _chain(db, row.folder_id))
    return _best(levels)


def folder_level(db: Session, account_id: int, row: DesignFolder) -> str | None:
    if row.owner_id == account_id:
        return OWNER
    if row.trashed_at is not None or _owner_gone(db, row.owner_id):
        return None
    return _best(_folder_shares(db, account_id, _chain(db, row.id)))


def allows(level: str | None, need: str) -> bool:
    return level is not None and RANK.get(level, 0) >= RANK[need]


def reach_design(db: Session, account_id: int, design_id: str, need: str = "read", *,
                 live: bool = True) -> tuple[Design, str]:
    """A design the account may use as ``need`` says, and its level. Not reached answers like one that is not there;
    reached but not enough is refused as such."""
    row = db.get(Design, design_id) if design_id and len(design_id) <= 32 else None
    if row is None or (live and row.trashed_at is not None):
        raise error("not_found", "Not found.", 404)
    level = design_level(db, account_id, row)
    if level is None:
        raise error("not_found", "Not found.", 404)
    if not allows(level, need):
        raise error("not_allowed", "You may not do this with this design.", 403)
    return row, level


def reach_folder(db: Session, account_id: int, folder_id: str) -> tuple[DesignFolder, str]:
    row = db.get(DesignFolder, folder_id) if folder_id and len(folder_id) <= 32 else None
    if row is None or row.trashed_at is not None:
        raise error("not_found", "Not found.", 404)
    level = folder_level(db, account_id, row)
    if level is None:
        raise error("not_found", "Not found.", 404)
    return row, level


# ---- Badges, "Mit mir geteilt" -------------------------------------------------------------------------------------


def _name(row: Account | None) -> str:
    return (row.display_name or row.name) if row is not None else ""


def badges(db: Session, design_ids: list[str]) -> dict[str, dict[str, Any]]:
    """For the owner's tiles: with whom each design is shared (directly) and whether it has a link."""
    if not design_ids:
        return {}
    found: dict[str, dict[str, Any]] = {key: {"shared_with": [], "guest_link": False} for key in design_ids}
    rows = db.execute(select(DesignShare.design_id, Account.display_name, Account.name)
                      .join(Account, Account.id == DesignShare.account_id)
                      .where(DesignShare.design_id.in_(design_ids), Account.deleted_at.is_(None))
                      .order_by(DesignShare.created_at, DesignShare.id)).all()
    for design_id, shown, name in rows:
        found[design_id]["shared_with"].append(shown or name)
    for (design_id,) in db.execute(select(DesignGuestLink.design_id).where(DesignGuestLink.design_id.in_(design_ids))):
        found[design_id]["guest_link"] = True
    return found


def _visible_design_shares(db: Session, account_id: int) -> list[tuple[DesignShare, Design, Account]]:
    from . import designs

    return list(db.execute(
        select(DesignShare, Design, Account)
        .options(*designs.WITHOUT_DOCUMENT)
        .join(Design, Design.id == DesignShare.design_id)
        .join(Account, Account.id == Design.owner_id)
        .where(DesignShare.account_id == account_id, Design.trashed_at.is_(None), Account.deleted_at.is_(None))
        .order_by(Design.updated_at.desc())
    ).all())


def _visible_folder_shares(db: Session, account_id: int) -> list[tuple[DesignShare, DesignFolder, Account]]:
    return list(db.execute(
        select(DesignShare, DesignFolder, Account)
        .join(DesignFolder, DesignFolder.id == DesignShare.folder_id)
        .join(Account, Account.id == DesignFolder.owner_id)
        .where(DesignShare.account_id == account_id, DesignFolder.trashed_at.is_(None),
               Account.deleted_at.is_(None))
        .order_by(func.nx_sort(DesignFolder.name))
    ).all())


def shared_count(db: Session, account_id: int) -> int:
    return len(_visible_design_shares(db, account_id)) + len(_visible_folder_shares(db, account_id))


def _folder_counts(db: Session, folder: DesignFolder) -> int:
    """The designs in a folder and every folder below it."""
    rows = list(db.scalars(select(DesignFolder).where(DesignFolder.owner_id == folder.owner_id,
                                                      DesignFolder.trashed_at.is_(None))))
    children: dict[str | None, list[str]] = {}
    for row in rows:
        children.setdefault(row.parent_id, []).append(row.id)
    inside, stack = {folder.id}, [folder.id]
    while stack:
        for child in children.get(stack.pop(), []):
            if child not in inside:
                inside.add(child)
                stack.append(child)
    return int(db.scalar(select(func.count()).select_from(Design).where(
        Design.folder_id.in_(inside), Design.trashed_at.is_(None))) or 0)


def shared_with_me(db: Session, account_id: int) -> dict[str, Any]:
    """"Mit mir geteilt": the designs and folders shared with the account directly, each with its owner
    and the level; resting ones are left out."""
    from . import designs, favorites

    starred = favorites.ids(db, account_id, "design")
    items = []
    for share, row, owner in _visible_design_shares(db, account_id):
        level = design_level(db, account_id, row) or share.level
        items.append({**designs.summary(row), "level": level, "owner": _name(owner), "favorite": row.id in starred})
    folders = []
    for share, folder, owner in _visible_folder_shares(db, account_id):
        folders.append({"id": folder.id, "name": folder.name, **designs.folder_look(folder), "owner": _name(owner),
                        "level": folder_level(db, account_id, folder) or share.level,
                        "designs_total": _folder_counts(db, folder)})
    return {"designs": items, "folders": folders}


def shared_folder(db: Session, account_id: int, folder_id: str) -> dict[str, Any]:
    """A folder shared with the account, or one inside it: its folders and designs with the folder's level,
    and the way down from the shared folder for the breadcrumbs."""
    from . import designs

    folder, level = reach_folder(db, account_id, folder_id)
    path = []
    for step in reversed(_chain(db, folder.id)):
        row = db.get(DesignFolder, step)
        if row is None:
            continue
        if path or folder_level(db, account_id, row) is not None:
            path.append({"id": row.id, "name": row.name})
    children = db.scalars(select(DesignFolder).where(DesignFolder.parent_id == folder.id,
                                                     DesignFolder.trashed_at.is_(None))
                          .order_by(func.nx_sort(DesignFolder.name))).all()
    rows = db.scalars(select(Design).options(*designs.WITHOUT_DOCUMENT)
                      .where(Design.folder_id == folder.id, Design.trashed_at.is_(None))
                      .order_by(Design.updated_at.desc())).all()
    owner = db.get(Account, folder.owner_id)
    return {
        "folder": {"id": folder.id, "name": folder.name, **designs.folder_look(folder), "level": level,
                   "owner": _name(owner)},
        "path": path,
        "folders": [
            {"id": row.id, "name": row.name, **designs.folder_look(row), "designs_total": _folder_counts(db, row)}
            for row in children
        ],
        "designs": [{**designs.summary(row), "level": level, "owner": _name(owner)} for row in rows],
    }


# ---- Guests ----------------------------------------------------------------------------------------------------------


def guest_design(db: Session, token: str) -> Design | None:
    """The design behind a guest's token while it holds, else None for every reason alike: revoked, run
    out, unknown, in the trash, gone, links switched off, the owner's account blocked or deleted."""
    store = TeilenStore(db)
    found = nexteilen.guest.find(store, token)
    if found is None:
        return None
    thing, _link = found
    row = db.get(Design, thing.id)
    owner = db.get(Account, row.owner_id) if row is not None else None
    if row is None or account_out(owner):
        return None
    return row


def owner_name(db: Session, row: Design) -> str:
    return _name(db.get(Account, row.owner_id))


# ---- For the accounts side ---------------------------------------------------------------------------------------


def counts(db: Session, owner: int) -> tuple[int, int]:
    """Its designs shared with others, and its links for guests."""
    shared = db.scalar(select(func.count(func.distinct(DesignShare.design_id)))
                       .where(DesignShare.owner_id == owner, DesignShare.design_id.is_not(None))) or 0
    links = db.scalar(select(func.count()).select_from(DesignGuestLink).where(DesignGuestLink.owner_id == owner)) or 0
    return int(shared), int(links)


# ---- The module's store ----------------------------------------------------------------------------------------------


def share_mail_of(db: Session, account_id: int) -> bool:
    prefs = db.get(DesignPrefs, account_id)
    return prefs is None or prefs.share_mail is not False


def set_share_mail(db: Session, account_id: int, on: bool) -> bool:
    prefs = db.get(DesignPrefs, account_id)
    if prefs is None:
        prefs = DesignPrefs(account_id=account_id, sort="updated", view="tiles", tool="")
        db.add(prefs)
    prefs.share_mail = bool(on)
    db.commit()
    return prefs.share_mail


def server_zone() -> tzinfo:
    """The server's time zone (``TZ``), else UTC: nexdesign keeps no time zone per account, so the last day of a link
    ends at the server's midnight."""
    name = os.environ.get("TZ", "").strip().lstrip(":")
    if name:
        try:
            return ZoneInfo(name)
        except (ZoneInfoNotFoundError, ValueError, OSError):
            pass
    return UTC


def base_of(request: Request, db: Session) -> str:
    """The public address of the installation, else the one of this request."""
    return settings_service.public_url(db) or str(request.base_url).rstrip("/")


class TeilenStore:
    """``nexteilen.Store`` inside one session."""

    def __init__(self, db: Session, *, base: str = "") -> None:
        self.db = db
        self.base = base
        self._post: Any = None

    # --- Things and shares --------------------------------------------------------------------------------------

    def _item(self, kind: str, thing_id: Any) -> Design | DesignFolder | BrandSet | None:
        if kind not in KINDS or not isinstance(thing_id, str) or len(thing_id) > 32:
            return None
        model = {DESIGN: Design, FOLDER: DesignFolder, BRAND: BrandSet}[kind]
        found = self.db.get(model, thing_id)
        if found is None or found.trashed_at is not None or _owner_gone(self.db, found.owner_id):
            return None
        return found

    def thing(self, kind: str, thing_id: Any) -> nexteilen.Thing | None:
        item = self._item(kind, thing_id)
        if item is None:
            return None
        return nexteilen.Thing(kind=kind, id=item.id, name=item.name, owner=item.owner_id,
                               link=LINKS[kind].format(id=item.id))

    @staticmethod
    def _column(kind: str) -> Any:
        return {DESIGN: DesignShare.design_id, FOLDER: DesignShare.folder_id, BRAND: DesignShare.brand_id}[kind]

    def shares(self, kind: str, thing_id: Any) -> list[nexteilen.Share]:
        if kind not in KINDS:
            return []
        rows = self.db.scalars(select(DesignShare).join(Account, Account.id == DesignShare.account_id)
                               .where(self._column(kind) == thing_id, Account.deleted_at.is_(None))
                               .order_by(DesignShare.created_at, DesignShare.id))
        return [nexteilen.Share(account=row.account_id, level=row.level, since=row.created_at) for row in rows]

    def set_share(self, kind: str, thing_id: Any, account: Any, level: str, change: nexteilen.Change) -> None:
        item = self._item(kind, thing_id)
        if item is None:
            return
        row = self.db.scalar(select(DesignShare).where(DesignShare.account_id == int(account),
                                                       self._column(kind) == item.id))
        if row is None:
            self.db.add(DesignShare(owner_id=item.owner_id, account_id=int(account), level=level,
                                    design_id=item.id if kind == DESIGN else None,
                                    folder_id=item.id if kind == FOLDER else None,
                                    brand_id=item.id if kind == BRAND else None))
        else:
            row.level = level
        logger.info("Shared kind=%s id=%s with=%s level=%s", kind, item.id, account, level)

    def remove_share(self, kind: str, thing_id: Any, account: Any, change: nexteilen.Change) -> None:
        if kind not in KINDS:
            return
        row = self.db.scalar(select(DesignShare).where(DesignShare.account_id == int(account),
                                                       self._column(kind) == thing_id))
        if row is not None:
            self.db.delete(row)
            logger.info("Sharing ended kind=%s id=%s with=%s left=%s", kind, thing_id, account, change.left)

    # --- People -----------------------------------------------------------------------------------------------

    @staticmethod
    def _person(row: Account) -> nexteilen.Person:
        gone = account_out(row)
        picture = ""
        if row.avatar_at is not None and not gone:
            picture = f"/api/avatars/{row.id}?v={int(row.avatar_at.timestamp())}"
        return nexteilen.Person(id=row.id, name=row.display_name or row.name, picture=picture, blocked=gone)

    def people(self) -> list[nexteilen.Person]:
        return [self._person(row) for row in self.db.scalars(select(Account).where(Account.deleted_at.is_(None)))]

    def person(self, account: Any) -> nexteilen.Person | None:
        row = self.db.get(Account, int(account)) if str(account).isdigit() and len(str(account)) <= 18 else None
        return self._person(row) if row is not None and row.deleted_at is None else None

    def person_by_address(self, address: str) -> nexteilen.Person | None:
        rows = self.db.scalars(select(Account).where(func.lower(Account.email) == address.strip().lower(),
                                                     Account.deleted_at.is_(None))).all()
        return self._person(rows[0]) if len(rows) == 1 else None

    # --- The link for guests --------------------------------------------------------------------------------------

    @staticmethod
    def _link(row: DesignGuestLink) -> nexteilen.GuestLink:
        expires = row.expires_at
        if expires is not None and expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        return nexteilen.GuestLink(token_hash=row.token_hash, sealed=row.token_enc or "", since=row.created_at,
                                   expires_at=expires, expires_on=row.expires_on or "", by=row.made_by)

    def guest_link(self, kind: str, thing_id: Any) -> nexteilen.GuestLink | None:
        if kind != DESIGN:
            return None
        row = self.db.get(DesignGuestLink, thing_id) if isinstance(thing_id, str) else None
        return self._link(row) if row is not None else None

    def save_guest_link(self, kind: str, thing_id: Any, link: nexteilen.GuestLink) -> None:
        design = self._item(DESIGN, thing_id) if kind == DESIGN else None
        if design is None:
            return
        row = self.db.get(DesignGuestLink, design.id)
        if row is None:
            row = DesignGuestLink(design_id=design.id, owner_id=design.owner_id)
            if link.since is not None:
                row.created_at = link.since
            self.db.add(row)
        row.token_hash, row.token_enc = link.token_hash, link.sealed
        row.expires_at = link.expires_at
        row.expires_on = link.expires_on if link.expires_at is not None else ""
        row.made_by = link.by if isinstance(link.by, int) else row.made_by
        logger.info("Link for guests kept design=%s until=%s", design.id, row.expires_on or "revoked")

    def remove_guest_link(self, kind: str, thing_id: Any) -> None:
        row = self.db.get(DesignGuestLink, thing_id) if kind == DESIGN and isinstance(thing_id, str) else None
        if row is not None:
            self.db.delete(row)
            logger.info("Link for guests revoked design=%s", row.design_id)

    def guest_link_by_hash(self, token_hash: str) -> tuple[str, Any, nexteilen.GuestLink] | None:
        row = self.db.scalar(select(DesignGuestLink).where(DesignGuestLink.token_hash == token_hash))
        return (DESIGN, row.design_id, self._link(row)) if row is not None else None

    def guest_links_allowed(self) -> bool:
        return bool(settings_service.get(self.db, "guest_links"))

    def seal(self, text: str) -> str:
        return encrypt_secret(text, TOKEN_CONTEXT)

    def unseal(self, sealed: str) -> str:
        try:
            return decrypt_secret(sealed, TOKEN_CONTEXT) if sealed else ""
        except Exception:  # noqa: BLE001 - a token sealed with another key (a backup of another server)
            return ""

    def time_zone(self, account: Any) -> tzinfo:
        return server_zone()

    def base_url(self) -> str:
        return self.base

    # --- Mail ---------------------------------------------------------------------------------------------------

    def share_mail(self, account: Any) -> bool:
        return share_mail_of(self.db, int(account))

    def _post_store(self) -> Any:
        from .post_store import PostStore

        self._post = self._post or PostStore(self.db)
        return self._post

    def notify(self, account: Any) -> Any:
        row = self.db.get(Account, int(account)) if str(account).isdigit() else None
        if account_out(row):
            return None
        return nexpost.app_letters.recipient(self._post_store(), account)

    def send(self, letter: Any) -> None:
        nexpost.outbox.queue(self._post_store(), letter)

    def commit(self) -> None:
        self.db.commit()


def request_store(request: Request) -> Iterator[TeilenStore]:
    """The dependency of the module's routes: a store over a session of its own, with the server's address."""
    from ..db import SessionLocal

    with SessionLocal() as db:
        yield TeilenStore(db, base=base_of(request, db))


def viewer_of(account: Account) -> nexteilen.Viewer:
    return nexteilen.Viewer(id=account.id, operator=account.role == "operator", language=account.language or "")


# ---- Install -----------------------------------------------------------------------------------------------------


def _counter(db: Session, account_id: int) -> Any:
    from .account_cleanup import Counts

    shared, links = counts(db, account_id)
    return Counts(shared=shared, guest_links=links)


_installed = False


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    from . import account_cleanup

    configure()
    account_cleanup.register_counter(_counter)
