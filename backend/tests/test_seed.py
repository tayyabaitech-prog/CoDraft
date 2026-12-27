from collections.abc import Iterator

import pytest
from sqlalchemy import Engine, delete, func, select
from sqlalchemy.orm import Session

from app.content import validate_content
from app.db import build_engine
from app.models import Document, DocumentShare, User
from app.seed import SAMPLE, prepare_database


@pytest.fixture
def new_database(tmp_path) -> Iterator[Engine]:
    engine = build_engine(f"sqlite:///{(tmp_path / 'seed.db').as_posix()}")
    prepare_database(engine)
    yield engine
    engine.dispose()


def count(session: Session, model: type) -> int:
    return session.scalar(select(func.count()).select_from(model))


def test_seeding_twice_creates_no_duplicates(new_database):
    prepare_database(new_database)
    with Session(new_database) as session:
        assert count(session, User) == 3
        assert count(session, Document) == 1
        roles = session.execute(select(User.name, DocumentShare.role).join(DocumentShare.user))
        assert {tuple(row) for row in roles} == {("Bob", "editor"), ("Carol", "viewer")}


def test_seeding_keeps_user_changes(new_database):
    with Session(new_database) as session:
        session.scalars(select(Document)).one().title = "Renamed"
        session.commit()
    prepare_database(new_database)
    with Session(new_database) as session:
        assert session.scalars(select(Document.title)).all() == ["Renamed"]
        session.execute(delete(Document))
        session.commit()
    prepare_database(new_database)
    with Session(new_database) as session:
        assert count(session, Document) == 0


def test_sample_document_is_valid():
    assert validate_content(SAMPLE) == SAMPLE
