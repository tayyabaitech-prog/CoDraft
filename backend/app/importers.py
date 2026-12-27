"""Turns uploaded .txt, .md and .docx files into TipTap JSON.

Markdown and Word files are first converted to HTML by their libraries. Only known tags are
then translated, so no HTML from the file is ever stored.
"""

import io
import re
import zipfile
from pathlib import PureWindowsPath
from typing import Any

import mammoth
from bs4 import BeautifulSoup, NavigableString, Tag
from markdown_it import MarkdownIt

from app.content import ContentError, validate_content
from app.errors import ApiError
from app.models import MAX_TITLE_LENGTH
from app.schemas import DEFAULT_TITLE, clean_title

Node = dict[str, Any]

MAX_UPLOAD_BYTES = 2 * 1024 * 1024
MAX_UNZIPPED_BYTES = 10 * 1024 * 1024
DOCX_STYLE_MAP = "u => u\np[style-name='Title'] => h1:fresh"

HEADING_LEVELS = {"h1": 1, "h2": 2, "h3": 3, "h4": 3, "h5": 3, "h6": 3}
MARK_TAGS = {"strong": "bold", "b": "bold", "em": "italic", "i": "italic", "u": "underline"}
INLINE_TAGS = MARK_TAGS.keys() | {"a", "br", "code", "img", "s", "span", "sub", "sup"}


def import_file(filename: str, data: bytes) -> tuple[str, Node]:
    """Return the title and content for a new document, or raise an ApiError."""
    path = PureWindowsPath(filename)  # understands both kinds of slash
    converter = CONVERTERS.get(path.suffix.lower())
    if converter is None:
        raise ApiError(
            415, "unsupported_file", "This file type isn't supported. Use .txt, .md or .docx."
        )
    if len(data) > MAX_UPLOAD_BYTES:
        raise ApiError(413, "file_too_large", "This file is too large. The limit is 2 MB.")

    blocks = converter(data)
    if not blocks:
        raise ApiError(422, "empty_file", "This file has no text to import.")
    try:
        content = validate_content({"type": "doc", "content": blocks})
    except ContentError as error:
        raise ApiError(422, "import_failed", str(error)) from error
    return title_from(path.stem), content


def title_from(stem: str) -> str:
    try:
        return clean_title(stem[:MAX_TITLE_LENGTH])
    except ValueError:
        return DEFAULT_TITLE


def convert_txt(data: bytes) -> list[Node]:
    paragraphs = re.split(r"\n\s*\n", decode_text(data).strip())
    return [paragraph(lines_to_inline(text)) for text in paragraphs if text]


def convert_markdown(data: bytes) -> list[Node]:
    html = MarkdownIt("commonmark", {"html": False}).render(decode_text(data))
    return html_to_blocks(html)


def convert_docx(data: bytes) -> list[Node]:
    if not data:
        return []
    try:
        check_unzipped_size(data)
        result = mammoth.convert_to_html(
            io.BytesIO(data), style_map=DOCX_STYLE_MAP, convert_image=lambda _image: []
        )
        return html_to_blocks(result.value)
    except ApiError:
        raise
    except Exception as error:
        # A damaged .docx can fail anywhere inside zipfile, the XML parser or mammoth.
        raise ApiError(
            422, "corrupt_file", "This .docx file is damaged or isn't a real Word document."
        ) from error


CONVERTERS = {".txt": convert_txt, ".md": convert_markdown, ".docx": convert_docx}


