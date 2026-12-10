""""Belegter Platz je Konto" counts all the room an account takes: images out of "Meine Bilder" or never in it, the
smaller versions of each image, earlier versions of its designs, the templates it offered."""

from __future__ import annotations

import io
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from PIL import Image

from app.db import SessionLocal
from app.models import Account
from app.models_designs import Design, DesignVersion


def _used(client: TestClient, account: Account) -> int:
    return next(entry["storage_used"] for entry in client.get("/api/accounts").json() if entry["id"] == account.id)


def _photo() -> bytes:
    out = io.BytesIO()
    Image.effect_noise((300, 200), 60).convert("RGB").save(out, "JPEG", quality=95)
    return out.getvalue()


def test_all_the_room_an_account_takes_is_counted(client: TestClient, operator: Account) -> None:
    start = _used(client, operator)
    photo = _photo()
    seen = client.post("/api/images", content=photo, headers={"X-File-Name": "a.jpg"}).json()
    after_upload = _used(client, operator)
    # The file and its versions for the workbench and the list.
    assert after_upload - start > len(photo)
    assert client.delete(f"/api/images/{seen['id']}").status_code == 204
    # Out of "Meine Bilder", still kept for the designs that show it.
    assert _used(client, operator) == after_upload
    client.post("/api/images", params={"hidden": "true"}, content=_photo(), headers={"X-File-Name": "b.jpg"})
    after_hidden = _used(client, operator)
    assert after_hidden > after_upload

    made = client.post("/api/designs", json={"name": "Plakat", "format_key": "flyer-a5"}).json()
    after_design = _used(client, operator)
    with SessionLocal() as db:
        row = db.get(Design, made["id"])
        db.add(DesignVersion(id="v-old", design_id=row.id, document=row.document, preview=row.preview,
                             author_id=row.owner_id, author_name="tester",
                             created_at=datetime.now(UTC) - timedelta(days=1)))
        db.commit()
        version = len(row.document) + len(row.preview)
    assert _used(client, operator) - after_design >= version
    after_version = _used(client, operator)
    offered = client.post("/api/templates", json={"design_id": made["id"], "name": "Plakat", "occasion": "club"})
    assert offered.status_code == 201, offered.text
    assert _used(client, operator) > after_version
