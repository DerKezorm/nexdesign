"""nexmcp contract tests: nexdesign's adapter (copied once from the module's template, now nexdesign's file).

The contract tests in ``backend/tests/nexmcp/`` run the module inside nexdesign: its store over ``api_tokens`` and the
tables of ``models_mcp.py`` (``services/mcp.py``), the routes of ``routers/mcp.py`` and the key module's routes under
``/api/connections``. The database is the one of the test session (``tests/conftest.py`` empties it before every
test). ``owner`` and ``other`` are members; ``operator`` switches.

nexdesign's own tools are tested in ``tests/test_mcp.py``; the contract tests that call a tool are skipped here
(``read_call``, ``change_call``, ``foreign_call``). There is no older form of MCP to show; MCP starts off.
"""

from __future__ import annotations

from typing import Any

import pytest
from mcp_contract import LegacyKey, LegacyProgram, StandardAdapter

NO_TOOLS = "nexdesign's own tools are tested in tests/test_mcp.py"
NAMES = {"owner": "owner", "other": "other", "operator": "keeper"}


class Adapter(StandardAdapter):
    package = "app.vendor.nexmcp"
    keys_prefix = "/api/connections"
    prefix = "/api/connections/mcp"
    has_ai = False
    older_had_mcp_on = False

    def start(self) -> None:
        from fastapi.testclient import TestClient

        from app.main import app
        from app.models import MEMBER, OPERATOR
        from tests.conftest import TAB, make_account

        self._accounts = {
            role: make_account(name, OPERATOR if role == "operator" else MEMBER) for role, name in NAMES.items()
        }
        self._clients: dict[str, Any] = {}
        self._main = TestClient(app, base_url="http://testserver", headers=TAB)
        self._main.__enter__()
        # Every call of nexdesign's notify (MCP 14: a mail where a request waits), as the contract reads it.
        from app.services import mcp as service

        self._heard: list[tuple[str, Any]] = []
        self._notify = service.notify

        def heard(event: str, request: Any) -> None:
            self._heard.append((event, request.id))
            self._notify(event, request)

        service.notify = heard

    def start_older(self) -> None:
        """nexdesign before the module had no MCP at all: its database differs in nothing the tests read."""
        self.start()

    def stop(self) -> None:
        from app.services import mcp as service

        service.notify = self._notify
        for client in self._clients.values():
            client.close()
        self._main.__exit__(None, None, None)

    def client(self, role: str) -> Any:
        from tests.conftest import new_client

        if role not in self._clients:
            self._clients[role] = new_client(None if role == "anonymous" else self._accounts[role])
        return self._clients[role]

    def config(self) -> Any:
        from app.services.mcp import CONFIG

        return CONFIG

    def keys_config(self) -> Any:
        from app.services.schluessel_store import CONFIG

        return CONFIG

    def read_call(self) -> tuple[str, dict[str, Any]]:
        pytest.skip(NO_TOOLS)

    def change_call(self) -> tuple[str, dict[str, Any]]:
        pytest.skip(NO_TOOLS)

    def foreign_call(self) -> tuple[str, dict[str, Any]]:
        pytest.skip(NO_TOOLS)

    def notified(self) -> list[tuple[str, Any]]:
        return list(self._heard)

    def change_arguments(self, request_id: Any, arguments: str) -> None:
        from app.db import SessionLocal
        from app.models_mcp import McpRequest

        with SessionLocal() as db:
            row = db.get(McpRequest, int(request_id))
            assert row is not None
            row.arguments = arguments
            db.commit()

    def legacy_keys(self) -> list[LegacyKey]:
        return []

    def legacy_program(self) -> LegacyProgram | None:
        return None
