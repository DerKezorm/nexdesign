"""neximmich contract tests: nexdesign's adapter (copied once from the module's template, now nexdesign's file).

The contract tests in ``backend/tests/neximmich/`` run the module inside nexdesign: its configuration and store
(``services/immich_store.py``: photos of the kinds an upload may be, the original, with people), its routes under
``/api/immich`` (nexdesign has no app interface under ``/api/app/1`` yet; DESIGNIOS), the right "Immich erlaubt" of
konten, and a design of the role as the place a photo goes into. A photo taken lands in "Meine Bilder"; ``holds`` reads
it back through ``/api/images``. The database is the one of the test session (``tests/conftest.py`` empties it before
every test).
"""

from __future__ import annotations

import itertools
from typing import Any

from immich_contract import StandardAdapter

ROLES = ("operator", "member", "other")
_names = itertools.count()


class Adapter(StandardAdapter):
    package = "app.vendor.neximmich"
    prefix = "/api/immich"
    app_prefix: str | None = None
    hello: str | None = None

    def start(self) -> None:
        from app.db import SessionLocal
        from app.models import MEMBER, OPERATOR, Account
        from app.security import hash_password
        from app.services import images, immich_store

        immich_store.configure()
        self.limit = images.MAX_BYTES
        self.ids: dict[str, int] = {}
        self.clients: list[Any] = []
        run = next(_names)
        with SessionLocal() as db:
            for role in ROLES:
                row = Account(name=f"immich{run}-{role}", display_name=f"{role.capitalize()} {run}",
                              email=f"{role}{run}@example.com", role=OPERATOR if role == "operator" else MEMBER,
                              password_hash=hash_password("correct horse battery"))
                db.add(row)
                db.commit()
                self.ids[role] = row.id

    def stop(self) -> None:
        from app.services import images

        images.MAX_BYTES = self.limit
        for found in self.clients:
            found.close()

    def client(self, role: str) -> Any:
        from fastapi.testclient import TestClient

        from app.main import app
        from tests.conftest import TAB, sign_in

        made = TestClient(app, base_url="https://design.example.com", headers=TAB)
        if role in self.ids:
            from app.db import SessionLocal
            from app.models import Account

            with SessionLocal() as db:
                row = db.get(Account, self.ids[role])
                assert row is not None
                db.expunge(row)
            sign_in(made, row)
        self.clients.append(made)
        return made

    def device(self, role: str) -> Any:
        raise NotImplementedError("nexdesign has no app interface under /api/app/1")

    def set_right(self, role: str, allowed: bool) -> None:
        from app.db import SessionLocal
        from app.services.konten_store import KontenStore
        from app.vendor import nexkonten

        with SessionLocal() as db:
            nexkonten.manage.set_right(KontenStore(db), self.ids[role], "immich", allowed,
                                       actor_id=self.ids["operator"])
            db.commit()

    def set_limit_mb(self, megabytes: int) -> None:
        from app.services import images

        images.MAX_BYTES = megabytes * 1024 * 1024

    def target(self, role: str) -> dict[str, Any]:
        client = self.client(role)
        made = client.post("/api/designs", json={"name": f"Plakat {next(_names)}", "format_key": "instagram-post"})
        assert made.status_code in (200, 201), made.text
        return {"design": made.json()["id"]}

    def holds(self, role: str, target: dict[str, Any], answer: dict[str, Any]) -> bool:
        client = self.client(role)
        listed = client.get("/api/images")
        if listed.status_code != 200 or not any(one["id"] == answer.get("id") for one in listed.json()["items"]):
            return False
        found = client.get(f"/api/images/{answer['id']}/original")
        return found.status_code == 200 and len(found.content) > 0 and answer.get("source") == "immich"

    def kept_name(self, role: str, target: dict[str, Any], answer: dict[str, Any]) -> str | None:
        found = self.client(role).get(f"/api/images/{answer['id']}")
        return found.json()["name"] if found.status_code == 200 else None

    def stored_link(self, role: str) -> str:
        from app.db import SessionLocal
        from app.models_immich import ImmichLink

        with SessionLocal() as db:
            row = db.get(ImmichLink, self.ids[role])
            return row.sealed if row is not None else ""
