import pytest

from app.content import MAX_CONTENT_BYTES

PARAGRAPH = {"type": "paragraph"}


def doc(*nodes) -> dict:
    return {"type": "doc", "content": list(nodes)}


def paragraph(*inline) -> dict:
    return {"type": "paragraph", "content": list(inline)}


def nested_list(levels: int) -> dict:
    node = PARAGRAPH
    for _ in range(levels):
        node = {"type": "bulletList", "content": [{"type": "listItem", "content": [PARAGRAPH, node]}]}
    return node


INVALID = {
    "not a doc": {"type": "paragraph"},
    "empty doc": doc(),
    "unknown node": doc({"type": "image", "attrs": {"src": "x"}}),
    "unknown mark": doc(paragraph({"type": "text", "text": "a", "marks": [{"type": "link"}]})),
    "mark with attrs": doc(
        paragraph({"type": "text", "text": "a", "marks": [{"type": "bold", "attrs": {}}]})
    ),
    "unknown field": doc({**PARAGRAPH, "onclick": "x"}),
    "unknown attr": doc({**PARAGRAPH, "attrs": {"style": "x"}}),
    "heading level 4": doc({"type": "heading", "attrs": {"level": 4}}),
    "heading level true": doc({"type": "heading", "attrs": {"level": True}}),
    "heading without level": doc({"type": "heading"}),
    "text in doc": doc({"type": "text", "text": "a"}),
    "block in paragraph": doc(paragraph(PARAGRAPH)),
    "empty list": doc({"type": "bulletList", "content": []}),
    "list item starting with a list": doc(
        {"type": "bulletList", "content": [{"type": "listItem", "content": [nested_list(1)]}]}
    ),
    "empty text": doc(paragraph({"type": "text", "text": ""})),
    "nul character": doc(paragraph({"type": "text", "text": "a\x00"})),
    "content is not a list": {"type": "doc", "content": "text"},
    "child is not a node": doc("text"),
    "type is not a string": doc({"type": ["paragraph"]}),
    "too deep": doc(nested_list(30)),
    "too large": doc(paragraph({"type": "text", "text": "a" * MAX_CONTENT_BYTES})),
}


@pytest.mark.parametrize("content", INVALID.values(), ids=INVALID.keys())
def test_invalid_content_is_rejected(client, alice, document, content):
    url = f"/api/documents/{document['id']}"
    response = client.patch(url, headers=alice, json={"base_version": 1, "content": content})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
    assert client.get(url, headers=alice).json() == document


def test_ten_list_levels_are_allowed(client, alice):
    body = {"content": doc(nested_list(10))}
    assert client.post("/api/documents", headers=alice, json=body).status_code == 201
