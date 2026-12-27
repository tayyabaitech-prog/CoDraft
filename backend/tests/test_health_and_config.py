import pytest
from pydantic import ValidationError
from sqlalchemy.exc import OperationalError

from app.config import Settings
from app.db import get_session
from app.main import app


def test_health_checks(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/api/health/db").json() == {"status": "ok"}


def test_database_health_reports_an_outage(client):
    class BrokenSession:
        def execute(self, _statement):
            raise OperationalError("SELECT 1", {}, Exception("down"))

    app.dependency_overrides[get_session] = BrokenSession
    try:
        assert client.get("/api/health").status_code == 200
        response = client.get("/api/health/db")
    finally:
        app.dependency_overrides.clear()
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "database_unavailable"


def test_unknown_api_path_uses_the_error_format(client):
    response = client.get("/api/nope")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


@pytest.mark.parametrize(
    "values",
    [
        {"database_url": "", "jwt_secret": "x" * 40},
        {"database_url": "postgresql://db/app", "jwt_secret": ""},
        {"database_url": "postgresql://db/app", "jwt_secret": "short"},
    ],
)
def test_production_refuses_to_start_without_secrets(values):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment="production", **values)


@pytest.mark.parametrize("scheme", ["postgres://", "postgresql://", "postgresql+psycopg://"])
def test_postgres_urls_use_psycopg(scheme):
    settings = Settings(_env_file=None, database_url=f"{scheme}user:pw@host:5432/app")
    assert settings.database_url == "postgresql+psycopg://user:pw@host:5432/app"


def test_large_responses_are_compressed(client):
    response = client.get("/api/openapi.json", headers={"Accept-Encoding": "gzip"})
    assert response.headers["content-encoding"] == "gzip"
    assert response.json()["info"]["title"] == "CoDraft"
