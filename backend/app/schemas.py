import uuid
from datetime import datetime
from typing import Annotated, Any, Literal, Self

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    Field,
    model_validator,
)

from app.content import empty_document, is_storable_text, validate_content
from app.models import MAX_TITLE_LENGTH

DEFAULT_TITLE = "Untitled document"
MAX_POSTGRES_INTEGER = 2**31 - 1


def clean_title(value: str) -> str:
    title = " ".join(value.split())
    if not title:
        raise ValueError("The title can't be empty.")
    if len(title) > MAX_TITLE_LENGTH:
        raise ValueError(f"The title can be at most {MAX_TITLE_LENGTH} characters.")
    if not is_storable_text(title):
        raise ValueError("The title contains characters that can't be saved.")
    return title


def clean_email(value: str) -> str:
    email = value.strip().lower()
    if not email or not is_storable_text(email):
        raise ValueError("Enter an email address.")
    return email


def check_password_text(value: str) -> str:
    if not is_storable_text(value):
        raise ValueError("The password contains characters that aren't supported.")
    return value


Title = Annotated[str, AfterValidator(clean_title)]
Email = Annotated[str, AfterValidator(clean_email)]
Password = Annotated[str, AfterValidator(check_password_text)]
Content = Annotated[dict[str, Any], BeforeValidator(validate_content)]
ShareRole = Literal["viewer", "editor"]
DocumentRole = Literal["viewer", "editor", "owner"]


class LoginRequest(BaseModel):
    email: Email
    password: Password


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    name: str


class LoginResponse(BaseModel):
    token: str
    user: UserOut


class DocumentCreate(BaseModel):
    title: Title = DEFAULT_TITLE
    content: Content = empty_document()


class DocumentUpdate(BaseModel):
    base_version: int = Field(ge=1, le=MAX_POSTGRES_INTEGER)
    title: Title | None = None
    content: Content | None = None

    @model_validator(mode="after")
    def require_a_change(self) -> Self:
        if self.title is None and self.content is None:
            raise ValueError("There is nothing to save.")
        return self


class DocumentSummary(BaseModel):
    id: uuid.UUID
    title: str
    owner: UserOut
    my_role: DocumentRole
    created_at: datetime
    updated_at: datetime


class DocumentDetail(DocumentSummary):
    content: dict[str, Any]
    version: int


class DocumentList(BaseModel):
    owned: list[DocumentSummary]
    shared: list[DocumentSummary]


class SaveResult(BaseModel):
    title: str
    version: int
    updated_at: datetime


class ShareCreate(BaseModel):
    email: Email
    role: ShareRole


class ShareUpdate(BaseModel):
    role: ShareRole


class ShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user: UserOut
    role: ShareRole
