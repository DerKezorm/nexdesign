"""The lists of designs (own, trash, shared, a shared folder, the API's search) read no document: a tile shows the
preview, and a hundred documents of up to 8 MB each would be read for nothing."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from fastapi.testclient import TestClient
from sqlalchemy import event

from app.db import engine
from app.models import Account
from tests.conftest import make_account, new_client
from tests.test_programs import _key


@contextmanager
def _statements() -> Iterator[list[str]]:
    seen: list[str] = []

    def record(_conn, _cursor, statement, *_args) -> None:
        seen.append(statement)

    event.listen(engine, "before_cursor_execute", record)
    try:
        yield seen
    finally:
        event.remove(engine, "before_cursor_execute", record)


def _reads_a_document(statements: list[str]) -> bool:
    return any("designs.document" in statement or "designs.search_text" in statement for statement in statements)


def test_no_list_reads_a_document(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    folder = client.post("/api/folders", json={"name": "Verein"}).json()["id"]
    made = [client.post("/api/designs", json={"name": f"Plakat {n}", "format_key": "flyer-a5",
                                              "folder_id": folder if n else None}).json()["id"] for n in range(3)]
    client.post(f"/api/designs/{made[0]}/trash")
    assert client.put(f"/api/sharing/design/{made[1]}/people/{anna.id}", json={"level": "read"}).status_code == 200
    assert client.put(f"/api/sharing/folder/{folder}/people/{anna.id}", json={"level": "read"}).status_code == 200
    key = _key(client)
    with _statements() as seen:
        listed = client.get("/api/designs").json()
    assert listed["total"] == 2 and listed["items"][0]["preview"] and not _reads_a_document(seen)
    with _statements() as seen:
        assert client.get("/api/trash").status_code == 200
    assert not _reads_a_document(seen)
    with _statements() as seen:
        assert client.get("/api/v1/designs", headers={"Authorization": f"Bearer {key}"}).json()["total"] == 2
    assert not _reads_a_document(seen)
    with new_client(anna) as other:
        with _statements() as seen:
            assert other.get("/api/shared").status_code == 200
            assert len(other.get(f"/api/shared/folders/{folder}").json()["designs"]) == 2
        assert not _reads_a_document(seen)

