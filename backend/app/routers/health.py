import logging

from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.db import SessionDep
from app.errors import ApiError

logger = logging.getLogger("codraft")
router = APIRouter(prefix="/api/health", tags=["health"])


# Uptime monitors often send HEAD requests.
@router.head("", include_in_schema=False)
@router.get("")
def health() -> dict[str, str]:
    """Stays independent of the database so a database outage can't cause a restart loop."""
    return {"status": "ok"}


@router.head("/db", include_in_schema=False)
@router.get("/db")
def database_health(session: SessionDep) -> dict[str, str]:
    try:
        session.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        logger.error("Database health check failed: %s", type(error).__name__)
        raise ApiError(503, "database_unavailable", "The database is not reachable.") from error
    return {"status": "ok"}
