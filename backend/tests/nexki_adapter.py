"""nexki contract tests: nexdesign's adapter (copied once from the module's template, now nexdesign's file).

The contract tests in ``backend/tests/nexki/`` run the module inside nexdesign: its start (the lifespan runs
``ki_store.adopt``), its sessions (``tests/conftest.py`` empties the database before every test), the store over its
settings and tables (``services/ki_store.py``) and the module's routes under ``/api/server/ai`` and ``/api/me/ai``.

There is no older form of the AI settings; nexdesign has button tasks only: ``manual`` is "Umformulieren" in the
side part "Texte mit KI" (``POST /api/designs/{id}/ai/write``) on a design of the account's own.
"""

from __future__ import annotations

import secrets
import sqlite3
from datetime import UTC, datetime
from typing import Any

from ki_contract import StandardAdapter


class Adapter(StandardAdapter):
    package = "app.vendor.nexki"
    server_prefix = "/api/server/ai"
    me_prefix = "/api/me/ai"
    older_forms: tuple[str, ...] = ()
    has_manual = True
    has_automatic = False

    def start(self) -> None:
        from fastapi.testclient import TestClient

        from app.db import SessionLocal
        from app.main import app
        from app.models import MEMBER, OPERATOR
        from tests.conftest import TAB, make_account

        self._accounts = {
            "owner": make_account("owen", MEMBER, password=secrets.token_urlsafe(12)),
            "other": make_account("otto", MEMBER, password=secrets.token_urlsafe(12)),
            "operator": make_account("olli", OPERATOR, password=secrets.token_urlsafe(12)),
        }
        self._clients: dict[str, Any] = {}
        self._sessions: list[Any] = []
        self._designs: dict[str, str] = {}
        # nexdesign's start: ``adopt`` runs in the lifespan.
        self._main = TestClient(app, base_url="http://testserver", headers=TAB)
        self._main.__enter__()
        self._session = SessionLocal

    def start_older(self, form: str, base: str, key: str) -> None:
        raise AssertionError("nexdesign had no AI before: no older form")

    def stop(self) -> None:
        for client in self._clients.values():
            client.close()
        for session in self._sessions:
            session.close()
        self._main.__exit__(None, None, None)

    def client(self, role: str) -> Any:
        from tests.conftest import new_client

        if role not in self._clients:
            self._clients[role] = new_client(None if role == "anonymous" else self._accounts[role])
        return self._clients[role]

    def config(self) -> Any:
        from app.services.ki_store import CONFIG

        return CONFIG

    def store(self) -> Any:
        from app.services.ki_store import KiStore

        session = self._session()
        self._sessions.append(session)
        return KiStore(session)

    def account_id(self, role: str) -> Any:
        return self._accounts[role].id

    def _design(self, role: str) -> str:
        if role not in self._designs:
            made = self.client(role).post("/api/designs", json={"name": "Fest", "format_key": "instagram-post"})
            assert made.status_code == 201, made.text
            self._designs[role] = made.json()["id"]
        return self._designs[role]

    def manual(self, role: str, text: str) -> Any:
        return self.client(role).post(f"/api/designs/{self._design(role)}/ai/write",
                                      json={"task": "rephrase", "text": text})

    def automatic(self, role: str, text: str) -> Any:
        raise AssertionError("nexdesign has no automatic task (has_automatic = False)")

    def _set(self, role: str, **values: Any) -> None:
        from app.db import SessionLocal
        from app.models import Account

        with SessionLocal() as db:
            row = db.get(Account, self.account_id(role))
            assert row is not None
            for name, value in values.items():
                setattr(row, name, value)
            db.commit()

    def take_ai(self, role: str) -> None:
        self._set(role, ai_allowed=False)

    def give_ai(self, role: str) -> None:
        self._set(role, ai_allowed=True)

    def shut_out(self, role: str) -> None:
        self._set(role, blocked_at=datetime.now(UTC))

    def let_in(self, role: str) -> None:
        self._set(role, blocked_at=None)

    def dump(self) -> str:
        from app.config import get_settings

        with sqlite3.connect(get_settings().database_path) as plain:
            return "\n".join(plain.iterdump())


__all__ = ["Adapter"]
