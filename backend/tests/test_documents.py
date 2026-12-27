from concurrent.futures import ThreadPoolExecutor

import pytest

from app.models import MAX_TITLE_LENGTH
from app.seed import SAMPLE


def text(value: str, *marks: str) -> dict:
    return {"type": "text", "text": value, "marks": [{"type": mark} for mark in marks]}


FORMATTED = {
    "type": "doc",
    "content": [
        {"type": "heading", "attrs": {"level": 1}, "content": [text("Title é 日本 🎉")]},
        {"type": "heading", "attrs": {"level": 3}},
        {
            "type": "paragraph",
            "content": [
                text("  bold ", "bold"),
                text("all", "bold", "italic", "underline"),
                {"type": "hardBreak"},
                text("next line"),
            ],
        },
        {
            "type": "orderedList",
            "attrs": {"start": 3, "type": None},
            "content": [
                {
                    "type": "listItem",
                    "content": [
                        {"type": "paragraph", "content": [text("three")]},
                        {
                            "type": "bulletList",
                            "content": [{"type": "listItem", "content": [{"type": "paragraph"}]}],
                        },
                    ],
                }
            ],
        },
    ],
}


def paragraph_doc(value: str) -> dict:
    return {
        "type": "doc",
        "content": [{"type": "paragraph", "content": [{"type": "text", "text": value}]}],
    }


@pytest.mark.parametrize("content", [FORMATTED, SAMPLE])
def test_formatted_content_is_identical_after_reload(client, alice, document, content):
    url = f"/api/documents/{document['id']}"
    saved = client.patch(url, headers=alice, json={"base_version": 1, "content": content})
    assert saved.status_code == 200
    assert saved.json()["version"] == 2
    reloaded = client.get(url, headers=alice).json()
    assert reloaded["content"] == content
    assert reloaded["version"] == 2


def test_new_document_defaults(client, alice):
    created = client.post("/api/documents", headers=alice, json={}).json()
    assert created["title"] == "Untitled document"
    assert created["my_role"] == "owner"
    assert created["version"] == 1
    assert created["created_at"].endswith("Z")
    assert created["content"] == {"type": "doc", "content": [{"type": "paragraph"}]}


def test_create_with_content_keeps_it(client, alice):
    body = {"title": "Copy", "content": FORMATTED}
    created = client.post("/api/documents", headers=alice, json=body).json()
    url = f"/api/documents/{created['id']}"
    assert client.get(url, headers=alice).json()["content"] == FORMATTED


def test_rename_keeps_content_and_shows_in_the_list(client, alice, document):
    url = f"/api/documents/{document['id']}"
    client.patch(url, headers=alice, json={"base_version": 1, "title": "  New   name "})
    assert client.get(url, headers=alice).json()["content"] == document["content"]
    listed = client.get("/api/documents", headers=alice).json()
    assert [item["title"] for item in listed["owned"]] == ["New name"]
    assert "content" not in listed["owned"][0]


@pytest.mark.parametrize("title", ["", "   ", "x" * (MAX_TITLE_LENGTH + 1), "nul\x00"])
def test_bad_titles_are_rejected(client, alice, title):
    response = client.post("/api/documents", headers=alice, json={"title": title})
    assert response.status_code == 422
    assert "title" in response.json()["error"]["message"]


def test_stale_save_conflicts_and_changes_nothing(client, alice, document):
    url = f"/api/documents/{document['id']}"
    client.patch(url, headers=alice, json={"base_version": 1, "content": paragraph_doc("first")})
    before = client.get(url, headers=alice).json()
    stale = client.patch(
        url,
        headers=alice,
        json={"base_version": 1, "title": "Lost", "content": paragraph_doc("second")},
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "version_conflict"
    assert client.get(url, headers=alice).json() == before


def test_simultaneous_saves_let_exactly_one_win(client, alice, document):
    url = f"/api/documents/{document['id']}"

    def save(number: int) -> int:
        body = {"base_version": 1, "content": paragraph_doc(f"writer {number}")}
        return client.patch(url, headers=alice, json=body).status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = sorted(pool.map(save, range(6)))
    assert statuses == [200, 409, 409, 409, 409, 409]
    assert client.get(url, headers=alice).json()["version"] == 2


@pytest.mark.parametrize("body", [{"base_version": 1}, {"title": "x"}, {"base_version": 2**40}])
def test_incomplete_saves_are_rejected(client, alice, document, body):
    response = client.patch(f"/api/documents/{document['id']}", headers=alice, json=body)
    assert response.status_code == 422


def test_deleting_removes_the_document_and_its_shares(client, alice, bob, document, share):
    share("bob", "editor")
    url = f"/api/documents/{document['id']}"
    assert client.delete(url, headers=alice).status_code == 204
    assert client.get(url, headers=alice).status_code == 404
    assert client.get("/api/documents", headers=bob).json() == {"owned": [], "shared": []}


def test_malformed_document_id_is_a_plain_not_found(client, alice):
    response = client.get("/api/documents/not-an-id", headers=alice)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
