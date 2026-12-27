from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings


def build_engine(url: str) -> Engine:
    # hide_parameters keeps document text and password hashes out of logged SQL errors.
    if url.startswith("sqlite"):
        engine = create_engine(url, hide_parameters=True)
        event.listen(engine, "connect", enable_sqlite_foreign_keys)
        return engine
    return create_engine(
        url, pool_size=5, max_overflow=2, pool_pre_ping=True, hide_parameters=True
    )


def enable_sqlite_foreign_keys(connection, _record) -> None:
    """SQLite ignores ON DELETE CASCADE unless this is set on every connection."""
    connection.execute("PRAGMA foreign_keys=ON")


engine = build_engine(settings.database_url)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]
