from pathlib import Path
from typing import Literal, Self

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"
DEV_DATABASE_URL = f"sqlite:///{(BACKEND_DIR / 'codraft.db').as_posix()}"
DEV_JWT_SECRET = "local-development-only-secret-do-not-deploy"
MIN_SECRET_LENGTH = 32


class Settings(BaseSettings):
    # hide_input_in_errors keeps secret values out of startup error messages.
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", extra="ignore", hide_input_in_errors=True
    )

    environment: Literal["development", "production"] = "development"
    database_url: str = ""
    jwt_secret: str = ""
    port: int = 8000

    @model_validator(mode="after")
    def check_secrets(self) -> Self:
        if self.environment == "production":
            if not self.database_url:
                raise ValueError("DATABASE_URL must be set in production")
            if len(self.jwt_secret) < MIN_SECRET_LENGTH:
                raise ValueError(
                    f"JWT_SECRET must be at least {MIN_SECRET_LENGTH} characters in production"
                )
        self.database_url = use_psycopg_driver(self.database_url or DEV_DATABASE_URL)
        self.jwt_secret = self.jwt_secret or DEV_JWT_SECRET
        return self


def use_psycopg_driver(url: str) -> str:
    """Hosts hand out postgres:// or postgresql:// URLs; SQLAlchemy needs the driver named."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


settings = Settings()
