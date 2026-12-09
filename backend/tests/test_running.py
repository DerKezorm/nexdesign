"""Installation and running: what the frame has to keep.

What a backup holds, no text of a design in the log, the data folder nearly full or full, a wrong environment variable,
a data folder nexdesign cannot write to, the server's clock far off, the room each account takes, whether the server
reaches the internet. The sentence of the card "Sicherung" itself is the interface's (``frontend/src/pages/settings/running.test.tsx``).
"""

from __future__ import annotations

import ast
import logging
import os
import sqlite3
import time
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import config
from app.models import Account
from app.routers import health
from app.services import backup_hooks, backups, storage

from .test_log_secrets import APP, LOG_METHODS, is_log_call

GIB = 1024**3


# --- What a backup holds ----------------------------------------------------------------------------------------------


def test_a_backup_holds_the_accounts_and_settings_and_leaves_out_what_the_steps_take(
        client: TestClient, operator: Account) -> None:
    """The backup is the database through SQLite's backup API, thinned by the ``KEEP_OUT`` steps the features add (the
    fonts nothing uses); here a step of the test takes a table of its own, the accounts stay."""
    with sqlite3.connect(config.get_settings().database_path) as connection:
        connection.execute("CREATE TABLE IF NOT EXISTS test_fonts (id INTEGER PRIMARY KEY, used INTEGER)")
        connection.execute("DELETE FROM test_fonts")
        connection.executemany("INSERT INTO test_fonts (used) VALUES (?)", [(1,), (0,), (0,)])

    @backup_hooks.keep_out
    def unused(copy: sqlite3.Connection) -> None:
        copy.execute("DELETE FROM test_fonts WHERE used = 0")

    try:
        made = backups.create(kind=backups.MANUAL)
    finally:
        backup_hooks.KEEP_OUT.remove(unused)
        with sqlite3.connect(config.get_settings().database_path) as connection:
            connection.execute("DROP TABLE test_fonts")
    with zipfile.ZipFile(backups.folder() / made.name) as archive:
        assert set(archive.namelist()) >= {backup_hooks.MANIFEST, backup_hooks.DATABASE_ENTRY}
        copy = Path(config.get_settings().data_dir) / "ac2-copy.db"
        copy.write_bytes(archive.read(backup_hooks.DATABASE_ENTRY))
    try:
        with sqlite3.connect(copy) as connection:
            assert connection.execute("SELECT count(*) FROM test_fonts").fetchone()[0] == 1
            assert connection.execute("SELECT name FROM accounts").fetchall() == [("tester",)]
    finally:
        copy.unlink()


# --- No text of a design in the log -----------------------------------------------------------------------------------

#: Names that carry what a design says: never a value in a log call (counts and ids are fine).
CONTENT_WORDS = {"title", "titles", "text", "texts", "body", "summary", "teaser", "headline", "content", "caption",
                 "query", "prompt", "answer"}
FACT_SUFFIXES = {"id", "ids", "count", "len", "size", "length", "kind", "chars"}


def _names_content(identifier: str) -> bool:
    parts = identifier.lower().split("_")
    return parts[-1] not in FACT_SUFFIXES and any(part in CONTENT_WORDS for part in parts)


def _content_in(node: ast.Call) -> list[str]:
    found: list[str] = []
    arguments = list(node.args)[1:] + [keyword.value for keyword in node.keywords]
    for argument in arguments:
        if isinstance(argument, ast.Constant):
            continue
        source = ast.unparse(argument)
        if source.startswith("len("):
            continue
        found += [name for name in ast.unparse(argument).replace(".", " ").split() if _names_content(name.strip("(),"))]
    if node.args and isinstance(node.args[0], ast.JoinedStr):
        for part in node.args[0].values:
            if isinstance(part, ast.FormattedValue):
                found += [name for name in ast.unparse(part.value).replace(".", " ").split() if _names_content(name)]
    return found


