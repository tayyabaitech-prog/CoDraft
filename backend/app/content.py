"""Validation of TipTap JSON, the only format documents are stored in."""

import json
from typing import Any

MAX_CONTENT_BYTES = 1_000_000
MAX_DEPTH = 50

BLOCKS = frozenset({"paragraph", "heading", "bulletList", "orderedList"})
INLINE = frozenset({"text", "hardBreak"})
ALLOWED_CHILDREN = {
    "doc": BLOCKS,
    "paragraph": INLINE,
    "heading": INLINE,
    "bulletList": frozenset({"listItem"}),
    "orderedList": frozenset({"listItem"}),
    "listItem": BLOCKS,
    "hardBreak": frozenset(),
}
MUST_HAVE_CHILDREN = frozenset({"doc", "bulletList", "orderedList", "listItem"})
MARKS = frozenset({"bold", "italic", "underline"})
HEADING_LEVELS = (1, 2, 3)


class ContentError(ValueError):
    """Raised with a message that can be shown to the user."""


def empty_document() -> dict[str, Any]:
    return {"type": "doc", "content": [{"type": "paragraph"}]}


def validate_content(content: Any) -> dict[str, Any]:
    if not isinstance(content, dict) or content.get("type") != "doc":
        raise ContentError("The document content is not in a supported format.")
    _check_node(content, depth=1)
    size = len(json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode())
    if size > MAX_CONTENT_BYTES:
        raise ContentError("This document is too large. The limit is 1 MB of content.")
    return content


def is_storable_text(value: str) -> bool:
    """Postgres rejects NUL characters and lone surrogates, so catch them before saving."""
    return "\x00" not in value and not any("\ud800" <= char <= "\udfff" for char in value)


def _check_node(node: dict[str, Any], depth: int) -> None:
    if depth > MAX_DEPTH:
        raise ContentError("This document has too many nested levels.")
    if node["type"] == "text":
        _check_text(node)
        return

    _check_keys(node, {"type", "attrs", "content", "marks"})
    _check_marks(node)
    _check_attrs(node)
    children = node.get("content", [])
    if not isinstance(children, list):
        raise ContentError("The document content is malformed.")
    if not children and node["type"] in MUST_HAVE_CHILDREN:
        raise ContentError("The document contains an empty list or page.")
    allowed = ALLOWED_CHILDREN[node["type"]]
    for child in children:
        kind = child.get("type") if isinstance(child, dict) else None
        if not isinstance(kind, str) or kind not in allowed:
            raise ContentError("The document contains content that isn't supported.")
        _check_node(child, depth + 1)
    if node["type"] == "listItem" and children[0]["type"] != "paragraph":
        raise ContentError("List items must start with a paragraph.")


def _check_text(node: dict[str, Any]) -> None:
    _check_keys(node, {"type", "text", "marks"})
    text = node.get("text")
    if not isinstance(text, str) or not text or not is_storable_text(text):
        raise ContentError("The document contains text that can't be saved.")
    _check_marks(node)


def _check_keys(node: dict[str, Any], allowed: set[str]) -> None:
    if not node.keys() <= allowed:
        raise ContentError("The document contains unknown fields.")


def _check_marks(node: dict[str, Any]) -> None:
    marks = node.get("marks", [])
    if not isinstance(marks, list) or (marks and node["type"] not in INLINE):
        raise ContentError("The document contains unsupported formatting.")
    for mark in marks:
        if not isinstance(mark, dict) or mark.keys() != {"type"} or mark["type"] not in MARKS:
            raise ContentError("The document contains unsupported formatting.")


def _check_attrs(node: dict[str, Any]) -> None:
    attrs = node.get("attrs", {})
    if not isinstance(attrs, dict):
        raise ContentError("The document content is malformed.")
    if node["type"] == "heading":
        valid = attrs.keys() == {"level"} and _is_int(attrs["level"])
        valid = valid and attrs["level"] in HEADING_LEVELS
    elif node["type"] == "orderedList":
        # TipTap always writes "type" (the numbering style) and leaves it null.
        valid = attrs.keys() <= {"start", "type"} and attrs.get("type") is None
        valid = valid and _is_int(attrs.get("start", 1))
    else:
        valid = not attrs
    if not valid:
        raise ContentError("The document contains unsupported settings.")


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)
