"""Thinning the versions reads no document and deletes in short transactions of its own, so saving never waits long
behind it."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import event

from app.db import SessionLocal, engine
from app.models import Account
from app.models_designs import Design, DesignVersion
from app.services import versions


def test_thinning_reads_no_document_and_commits_in_steps(client: TestClient, operator: Account,
                                                         monkeypatch) -> None:
    monkeypatch.setattr(versions, "THIN_BATCH", 2, raising=False)
    now = datetime.now(UTC)
    made = [client.post("/api/designs", json={"name": f"D{n}", "format_key": "flyer-a5"}).json()["id"]
            for n in range(2)]
    with SessionLocal() as db:
        for design in made:
            row = db.get(Design, design)
            for n in range(5):  # five versions older than a year: all go
                db.add(DesignVersion(id=f"{design[:8]}v{n}", design_id=design, document=row.document, preview="",
                                     author_id=row.owner_id, author_name="tester",
                                     created_at=now - timedelta(days=400 + n)))
        db.commit()
    statements: list[str] = []
    commits: list[int] = []

    def seen(_conn, _cursor, statement, *_args) -> None:
        statements.append(statement)

    event.listen(engine, "before_cursor_execute", seen)
    try:
        with SessionLocal() as db:
            event.listen(db, "after_commit", lambda _session: commits.append(1))
            assert versions.thin(db, now) == 10
    finally:
        event.remove(engine, "before_cursor_execute", seen)
    assert not any("design_versions.document" in statement for statement in statements)
    # Two designs, five versions each, two per step: at least six short writes, not one long one.
    assert len(commits) >= 6
    with SessionLocal() as db:
        assert db.query(DesignVersion).count() == 0
