"""Creates the tables, demo users and sample document. Safe to run on every startup."""

from sqlalchemy import Engine, select, text
from sqlalchemy.orm import Session

from app.auth import hash_password
from app.models import Base, Document, DocumentShare, User

DEMO_PASSWORD = "demo1234"
DEMO_USERS = {"alice@demo.com": "Alice", "bob@demo.com": "Bob", "carol@demo.com": "Carol"}


def prepare_database(engine: Engine) -> None:
    Base.metadata.create_all(engine)
    if engine.dialect.name == "postgresql":
        enable_row_level_security(engine)
    with Session(engine) as session:
        seed(session)


def enable_row_level_security(engine: Engine) -> None:
    """With no policies, Supabase's public API can't read these tables. The owner still can."""
    with engine.begin() as connection:
        for table in Base.metadata.sorted_tables:
            connection.execute(text(f"ALTER TABLE {table.name} ENABLE ROW LEVEL SECURITY"))


def seed(session: Session) -> None:
    existing = set(session.scalars(select(User.email).where(User.email.in_(DEMO_USERS))))
    created = {
        email: User(email=email, name=name, password_hash=hash_password(DEMO_PASSWORD))
        for email, name in DEMO_USERS.items()
        if email not in existing
    }
    session.add_all(created.values())
    session.flush()
    # Only on the very first run, so a sample the user edited or deleted never comes back.
    if created.keys() == DEMO_USERS.keys():
        add_sample_document(session, *created.values())
    session.commit()


def add_sample_document(session: Session, alice: User, bob: User, carol: User) -> None:
    document = Document(
        owner_id=alice.id, updated_by_id=alice.id, title="Welcome to CoDraft", content=SAMPLE
    )
    session.add(document)
    session.flush()
    session.add_all(
        [
            DocumentShare(document_id=document.id, user_id=bob.id, role="editor"),
            DocumentShare(document_id=document.id, user_id=carol.id, role="viewer"),
        ]
    )


def _text(value: str, *marks: str) -> dict:
    node = {"type": "text", "text": value}
    return {**node, "marks": [{"type": mark} for mark in marks]} if marks else node


def _paragraph(*inline: dict) -> dict:
    return {"type": "paragraph", "content": list(inline)}


def _heading(level: int, value: str) -> dict:
    return {"type": "heading", "attrs": {"level": level}, "content": [_text(value)]}


def _items(*values: str) -> list[dict]:
    return [{"type": "listItem", "content": [_paragraph(_text(value))]} for value in values]


SAMPLE = {
    "type": "doc",
    "content": [
        _heading(1, "Welcome to CoDraft"),
        _paragraph(
            _text("Write together, without the clutter. This page shows "),
            _text("bold", "bold"),
            _text(", "),
            _text("italic", "italic"),
            _text(" and "),
            _text("underlined", "underline"),
            _text(" text."),
        ),
        _heading(2, "Who can do what here"),
        {
            "type": "bulletList",
            "content": _items(
                "Alice owns this document and can share or delete it",
                "Bob is an editor and can change it",
                "Carol is a viewer and can only read it",
            ),
        },
        _heading(2, "Things to try"),
        {
            "type": "orderedList",
            "attrs": {"start": 1, "type": None},
            "content": _items(
                "Edit this page and watch the save status",
                "Import a .txt, .md or .docx file",
                "Log in as Bob in a second tab",
            ),
        },
    ],
}
