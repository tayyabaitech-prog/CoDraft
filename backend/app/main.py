from fastapi import FastAPI

from app.errors import register_error_handlers
from app.routers import health

app = FastAPI(title="CoDraft", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
register_error_handlers(app)
app.include_router(health.router)
