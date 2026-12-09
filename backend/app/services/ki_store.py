"""The shared AI module (``vendor/nexki``) over nexdesign's tables: its ``AppConfig`` and its ``Store``.

- **The operator's settings** stand in ``settings`` as ``ai_<name>`` (``enabled``, ``mode``, ``api``, ``url``,
  ``model``, ``key`` sealed in ``operator:ai-key``, ``hosts``, the brakes and the day's count). ``None`` means never
  stored: ``adopt`` at the start then sets the module's defaults (the main switch off, the way "Einer für alle").
- **"KI erlaubt"** of an account is ``accounts.ai_allowed`` (konten 1.4.1), **"KI für mich"** the account's preference
  ``ai`` (on until the person switches it off).
- **An own service** lies in ``ai_own_access``, **"Was ging hinaus"** in ``ai_events`` (``models_ki.py``).
- **The tasks** are the buttons of the side part "Texte mit KI": rephrase, shorten, lengthen, translate and fill
  (``services/ai_texts.py``); all started by a person, so all kept word for word.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..models import Account, Setting
from ..models_ki import AiEvent, AiOwnAccess
from ..security import decrypt_secret, encrypt_secret
from ..vendor import nexki
from ..vendor.nexki import Event, OwnAccess

#: The brakes: one request at a time and 20 a minute per person (the module's defaults).
CONFIG = nexki.AppConfig(
    app_name="nexdesign",
    tasks=(
        nexki.Task("rephrase", temperature=0.7, max_out=1_200, seconds=90.0),
        nexki.Task("shorten", temperature=0.4, max_out=1_200, seconds=90.0),
        nexki.Task("lengthen", temperature=0.7, max_out=2_400, seconds=90.0),
        nexki.Task("translate", temperature=0.2, max_out=2_400, seconds=90.0),
        nexki.Task("fill", temperature=0.7, max_out=4_000, seconds=120.0),
    ),
    modes=("shared", "own"),
    operator_key_context="operator:ai-key",
    account_key_context=lambda account_id: f"account:{account_id}:ai",
    per_minute=20,
)

PREFIX = "ai_"


class KiStore:
    """``nexki.Store`` inside one session."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # --- the operator's settings ----------------------------------------------------------------------------------

    def setting(self, name: str) -> Any:
        row = self.db.get(Setting, PREFIX + name)
        return None if row is None else row.value

    def set_setting(self, name: str, value: Any) -> None:
        row = self.db.get(Setting, PREFIX + name)
        if row is None:
            self.db.add(Setting(key=PREFIX + name, value=value))
        else:
            row.value = value
        self.db.flush()

    # --- the account and the person -------------------------------------------------------------------------------

    def _account(self, account_id: Any) -> Account | None:
        try:
            return self.db.get(Account, int(account_id))
        except (TypeError, ValueError):
            return None

    def account_allowed(self, account_id: Any) -> bool:
        row = self._account(account_id)
        return row is not None and bool(row.ai_allowed)

    def account_out(self, account_id: Any) -> bool:
        row = self._account(account_id)
        return row is None or row.blocked_at is not None or row.deleted_at is not None

    def person_on(self, account_id: Any) -> bool:
        row = self._account(account_id)
        if row is None:
            return False
        chosen = row.preferences if isinstance(row.preferences, dict) else {}
        return bool(chosen.get("ai", True))

    def set_person_on(self, account_id: Any, on: bool) -> None:
        row = self._account(account_id)
        if row is None:
            raise LookupError(account_id)
        chosen = dict(row.preferences) if isinstance(row.preferences, dict) else {}
        chosen["ai"] = bool(on)
        row.preferences = chosen
        self.db.flush()

    def own_access(self, account_id: Any) -> OwnAccess | None:
        row = self.db.get(AiOwnAccess, int(account_id))
        if row is None or not (row.url or row.model):
            return None
        return OwnAccess(api=row.api or "openai", url=row.url, model=row.model, key=row.key_enc or "")

    def set_own_access(self, account_id: Any, access: OwnAccess | None) -> None:
        row = self.db.get(AiOwnAccess, int(account_id))
        if access is None:
            if row is not None:
                self.db.delete(row)
                self.db.flush()
            return
        if row is None:
            row = AiOwnAccess(account_id=int(account_id))
            self.db.add(row)
        row.api, row.url, row.model, row.key_enc = access.api, access.url, access.model, access.key
        row.updated_at = nexki.client._now()
        self.db.flush()

    def own_access_urls(self) -> list[str]:
        return [url for url in self.db.scalars(select(AiOwnAccess.url).where(AiOwnAccess.url != "")) if url]

    # --- sealing --------------------------------------------------------------------------------------------------

    def seal(self, text: str, context: str) -> str:
        return encrypt_secret(text, context)

    def unseal(self, sealed: str, context: str) -> str:
        if not sealed:
            return ""
        try:
            return decrypt_secret(sealed, context)
        except Exception:  # noqa: BLE001 - another server's secret or another context: nothing to read
            return ""

    # --- "Was ging hinaus" ----------------------------------------------------------------------------------------

    def add_event(self, event: Event) -> None:
        self.db.add(AiEvent(account_id=int(event.account_id), at=event.at, task=event.task[:40],
                            target=event.to[:255], model=event.model[:200], manual=event.manual, chars=event.chars,
                            outcome=event.outcome[:40], sent=event.sent or ""))
        self.db.flush()

    def events(self, account_id: Any) -> list[Event]:
        rows = self.db.scalars(select(AiEvent).where(AiEvent.account_id == int(account_id))
                               .order_by(AiEvent.at.desc(), AiEvent.id.desc()))
        return [Event(account_id=row.account_id, at=row.at, task=row.task, to=row.target, model=row.model,
                      manual=bool(row.manual), chars=row.chars, outcome=row.outcome, sent=row.sent or "", id=row.id)
                for row in rows]

    def clear_events(self, account_id: Any) -> int:
        gone = self.db.execute(delete(AiEvent).where(AiEvent.account_id == int(account_id))).rowcount
        self.db.flush()
        return int(gone or 0)

    def drop_events(self, before: datetime, *, keep: int) -> int:
        gone = int(self.db.execute(delete(AiEvent).where(AiEvent.at < before)).rowcount or 0)
        ranked = select(AiEvent.id, func.row_number().over(
            partition_by=AiEvent.account_id, order_by=(AiEvent.at.desc(), AiEvent.id.desc())).label("n")).subquery()
        surplus = select(ranked.c.id).where(ranked.c.n > keep)
        gone += int(self.db.execute(delete(AiEvent).where(AiEvent.id.in_(surplus))).rowcount or 0)
        self.db.flush()
        return gone

    def commit(self) -> None:
        self.db.commit()

    # --- for the modules schluessel and mcp ------------------------------------------------------------------------

    def ai_allowed(self, account_id: Any) -> bool:
        return nexki.chain.for_programs(self, account_id)


def store_of(db: Session) -> KiStore:
    return KiStore(db)


def request_store(db: Session) -> KiStore:
    """The store of one request, for the module's routes (wrapped as a dependency in ``routers/ai.py``)."""
    return KiStore(db)


def adopt(db: Session) -> None:
    """At every start: the module's defaults where nothing was ever stored."""
    nexki.settings.adopt(KiStore(db), CONFIG, resolver=nexki.client.resolver)
    db.commit()


__all__ = ["CONFIG", "KiStore", "adopt", "request_store", "store_of"]
