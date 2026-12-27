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

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client() -> Iterator[TestClient]:
    with TestClient(app) as test_client:
        yield test_client