def test_no_log_call_carries_the_text_of_a_design() -> None:
    """Who saved what and when goes into the log, never what a design says. The module's
    blacking out covers secrets; this scan the words of the designs."""
    offenders: list[str] = []
    calls = 0
    for path in sorted(APP.rglob("*.py")):
        if "vendor" in path.parts:
            continue
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call) and is_log_call(node):
                calls += 1
                bad = _content_in(node)
                if bad:
                    offenders.append(f"{path.relative_to(APP)}:{node.lineno} {sorted(set(bad))}")
    assert calls > 15, "the scan looked in the wrong place"
    assert offenders == []


def test_the_scan_finds_a_design_title() -> None:
    caught = ast.parse('logger.info("Saved %s", design.title)').body[0].value  # type: ignore[attr-defined]
    fine = ast.parse('logger.info("Saved design=%s count=%s", design.id, page_count)').body[0].value  # type: ignore[attr-defined]
    assert isinstance(caught, ast.Call) and _content_in(caught) == ["title"]
    assert isinstance(fine, ast.Call) and _content_in(fine) == []
    assert "info" in LOG_METHODS


# --- The data folder nearly full or full ------------------------------------------------------------------------------


def _free(monkeypatch: pytest.MonkeyPatch, free: int) -> None:
    monkeypatch.setattr(storage, "usage", lambda path: storage.Usage(total=100 * GIB, used=100 * GIB - free, free=free))


def test_the_band_comes_below_one_gigabyte_not_at_it(client: TestClient, operator: Account,
                                                               monkeypatch: pytest.MonkeyPatch) -> None:
    _free(monkeypatch, GIB)
    at = client.get("/api/server/space").json()
    assert at == {"free": GIB, "nearly_full": False, "full": False, "nearly_full_below": GIB}
    _free(monkeypatch, GIB - 1)
    assert client.get("/api/server/space").json()["nearly_full"] is True


def test_the_room_left_is_for_the_operator_only(client: TestClient, operator: Account) -> None:
    from .conftest import make_account, new_client

    with new_client(make_account("mika")) as member:
        assert member.get("/api/server/space").status_code == 403
    with TestClient(client.app, base_url="http://testserver") as nobody:
        assert nobody.get("/api/server/space").status_code == 401


def test_a_full_folder_takes_nothing_and_says_so_once(monkeypatch: pytest.MonkeyPatch,
                                                                  caplog: pytest.LogCaptureFixture) -> None:
    folder = config.get_settings().data_dir
    _free(monkeypatch, 200 * 1024**2)
    assert storage.FULL_BYTES == 200 * 1024**2, "full means under 200 MB"
    assert storage.may_write(folder) is True
    _free(monkeypatch, storage.FULL_BYTES - 1)
    caplog.set_level(logging.WARNING, logger="nexdesign.storage")
    assert storage.may_write(folder) is False
    assert storage.may_write(folder) is False
    lines = [record for record in caplog.records if "is full" in record.getMessage()]
    assert len(lines) == 1, "once an hour at most"
    assert "saves and takes in nothing" in lines[0].getMessage()


# --- A wrong environment variable -------------------------------------------------------------------------------------


@pytest.mark.parametrize(("variable", "value"), [("NEXDESIGN_SESSION_DAYS", "many"), ("NEXDESIGN_COOKIE_SECURE", "maybe"),
                                                 ("NEXDESIGN_PUBLIC_URL", "design.example.com")])
