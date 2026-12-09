"""nexdesign's AI tools (MCP, ``services/mcp.py``): the cases the module's contract tests leave to the app.

A blocked account's connected programs end and its keys rest. MCP is off on a new installation.
"""

from __future__ import annotations

import base64
import hashlib
import secrets
from typing import Any
from urllib.parse import parse_qs, urlsplit

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models import Account, ApiToken
from app.services import accounts, settings_service

from .conftest import make_account, new_client

REDIRECT = "http://127.0.0.1:33418/callback"


def _switch_on() -> None:
    with SessionLocal() as db:
        settings_service.save(db, {"mcp_enabled": True})


def _key(browser: TestClient, *, right: str = "write") -> str:
    made = browser.post("/api/connections/keys", json={"kind": "mcp", "name": "Probe", "right": right})
    assert made.status_code == 201, made.text
    return str(made.json()["secret"])


def _rpc(client: TestClient, secret: str, method: str, params: dict[str, Any] | None = None) -> Any:
    return client.post("/api/mcp", json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}},
                       headers={"Authorization": f"Bearer {secret}"})


def _names(client: TestClient, secret: str) -> set[str]:
    return {tool["name"] for tool in _rpc(client, secret, "tools/list").json()["result"]["tools"]}


def test_the_tools_are_exactly_these(client: TestClient, operator: Account) -> None:
    """Four that read, one that makes a design from a template; none deletes, shares or changes."""
    _switch_on()
    kim = make_account("kim")
    with new_client(kim) as browser:
        secret = _key(browser)
    assert _names(client, secret) - {"request_status"} == {
        "search_designs", "search_templates", "read_design", "export_design", "create_from_template"}


def _pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(48)
    digest = hashlib.sha256(verifier.encode("ascii")).digest()
    return verifier, base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


def _connect(client: TestClient, browser: TestClient) -> str:
    """A program registers, the account agrees, the code is traded: the program's access token."""
    client_id = client.post("/api/oauth/register",
                            json={"client_name": "Probe", "redirect_uris": [REDIRECT]}).json()["client_id"]
    verifier, challenge = _pkce()
    params = {"client_id": client_id, "redirect_uri": REDIRECT, "response_type": "code", "code_challenge": challenge,
              "code_challenge_method": "S256", "state": "s"}
    assert browser.get("/api/oauth/authorize", params=params).status_code == 200
    redirect = browser.post("/api/oauth/authorize", json={**params, "allow": True}).json()["redirect"]
    code = parse_qs(urlsplit(redirect).query)["code"][0]
    traded = client.post("/api/oauth/token", data={"grant_type": "authorization_code", "code": code,
                                                    "redirect_uri": REDIRECT, "client_id": client_id,
                                                    "code_verifier": verifier})
    assert traded.status_code == 200, traded.text
    return str(traded.json()["access_token"])


def test_blocking_ends_the_programs_and_lets_the_keys_rest(client: TestClient, operator: Account) -> None:
    """The MCP key made by hand rests while the account is blocked and works again after; the program that
    connected by OAuth ends with the sessions and devices and has to connect anew."""
    _switch_on()
    kim = make_account("kim")
    with new_client(kim) as browser:
        secret = _key(browser)
        program = _connect(client, browser)
    assert _rpc(client, secret, "ping").status_code == 200 and _rpc(client, program, "ping").status_code == 200
    with SessionLocal() as db:
        accounts.block(db, db.get(Account, kim.id))
    assert _rpc(client, secret, "ping").status_code == 401 and _rpc(client, program, "ping").status_code == 401
    with SessionLocal() as db:
        accounts.unblock(db, db.get(Account, kim.id))
        programs = db.query(ApiToken).filter(ApiToken.account_id == kim.id, ApiToken.client_id.is_not(None)).count()
    assert _rpc(client, secret, "ping").status_code == 200
    assert _rpc(client, program, "ping").status_code == 401 and programs == 0


def test_mcp_is_off_until_the_operator_switches_it_on(client: TestClient, operator: Account) -> None:
    """Off on a new installation, and then the endpoint is not there (404) and no MCP key is made."""
    with SessionLocal() as db:
        assert settings_service.get(db, "mcp_enabled") is False
    answer = client.post("/api/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "ping"},
                         headers={"Authorization": "Bearer ds_mcp_x"})
    assert answer.status_code == 404
    refused = client.post("/api/connections/keys", json={"kind": "mcp", "name": "Probe"})
    assert refused.status_code == 403 and refused.json()["detail"]["code"] == "mcp_off"
    assert client.put("/api/connections/interfaces", json={"mcp": True}).json()["mcp"] is True
    assert client.post("/api/connections/keys", json={"kind": "mcp", "name": "Probe"}).status_code == 201