def check_unzipped_size(data: bytes) -> None:
    """Stops zip bombs. zipfile never reads past the sizes declared here."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        total = sum(item.file_size for item in archive.infolist())
    if total > MAX_UNZIPPED_BYTES:
        raise ApiError(413, "file_too_large", "This .docx file is too large once unpacked.")


def decode_text(data: bytes) -> str:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise ApiError(
            422, "not_utf8", "We couldn't read this file. Save it as UTF-8 text and try again."
        ) from error
    if "\x00" in text:
        raise ApiError(422, "not_text", "This file doesn't look like a text file.")
    return text.replace("\r\n", "\n").replace("\r", "\n")


def html_to_blocks(html: str) -> list[Node]:
    return blocks_in(BeautifulSoup(html, "html.parser"))


def blocks_in(parent: Tag) -> list[Node]:
    """Convert child elements to blocks, wrapping loose inline content in paragraphs."""
    blocks: list[Node] = []
    loose: list[Node] = []

    def flush() -> None:
        if inline := trim(loose):
            blocks.append(paragraph(inline))
        loose.clear()

    for child in parent.children:
        if isinstance(child, NavigableString) or child.name in INLINE_TAGS:
            loose.extend(inline_nodes(child))
        else:
            flush()
            blocks.extend(block_nodes(child))
    flush()
    return blocks


def block_nodes(tag: Tag) -> list[Node]:
    if tag.name in HEADING_LEVELS:
        inline = inline_children(tag)
        level = HEADING_LEVELS[tag.name]
        return [with_content({"type": "heading", "attrs": {"level": level}}, inline)]
    if tag.name == "p":
        inline = inline_children(tag)
        return [paragraph(inline)] if inline else []
    if tag.name == "pre":
        return [paragraph(lines_to_inline(tag.get_text().rstrip("\n")))]
    if tag.name in ("ul", "ol"):
        return list_nodes(tag)
    return blocks_in(tag)


def list_nodes(tag: Tag) -> list[Node]:
    items = [list_item(item) for item in tag.find_all("li", recursive=False)]
    if not items:
        return []
    if tag.name == "ul":
        return [{"type": "bulletList", "content": items}]
    start = int(tag.get("start", 1))
    return [{"type": "orderedList", "attrs": {"start": start, "type": None}, "content": items}]


def list_item(tag: Tag) -> Node:
    blocks = blocks_in(tag)
    if not blocks or blocks[0]["type"] != "paragraph":
        blocks.insert(0, paragraph([]))
    return {"type": "listItem", "content": blocks}


def inline_children(tag: Tag, marks: tuple[str, ...] = ()) -> list[Node]:
    return [node for child in tag.children for node in inline_nodes(child, marks)]


def inline_nodes(element: Tag | NavigableString, marks: tuple[str, ...] = ()) -> list[Node]:
    if isinstance(element, NavigableString):
        text = element.replace("\n", " ")
        return [text_node(text, marks)] if text else []
    if element.name == "br":
        return [{"type": "hardBreak"}]
    mark = MARK_TAGS.get(element.name)
    if mark and mark not in marks:
        marks = (*marks, mark)
    nodes = inline_children(element, marks)
    if element.name == "a" and is_web_link(element):
        # The editor has no links, so keep the address as text instead of losing it.
        nodes.append(text_node(f" ({element['href']})", marks))
    return nodes


def is_web_link(tag: Tag) -> bool:
    href = tag.get("href", "")
    return href.startswith(("http://", "https://")) and href != tag.get_text()


def text_node(text: str, marks: tuple[str, ...] = ()) -> Node:
    node: Node = {"type": "text", "text": text}
    if marks:
        node["marks"] = [{"type": mark} for mark in marks]
    return node


def lines_to_inline(text: str) -> list[Node]:
    nodes: list[Node] = []
    for index, line in enumerate(text.split("\n")):
        if index:
            nodes.append({"type": "hardBreak"})
        if line:
            nodes.append(text_node(line))
    return nodes


def trim(nodes: list[Node]) -> list[Node]:
    """Remove the whitespace that HTML formatting leaves around inline content."""
    nodes = list(nodes)
    if nodes and nodes[0]["type"] == "text":
        nodes[0] = {**nodes[0], "text": nodes[0]["text"].lstrip()}
    if nodes and nodes[-1]["type"] == "text":
        nodes[-1] = {**nodes[-1], "text": nodes[-1]["text"].rstrip()}
    return [node for node in nodes if node.get("text") != ""]


def paragraph(inline: list[Node]) -> Node:
    return with_content({"type": "paragraph"}, inline)


def with_content(node: Node, content: list[Node]) -> Node:
    return {**node, "content": content} if content else node
