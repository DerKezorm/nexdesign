"""Tables of the shared AI module (``vendor/nexki``): an account's own AI service (the way "Jedes Konto
selbst") and the lines of "Was ging hinaus" (14 days, at most 200 per account). The operator's settings stand in
``settings`` as ``ai_<name>`` (``services/ki_store.py``); "KI erlaubt" is ``accounts.ai_allowed``, "KI für mich" the
account's preference ``ai``. Both tables go with their account."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .models import Base, UtcDateTime, utcnow


class AiOwnAccess(Base):
    """An account's own AI service, used while the operator chose "Jedes Konto selbst"; its key sealed with the
    account's context (``account:<id>:ai``)."""

    __tablename__ = "ai_own_access"

    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), primary_key=True)
    api: Mapped[str] = mapped_column(String(16), default="openai")
    url: Mapped[str] = mapped_column(String(255), default="")
    model: Mapped[str] = mapped_column(String(200), default="")
    key_enc: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow)


class AiEvent(Base):
    """One line of "Was ging hinaus": every task of nexdesign is started by a person, so it is kept word for word
    (``sent``, sealed with the account's context)."""

    __tablename__ = "ai_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    at: Mapped[datetime] = mapped_column(UtcDateTime, default=utcnow, index=True)
    task: Mapped[str] = mapped_column(String(40))
    target: Mapped[str] = mapped_column(String(255), default="")
    model: Mapped[str] = mapped_column(String(200), default="")
    manual: Mapped[bool] = mapped_column(Boolean, default=True)
    chars: Mapped[int] = mapped_column(Integer, default=0)
    outcome: Mapped[str] = mapped_column(String(40), default="")
    sent: Mapped[str] = mapped_column(Text, default="")


__all__ = ["AiEvent", "AiOwnAccess"]
