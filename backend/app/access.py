"""The only place that decides who can do what with a document."""

import uuid
from enum import IntEnum

from sqlalchemy import Select, and_, select
from sqlalchemy.orm import Session

from app.errors import ApiError
from app.models import Document, DocumentShare, User


class Role(IntEnum):
    """Ordered so that a higher role includes everything a lower one can do."""

    VIEWER = 1
    EDITOR = 2
    OWNER = 3

    @property
    def label(self) -> str:
        return self.name.lower()


FORBIDDEN_MESSAGES = {
    Role.EDITOR: "You have view-only access to this document.",
    Role.OWNER: "Only the owner can do that.",
}


def find_role(session: Session, document_id: uuid.UUID, user: User) -> Role | None:
    row = session.execute(
        select(Document.owner_id, DocumentShare.role)
        .outerjoin(
            DocumentShare,
            and_(DocumentShare.document_id == Document.id, DocumentShare.user_id == user.id),
        )
        .where(Document.id == document_id)
    ).one_or_none()
    if row is None:
        return None
    if row.owner_id == user.id:
        return Role.OWNER
    return Role[row.role.upper()] if row.role else None


def require_role(session: Session, document_id: uuid.UUID, user: User, minimum: Role) -> Role:
    """Return the user's role, or stop the request if it is not enough."""
    role = find_role(session, document_id, user)
    if role is None:
        # Same answer as for a missing document, so its existence is not leaked.
        raise ApiError(
            404, "document_not_found", "This document doesn't exist or you don't have access to it."
        )
    if role < minimum:
        raise ApiError(403, "forbidden", FORBIDDEN_MESSAGES[minimum])
    return role


def owned_documents(user: User) -> Select:
    return select(Document).where(Document.owner_id == user.id)


def shared_documents(user: User) -> Select:
    """Selects each document together with the role it was shared with."""
    return (
        select(Document, DocumentShare.role)
        .join(DocumentShare, DocumentShare.document_id == Document.id)
        .where(DocumentShare.user_id == user.id)
    )
