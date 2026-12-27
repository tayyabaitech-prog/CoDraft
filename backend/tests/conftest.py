import os
import tempfile
from collections.abc import Iterator
from pathlib import Path

import pytest

# Settings load on import, so the test database must be chosen before importing the app.
# TEST_DATABASE_URL runs the same suite on a throwaway Postgres database.
_temp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
_sqlite_url = f"sqlite:///{(Path(_temp_dir.name) / 'test.db').as_posix()}"
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", _sqlite_url)
os.environ["ENVIRONMENT"] = "development"
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256"

from fastapi.testclient import TestClient  # noqa: E402

from sqlalchemy import delete, select  # noqa: E402

from app.auth import create_token  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Document, User  # noqa: E402

Headers = dict[str, str]


@pytest.fixture(scope="session")
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def no_documents(client: TestClient) -> None:
    with SessionLocal() as session:
        session.execute(delete(Document))
        session.commit()


@pytest.fixture(scope="session")
def users(client: TestClient) -> dict[str, User]:
    with SessionLocal() as session:
        return {user.name.lower(): user for user in session.scalars(select(User))}


def headers_for(user: User) -> Headers:
    return {"Authorization": f"Bearer {create_token(user.id)}"}


@pytest.fixture
def alice(users: dict[str, User]) -> Headers:
    return headers_for(users["alice"])


@pytest.fixture
def bob(users: dict[str, User]) -> Headers:
    return headers_for(users["bob"])


@pytest.fixture
def carol(users: dict[str, User]) -> Headers:
    return headers_for(users["carol"])


@pytest.fixture
def document(client: TestClient, alice: Headers) -> dict:
    """A document owned by Alice and shared with nobody."""
    response = client.post("/api/documents", headers=alice, json={"title": "Plan"})
    assert response.status_code == 201
    return response.json()


@pytest.fixture
def share(client: TestClient, alice: Headers, document: dict):
    """Share Alice's document with a demo user by first name."""

    def share_with(name: str, role: str):
        return client.post(
            f"/api/documents/{document['id']}/shares",
            headers=alice,
            json={"email": f"{name}@demo.com", "role": role},
        )

    return share_with
