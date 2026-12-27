"""Serves the built frontend, so the whole product lives at one URL."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from starlette.exceptions import HTTPException

ALL_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]


def add_frontend(app: FastAPI, dist: Path) -> None:
    """Must be called after the API routers, because it answers every remaining path."""
    # Only files listed here can ever be served, which rules out path traversal.
    files = {path.relative_to(dist).as_posix(): path for path in dist.rglob("*") if path.is_file()}
    index = files["index.html"]

    @app.api_route("/api", methods=ALL_METHODS, include_in_schema=False)
    @app.api_route("/api/{path:path}", methods=ALL_METHODS, include_in_schema=False)
    def unknown_api_path() -> None:
        raise HTTPException(404)

    @app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def frontend(path: str) -> FileResponse:
        file = files.get(path, index)
        # Vite puts a content hash in asset names, so only those are safe to cache for long.
        is_asset = file.is_relative_to(dist / "assets")
        caching = "public, max-age=31536000, immutable" if is_asset else "no-cache"
        return FileResponse(file, headers={"Cache-Control": caching})
