import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest

from app.routers import shares as shares_router

ROLES = ["owner", "editor", "viewer", "stranger"]
ACTIONS = {
    "read": ("GET", "", None),
    "edit": ("PATCH", "", {"base_version": 1, "title": "Changed"}),
    "list shares": ("GET", "/shares", None),
    "share": ("POST", "/shares", {"email": "carol@demo.com", "role": "viewer"}),
    "change role": ("PATCH", "/shares/{bob}", {"role": "viewer"}),
    "revoke": ("DELETE", "/shares/{bob}", None),
    "delete": ("DELETE", "", None),
}
# Expected status for owner, editor, viewer, stranger.
MATRIX = {
    "read": (200, 200, 200, 404),
    "edit": (200, 200, 403, 404),
    "list shares": (200, 403, 403, 404),
    "share": (200, 403, 403, 404),
    "change role": (200, 403, 403, 404),
    "revoke": (204, 403, 403, 404),
    "delete": (204, 403, 403, 404),
}
CASES = [
    (action, role, status)
    for action, statuses in MATRIX.items()
    for role, status in zip(ROLES, statuses, strict=True)
]


@pytest.mark.parametrize(("action", "role", "status"), CASES)
def test_access_matrix(client, users, alice, bob, carol, document, share, action, role, status):
    # Bob always has a share, so "change role" and "revoke" have a real target.
    share("bob", role if role in ("editor", "viewer") else "editor")
    caller = {"owner": alice, "editor": bob, "viewer": bob, "stranger": carol}[role]
    method, path, body = ACTIONS[action]
    url = f"/api/documents/{document['id']}{path.format(bob=users['bob'].id)}"

    response = client.request(method, url, headers=caller, json=body)

    assert response.status_code == status
    if status in (403, 404):
        unchanged = client.get(f"/api/documents/{document['id']}", headers=alice).json()
        assert unchanged == document
        shares = client.get(f"/api/documents/{document['id']}/shares", headers=alice).json()
        assert [entry["user"]["name"] for entry in shares] == ["Bob"]


def test_no_access_looks_exactly_like_a_missing_document(client, carol, document):
    hidden = client.get(f"/api/documents/{document['id']}", headers=carol)
    missing = client.get(f"/api/documents/{uuid.uuid4()}", headers=carol)
    assert (hidden.status_code, hidden.json()) == (missing.status_code, missing.json())


def test_every_document_route_requires_login(client, users, document):
    for method, path, body in ACTIONS.values():
        url = f"/api/documents/{document['id']}{path.format(bob=users['bob'].id)}"
        assert client.request(method, url, json=body).status_code == 401
    assert client.get("/api/documents").status_code == 401
    assert client.post("/api/documents", json={}).status_code == 401


def test_shared_document_appears_in_the_shared_section(client, alice, bob, document, share):
    share("bob", "viewer")
    listed = client.get("/api/documents", headers=bob).json()
    assert listed["owned"] == []
    assert listed["shared"][0]["owner"]["name"] == "Alice"
    assert listed["shared"][0]["my_role"] == "viewer"
    assert client.get("/api/documents", headers=alice).json()["shared"] == []


def test_revoking_and_downgrading_take_effect_immediately(
    client, users, alice, bob, document, share
):
    url = f"/api/documents/{document['id']}"
    share_url = f"{url}/shares/{users['bob'].id}"
    share("bob", "editor")
    save = {"base_version": 1, "title": "By Bob"}
    assert client.patch(url, headers=bob, json=save).status_code == 200

    client.patch(share_url, headers=alice, json={"role": "viewer"})
    save = {"base_version": 2, "title": "Again"}
    assert client.patch(url, headers=bob, json=save).status_code == 403
    assert client.get(url, headers=bob).json()["my_role"] == "viewer"

    client.delete(share_url, headers=alice)
    assert client.get(url, headers=bob).status_code == 404
    assert client.get("/api/documents", headers=bob).json()["shared"] == []


def test_sharing_twice_updates_the_role(client, alice, document, share):
    share("bob", "viewer")
    assert share("BOB", "editor").json()["role"] == "editor"
    shares = client.get(f"/api/documents/{document['id']}/shares", headers=alice).json()
    assert [(entry["user"]["name"], entry["role"]) for entry in shares] == [("Bob", "editor")]


@pytest.mark.parametrize(
    ("name", "role", "status", "code"),
    [
        ("nobody", "viewer", 404, "user_not_found"),
        ("alice", "editor", 422, "cannot_share_with_self"),
        ("bob", "owner", 422, "validation_error"),
    ],
)
def test_bad_shares_are_rejected(share, name, role, status, code):
    response = share(name, role)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


def test_changing_a_missing_share_is_not_found(client, users, alice, document):
    url = f"/api/documents/{document['id']}/shares/{users['bob'].id}"
    assert client.patch(url, headers=alice, json={"role": "viewer"}).status_code == 404
    assert client.delete(url, headers=alice).json()["error"]["code"] == "share_not_found"


def test_simultaneous_shares_never_fail(client, alice, document, share, monkeypatch):
    """Hold both requests until each has seen that no share exists yet, then let them race."""
    find_share = shares_router.find_share
    both_looked = threading.Barrier(2, timeout=10)
    first_look = threading.Semaphore(2)

    def find_share_together(*args):
        found = find_share(*args)
        if first_look.acquire(blocking=False):
            assert found is None
            both_looked.wait()
        return found

    monkeypatch.setattr(shares_router, "find_share", find_share_together)
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = list(pool.map(lambda _: share("bob", "editor"), range(2)))

    assert [response.status_code for response in responses] == [200, 200]
    shares = client.get(f"/api/documents/{document['id']}/shares", headers=alice).json()
    assert [(entry["user"]["name"], entry["role"]) for entry in shares] == [("Bob", "editor")]
