import uuid
from typing import Any

from fastapi import APIRouter, UploadFile
from sqlalchemy import delete, update
from sqlalchemy.orm import defer, joinedload

from app.access import Role, owned_documents, require_role, shared_documents
from app.auth import CurrentUser
from app.db import SessionDep
from app.errors import ApiError
from app.importers import MAX_UPLOAD_BYTES, import_file
from app.models import Document, User, utc_now
from app.schemas import (
    DocumentCreate,
    DocumentDetail,
    DocumentList,
    DocumentSummary,
    DocumentUpdate,
    SaveResult,
    UserOut,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])

LIST_OPTIONS = (defer(Document.content), joinedload(Document.owner))


@router.get("")
def list_documents(user: CurrentUser, session: SessionDep) -> DocumentList:
    newest_first = Document.updated_at.desc()
    owned = session.scalars(owned_documents(user).options(*LIST_OPTIONS).order_by(newest_first))
    shared = session.execute(shared_documents(user).options(*LIST_OPTIONS).order_by(newest_first))
    return DocumentList(
        owned=[to_summary(document, Role.OWNER.label) for document in owned],
        shared=[to_summary(document, role) for document, role in shared],
    )


@router.post("", status_code=201)
def create_document(body: DocumentCreate, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    return save_new_document(session, user, body.title, body.content)


@router.post("/import", status_code=201)
def import_document(file: UploadFile, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    # One byte past the limit is enough to know the file is too large.
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    title, content = import_file(file.filename or "", data)
    return save_new_document(session, user, title, content)


@router.get("/{document_id}")
def get_document(document_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> DocumentDetail:
    role = require_role(session, document_id, user, Role.VIEWER)
    return to_detail(session.get_one(Document, document_id), role)


@router.patch("/{document_id}")
def save_document(
    document_id: uuid.UUID, body: DocumentUpdate, user: CurrentUser, session: SessionDep
) -> SaveResult:
    require_role(session, document_id, user, Role.EDITOR)
    changes = body.model_dump(include={"title", "content"}, exclude_none=True)
    # The version check is part of the UPDATE, so two saves can never both succeed.
    # RETURNING gives this save's version, not one written by somebody else just after it.
    saved = session.execute(
        update(Document)
        .where(Document.id == document_id, Document.version == body.base_version)
        .values(
            **changes,
            version=Document.version + 1,
            updated_at=utc_now(),
            updated_by_id=user.id,
        )
        .returning(Document.title, Document.version, Document.updated_at)
        .execution_options(synchronize_session=False)
    ).one_or_none()
    session.commit()
    if saved is None:
        raise ApiError(
            409, "version_conflict", "This document was changed somewhere else since you opened it."
        )
    return SaveResult(title=saved.title, version=saved.version, updated_at=saved.updated_at)


@router.delete("/{document_id}", status_code=204)
def delete_document(document_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> None:
    require_role(session, document_id, user, Role.OWNER)
    session.execute(delete(Document).where(Document.id == document_id))
    session.commit()


def save_new_document(
    session: SessionDep, user: User, title: str, content: dict[str, Any]
) -> DocumentDetail:
    document = Document(owner=user, updated_by_id=user.id, title=title, content=content)
    session.add(document)
    session.commit()
    return to_detail(document, Role.OWNER)


def to_summary(document: Document, role: str) -> DocumentSummary:
    return DocumentSummary(
        id=document.id,
        title=document.title,
        owner=UserOut.model_validate(document.owner),
        my_role=role,
        created_at=document.created_at,
        updated_at=document.updated_at,
    )


def to_detail(document: Document, role: Role) -> DocumentDetail:
    summary = to_summary(document, role.label)
    return DocumentDetail(
        **summary.model_dump(), content=document.content, version=document.version
    )