def test_a_wrong_variable_stops_the_start_and_names_value_and_what_is_allowed(
        variable: str, value: str, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    monkeypatch.setenv(variable, value)
    config.get_settings.cache_clear()
    caplog.set_level(logging.CRITICAL, logger="nexdesign")
    try:
        with pytest.raises(config.StartupError) as stopped:
            config.get_settings()
    finally:
        monkeypatch.delenv(variable)
        config.get_settings.cache_clear()
    assert stopped.value.code == 2
    said = " ".join(record.getMessage() for record in caplog.records)
    assert f"{variable} has the value {value!r}, which is not valid. Allowed:" in said


# --- A data folder nexdesign cannot write to --------------------------------------------------------------------------


def test_a_named_data_folder_that_is_missing_stops_the_start(tmp_path: Path,
                                                                       caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.CRITICAL, logger="nexdesign.storage")
    with pytest.raises(config.StartupError) as stopped:
        storage.check_data_dir(tmp_path / "not-mounted", named=True)
    assert stopped.value.code == 3
    assert str(tmp_path / "not-mounted") in caplog.text


def test_a_data_folder_nexdesign_cannot_write_to_stops_the_start(tmp_path: Path,
                                                                         caplog: pytest.LogCaptureFixture) -> None:
    closed = tmp_path / "closed"
    closed.mkdir()
    closed.chmod(0o500)
    try:
        if os.access(closed, os.W_OK):
            pytest.skip("this user writes everywhere (root)")
        caplog.set_level(logging.CRITICAL, logger="nexdesign.storage")
        with pytest.raises(config.StartupError) as stopped:
            storage.check_data_dir(closed, named=True)
        assert stopped.value.code == 3
        assert str(closed) in caplog.text
    finally:
        closed.chmod(0o700)


# --- The server's clock far off ---------------------------------------------------------------------------------------


def test_a_clock_far_off_warns_in_the_log_once_an_hour(client: TestClient,
                                                                 caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.WARNING, logger="nexdesign.clock")
    now = int(time.time() * 1000)
    near = client.post("/api/health/clock", json={"now": now - (health.DRIFT_WARN_SECONDS - 10) * 1000})
    assert near.status_code == 200 and not caplog.records
    far = client.post("/api/health/clock", json={"now": now - 3600 * 1000})
    assert far.status_code == 200 and abs(far.json()["drift"]) >= 3599
    client.post("/api/health/clock", json={"now": now + 3600 * 1000})
    warnings = [record for record in caplog.records if "clock" in record.getMessage()]
    assert len(warnings) == 1 and "Check the time of the server" in warnings[0].getMessage()


# --- The room each account takes --------------------------------------------------------------------------------------


def test_the_list_of_accounts_names_the_room_each_takes(client: TestClient, operator: Account) -> None:
    """The card "Belegter Platz je Konto" reads ``storage_used`` from the list of accounts: what the features count
    for an account (a shared design with its owner)."""
    from app.services import account_cleanup

    from .conftest import make_account

    kim = make_account("kim")

    def counter(db: object, account_id: int) -> account_cleanup.Counts:
        return account_cleanup.Counts(bytes=3_000_000 if account_id == kim.id else 220)

    account_cleanup.register_counter(counter)
    try:
        listed = {row["id"]: row["storage_used"] for row in client.get("/api/accounts").json()}
    finally:
        account_cleanup._counters.remove(counter)
    assert listed == {operator.id: 220, kim.id: 3_000_000}


# --- Whether the server reaches the internet --------------------------------------------------------------------------


def test_the_operator_hears_whether_the_server_reaches_the_internet(
        client: TestClient, operator: Account, monkeypatch: pytest.MonkeyPatch) -> None:
    from app.services import outside

    asked: list[int] = []

    def answer(online: bool):
        def ask() -> bool:
            asked.append(1)
            return online
        return ask

    outside.forget()
    monkeypatch.setattr(outside, "_ask", answer(False))
    assert client.get("/api/server/space/outside").json() == {"online": False}
    monkeypatch.setattr(outside, "_ask", answer(True))
    assert client.get("/api/server/space/outside").json() == {"online": False}, "kept for a few minutes"
    assert len(asked) == 1
    outside.forget()
    assert client.get("/api/server/space/outside").json() == {"online": True}
    outside.forget()


def test_only_the_operator_asks_for_the_way_out(client: TestClient, operator: Account) -> None:
    from .conftest import make_account, new_client

    with new_client(make_account("mika")) as member:
        assert member.get("/api/server/space/outside").status_code == 403
