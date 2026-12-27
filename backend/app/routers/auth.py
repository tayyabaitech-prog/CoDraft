from fastapi import APIRouter
from sqlalchemy import select

from app.auth import CurrentUser, create_token, hash_password, verify_password
from app.db import SessionDep
from app.errors import ApiError
from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserOut

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Checked when the email is unknown, so response time doesn't reveal which emails exist.
PLACEHOLDER_HASH = hash_password("placeholder")


@router.post("/login")
def login(body: LoginRequest, session: SessionDep) -> LoginResponse:
    user = session.scalar(select(User).where(User.email == body.email))
    password_ok = verify_password(body.password, user.password_hash if user else PLACEHOLDER_HASH)
    if user is None or not password_ok:
        raise ApiError(401, "invalid_login", "The email or password is incorrect.")
    return LoginResponse(token=create_token(user.id), user=UserOut.model_validate(user))


@router.get("/me")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
