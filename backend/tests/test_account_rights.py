"""Accounts and signing in, the server's half.

The right "KI erlaubt" (konten 1.4.1), on from the start; "Was du siehst" is a sentence of the interface
(``frontend/src/pages/settings/accounts.test.tsx``); here the server's half of it: the question before deleting an
account names numbers, never content.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.db import SessionLocal
from app.models import Account
from app.services import account_cleanup
from app.services.konten_store import KontenStore
from app.vendor.nexkonten import config as konten_config
from app.vendor.nexkonten import manage

from .conftest import make_account


def test_the_operator_finds_ki_erlaubt_in_manage_on_from_the_start(operator: Account) -> None:
    """"KI erlaubt" and "Immich erlaubt" in Verwalten (konten 1.4.1), no storage limit."""
    assert set(konten_config.features_of("nexdesign")) == {konten_config.FEATURE_AI, konten_config.FEATURE_IMMICH}
    kim = make_account("kim")
    with SessionLocal() as db:
        store = KontenStore(db)
        assert "ai" in store.get_account(kim.id).rights
        manage.set_right(store, kim.id, "ai", False, actor_id=operator.id)
        db.commit()
    with SessionLocal() as db:
        store = KontenStore(db)
        assert "ai" not in store.get_account(kim.id).rights
        assert db.get(Account, kim.id).ai_allowed is False
        manage.set_right(store, kim.id, "ai", True, actor_id=operator.id)
        db.commit()
    with SessionLocal() as db:
        assert db.get(Account, kim.id).ai_allowed is True


def test_the_operator_sees_numbers_before_deleting_never_content(client: TestClient,
                                                                            operator: Account) -> None:
    kim = make_account("kim")
    seen: list[int] = []

    def counter(db: object, account_id: int) -> account_cleanup.Counts:
        seen.append(account_id)
        return account_cleanup.Counts(designs=12, folders=3, images=40, brand_sets=2, shared=4, guest_links=1, bytes=9)

    account_cleanup.register_counter(counter)
    try:
        impact = client.get(f"/api/accounts/{kim.id}/impact")
    finally:
        account_cleanup._counters.remove(counter)
    assert impact.status_code == 200, impact.text
    found = impact.json()
    assert found == {"designs": 12, "folders": 3, "images": 40, "brand_sets": 2, "shared": 4, "guest_links": 1,
                     "days": 30}
    assert seen == [kim.id]
    assert all(isinstance(value, int) for value in found.values())
