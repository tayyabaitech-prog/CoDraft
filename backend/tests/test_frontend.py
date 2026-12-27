import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.errors import register_error_handlers
from app.frontend import add_frontend
from app.routers import health


@pytest.fixture
def site(tmp_path) -> TestClient:
    """The real routing on top of a tiny fake build, with a secret file just outside it."""
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("INDEX")
    (dist / "favicon.svg").write_text("ICON")
    (dist / "assets" / "app-123.js").write_text("SCRIPT")
    (tmp_path / "secret.txt").write_text("SECRET")
    app = FastAPI()
    register_error_handlers(app)
    app.include_router(health.router)
    add_frontend(app, dist)
    return TestClient(app)


@pytest.mark.parametrize("path", ["/", "/documents/some-id", "/login?next=%2F"])
def test_pages_return_the_app(site, path):
    response = site.get(path)
    assert (response.status_code, response.text) == (200, "INDEX")
    assert response.headers["content-type"].startswith("text/html")
    assert response.headers["cache-control"] == "no-cache"


def test_built_files_are_served(site):
    assert site.get("/favicon.svg").text == "ICON"
    script = site.get("/assets/app-123.js")
    assert script.text == "SCRIPT"
    assert "immutable" in script.headers["cache-control"]


@pytest.mark.parametrize("method", ["GET", "POST", "DELETE"])
@pytest.mark.parametrize("path", ["/api", "/api/nope", "/api/health/nope"])
def test_unknown_api_paths_return_json(site, method, path):
    response = site.request(method, path)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_known_api_paths_still_work(site):
    assert site.get("/api/health").json() == {"status": "ok"}
    assert site.head("/api/health").status_code == 200


@pytest.mark.parametrize(
    "path",
    [
        "/%2e%2e/secret.txt",
        "/..%2fsecret.txt",
        "/..%5csecret.txt",
        "/assets/%2e%2e/%2e%2e/secret.txt",
        "/{absolute}",
        "/%2f{absolute}",
        "/secret.txt%00",
    ],
)
def test_path_traversal_is_blocked(site, tmp_path, path):
    response = site.get(path.format(absolute=(tmp_path / "secret.txt").as_posix()))
    assert response.text == "INDEX"
