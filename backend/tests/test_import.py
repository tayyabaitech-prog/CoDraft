import io
import zipfile

import docx
import pytest

from app.importers import MAX_UNZIPPED_BYTES, MAX_UPLOAD_BYTES


@pytest.fixture
def upload(client, alice):
    def send(filename: str, data: bytes):
        return client.post(
            "/api/documents/import", headers=alice, files={"file": (filename, data)}
        )

    return send


def text(value: str, *marks: str) -> dict:
    node = {"type": "text", "text": value}
    return {**node, "marks": [{"type": mark} for mark in marks]} if marks else node


def paragraph(*inline: dict) -> dict:
    return {"type": "paragraph", "content": list(inline)}


def heading(level: int, value: str) -> dict:
    return {"type": "heading", "attrs": {"level": level}, "content": [text(value)]}


def item(*blocks: dict) -> dict:
    return {"type": "listItem", "content": list(blocks)}


def bullets(*items: dict) -> dict:
    return {"type": "bulletList", "content": list(items)}


def numbers(start: int, *items: dict) -> dict:
    return {"type": "orderedList", "attrs": {"start": start, "type": None}, "content": list(items)}


def build_docx() -> bytes:
    document = docx.Document()
    document.add_heading("Report", level=1)
    document.add_heading("Details", level=2)
    body = document.add_paragraph("Plain ")
    body.add_run("bold").bold = True
    body.add_run(" ")
    body.add_run("italic").italic = True
    body.add_run(" ")
    body.add_run("under").underline = True
    document.add_paragraph("dot", style="List Bullet")
    document.add_paragraph("one", style="List Number")
    document.add_paragraph("two", style="List Number")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def build_zip(files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    return buffer.getvalue()


def test_import_txt(client, alice, upload):
    response = upload("My notes.txt", "\ufeffFirst\r\nline two\r\n\r\n\r\n<b>é</b>\r\n".encode())
    assert response.status_code == 201
    created = response.json()
    assert created["title"] == "My notes"
    assert created["my_role"] == "owner"
    assert created["content"]["content"] == [
        paragraph(text("First"), {"type": "hardBreak"}, text("line two")),
        paragraph(text("<b>é</b>")),
    ]
    listed = client.get("/api/documents", headers=alice).json()["owned"]
    assert [entry["id"] for entry in listed] == [created["id"]]


MARKDOWN = b"""# Title

Some **bold** and *italic* and ***both***
on one line.

#### Small

- a
- b
  1. nested

3. three
4. four

<script>alert(1)</script>

[site](https://example.com) ![pic](x.png)

> quoted

```
code
  more
```
"""


def test_import_markdown(upload):
    response = upload("doc.MD", MARKDOWN)
    assert response.status_code == 201
    assert response.json()["content"]["content"] == [
        heading(1, "Title"),
        paragraph(
            text("Some "),
            text("bold", "bold"),
            text(" and "),
            text("italic", "italic"),
            text(" and "),
            text("both", "italic", "bold"),
            text(" on one line."),
        ),
        heading(3, "Small"),
        bullets(
            item(paragraph(text("a"))),
            item(paragraph(text("b")), numbers(1, item(paragraph(text("nested"))))),
        ),
        numbers(3, item(paragraph(text("three"))), item(paragraph(text("four")))),
        paragraph(text("<script>alert(1)</script>")),
        paragraph(text("site"), text(" (https://example.com)"), text(" ")),
        paragraph(text("quoted")),
        paragraph(text("code"), {"type": "hardBreak"}, text("  more")),
    ]


def test_import_docx(upload):
    response = upload("Report.docx", build_docx())
    assert response.status_code == 201
    assert response.json()["title"] == "Report"
    assert response.json()["content"]["content"] == [
        heading(1, "Report"),
        heading(2, "Details"),
        paragraph(
            text("Plain "),
            text("bold", "bold"),
            text(" "),
            text("italic", "italic"),
            text(" "),
            text("under", "underline"),
        ),
        bullets(item(paragraph(text("dot")))),
        numbers(1, item(paragraph(text("one"))), item(paragraph(text("two")))),
    ]


BAD_FILES = {
    "wrong type": ("a.pdf", b"%PDF", 415, "unsupported_file"),
    "no extension": ("docx", b"x", 415, "unsupported_file"),
    "empty txt": ("a.txt", b"", 422, "empty_file"),
    "blank md": ("a.md", b" \n\n ", 422, "empty_file"),
    "empty docx": ("a.docx", b"", 422, "empty_file"),
    "too large": ("a.txt", b"a" * (MAX_UPLOAD_BYTES + 1), 413, "file_too_large"),
    "content over 1 MB": ("a.txt", b"a" * 1_500_000, 422, "import_failed"),
    "not utf-8": ("a.txt", b"caf\xe9", 422, "not_utf8"),
    "binary": ("a.md", b"a\x00b", 422, "not_text"),
    "not a zip": ("a.docx", b"hello", 422, "corrupt_file"),
    "zip but not word": ("a.docx", build_zip({"x.txt": b"x"}), 422, "corrupt_file"),
    "truncated docx": ("a.docx", build_docx()[:-500], 422, "corrupt_file"),
    "zip bomb": (
        "a.docx",
        build_zip({"word/document.xml": b" " * (MAX_UNZIPPED_BYTES + 1)}),
        413,
        "file_too_large",
    ),
}


@pytest.mark.parametrize(
    ("filename", "data", "status", "code"), BAD_FILES.values(), ids=BAD_FILES.keys()
)
def test_bad_files_are_rejected(client, alice, upload, filename, data, status, code):
    response = upload(filename, data)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert client.get("/api/documents", headers=alice).json()["owned"] == []


def test_missing_file_gets_a_readable_message(client, alice):
    response = client.post("/api/documents/import", headers=alice)
    assert response.status_code == 422
    assert response.json()["error"]["message"] == "The file is required."
