"""Comments on a design (Werkzeugleisten): threads with answers, who may write, change, mark as done and delete."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.models import Account
from tests.conftest import make_account, new_client


def _design(client: TestClient) -> str:
    made = client.post("/api/designs", json={"name": "Sommerfest", "format_key": "flyer-a5"})
    assert made.status_code == 201, made.text
    return made.json()["id"]


def _share(client: TestClient, design: str, person: Account, level: str) -> None:
    answer = client.put(f"/api/sharing/design/{design}/people/{person.id}", json={"level": level})
    assert answer.status_code == 200, answer.text


def test_a_comment_on_an_element_gets_answers_and_is_marked_as_done(client: TestClient, operator: Account) -> None:
    design = _design(client)
    made = client.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "element_id": "e1",
                                                                "text": "  Bitte größer  "})
    assert made.status_code == 201, made.text
    [thread] = made.json()["comments"]
    assert thread["text"] == "Bitte größer" and thread["element_id"] == "e1" and thread["mine"] and thread["can_delete"]
    assert thread["author"]["id"] == operator.id and not thread["resolved"]

    # An answer to an answer goes below the first comment, on its page and element.
    first = client.post(f"/api/designs/{design}/comments", json={"parent_id": thread["id"], "text": "Erledigt"})
    answer = first.json()["comments"][0]["answers"][0]
    second = client.post(f"/api/designs/{design}/comments", json={"parent_id": answer["id"], "text": "Danke"})
    [thread] = second.json()["comments"]
    assert [one["text"] for one in thread["answers"]] == ["Erledigt", "Danke"]

    done = client.patch(f"/api/designs/{design}/comments/{thread['id']}", json={"resolved": True})
    assert done.json()["comments"][0]["resolved"]
    # An answer is not a thread of its own.
    refused = client.patch(f"/api/designs/{design}/comments/{answer['id']}", json={"resolved": True})
    assert refused.status_code == 403
    # Somebody answers: open again.
    client.post(f"/api/designs/{design}/comments", json={"parent_id": thread["id"], "text": "Doch noch etwas"})
    assert not client.get(f"/api/designs/{design}/comments").json()["comments"][0]["resolved"]

    # Deleting the first comment takes the answers along.
    gone = client.delete(f"/api/designs/{design}/comments/{thread['id']}")
    assert gone.status_code == 200 and gone.json()["comments"] == []


def test_texts_are_checked(client: TestClient, operator: Account) -> None:
    design = _design(client)
    empty = client.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "   "})
    assert empty.status_code == 400 and empty.json()["detail"]["code"] == "comment_empty"
    long = client.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "x" * 2001})
    assert long.status_code == 400 and long.json()["detail"]["code"] == "comment_too_long"
    nowhere = client.post(f"/api/designs/{design}/comments", json={"text": "Hallo"})
    assert nowhere.status_code == 400 and nowhere.json()["detail"]["code"] == "comment_without_page"


def test_who_may_do_what(client: TestClient, operator: Account) -> None:
    anna = make_account("anna")
    bert = make_account("bert")
    design = _design(client)
    own = client.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "Vom Besitzer"}).json()
    own_id = own["comments"][0]["id"]

    # Not shared: the design is not there, and so are its comments.
    with new_client(anna) as other:
        assert other.get(f"/api/designs/{design}/comments").status_code == 404
        assert other.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "x"}).status_code == 404

    # "read" comments, answers and marks as done, but changes and deletes only its own.
    _share(client, design, anna, "read")
    with new_client(anna) as other:
        listed = other.get(f"/api/designs/{design}/comments").json()["comments"]
        assert listed[0]["mine"] is False and listed[0]["can_delete"] is False
        made = other.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "Von Anna"})
        assert made.status_code == 201
        anna_id = made.json()["comments"][1]["id"]
        assert other.patch(f"/api/designs/{design}/comments/{own_id}", json={"text": "Fremd"}).status_code == 403
        assert other.delete(f"/api/designs/{design}/comments/{own_id}").status_code == 403
        assert other.patch(f"/api/designs/{design}/comments/{own_id}", json={"resolved": True}).status_code == 200
        changed = other.patch(f"/api/designs/{design}/comments/{anna_id}", json={"text": "Von Anna, neu"})
        assert changed.json()["comments"][1]["edited"] is True

    # "manage" deletes any comment.
    _share(client, design, bert, "manage")
    with new_client(bert) as other:
        assert other.delete(f"/api/designs/{design}/comments/{anna_id}").status_code == 200

    # The owner too, and a comment of another design is not found here.
    second = _design(client)
    assert client.delete(f"/api/designs/{second}/comments/{own_id}").status_code == 404
    assert client.delete(f"/api/designs/{design}/comments/{own_id}").status_code == 200


def test_comments_go_with_their_design(client: TestClient, operator: Account) -> None:
    design = _design(client)
    client.post(f"/api/designs/{design}/comments", json={"page_id": "p1", "text": "Hallo"})
    assert client.post(f"/api/designs/{design}/trash").status_code in (200, 204)
    gone = client.delete(f"/api/trash/design/{design}")
    assert gone.status_code in (200, 204), gone.text
    from app.db import SessionLocal
    from app.models_comments import DesignComment

    with SessionLocal() as db:
        assert db.query(DesignComment).count() == 0
