from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from starlette.middleware.gzip import GZipMiddleware

from app.config import FRONTEND_DIST
from app.db import engine
from app.errors import register_error_handlers
from app.frontend import add_frontend
from app.routers import auth, documents, health, shares
from app.seed import prepare_database


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    prepare_database(engine)
    yield


app = FastAPI(
    title="CoDraft",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)
app.add_middleware(GZipMiddleware)
register_error_handlers(app)
for module in (health, auth, documents, shares):
    app.include_router(module.router)
# Absent in local development, where Vite serves the frontend.
if FRONTEND_DIST.is_dir():
    add_frontend(app, FRONTEND_DIST)
