import uuid

from fastapi import APIRouter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.access import Role, require_role
from app.auth import CurrentUser
from app.db import SessionDep
from app.errors import ApiError
from app.models import DocumentShare, User
from app.schemas import ShareCreate, ShareOut, ShareUpdate

router = APIRouter(prefix="/api/documents/{document_id}/shares", tags=["shares"])


@router.get("")
def list_shares(document_id: uuid.UUID, user: CurrentUser, session: SessionDep) -> list[ShareOut]:
    require_role(session, document_id, user, Role.OWNER)
    shares = session.scalars(
        select(DocumentShare)
        .where(DocumentShare.document_id == document_id)
        .options(joinedload(DocumentShare.user))
        .order_by(DocumentShare.created_at)
    )
    return [ShareOut.model_validate(share) for share in shares]


@router.post("")
def share_document(
    document_id: uuid.UUID, body: ShareCreate, user: CurrentUser, session: SessionDep
) -> ShareOut:
    """Share with a user, or update their role if they already have access."""
    require_role(session, document_id, user, Role.OWNER)
    if body.email == user.email:
        raise ApiError(422, "cannot_share_with_self", "You already own this document.")
    recipient = session.scalar(select(User).where(User.email == body.email))
    if recipient is None:
        raise ApiError(404, "user_not_found", f"No CoDraft user has the email {body.email}.")

    share = save_share(session, document_id, recipient.id, body.role)
    return ShareOut.model_validate(share)


@router.patch("/{user_id}")
def change_role(
    document_id: uuid.UUID,
    user_id: uuid.UUID,
    body: ShareUpdate,
    user: CurrentUser,
    session: SessionDep,
) -> ShareOut:
    require_role(session, document_id, user, Role.OWNER)
    share = require_share(session, document_id, user_id)
    share.role = body.role
    session.commit()
    return ShareOut.model_validate(share)


@router.delete("/{user_id}", status_code=204)
def revoke_access(
    document_id: uuid.UUID, user_id: uuid.UUID, user: CurrentUser, session: SessionDep
) -> None:
    require_role(session, document_id, user, Role.OWNER)
    session.delete(require_share(session, document_id, user_id))
    session.commit()


def save_share(
    session: Session, document_id: uuid.UUID, user_id: uuid.UUID, role: str
) -> DocumentShare:
    share = find_share(session, document_id, user_id)
    if share is None:
        share = DocumentShare(document_id=document_id, user_id=user_id, role=role)
        session.add(share)
        try:
            session.commit()
            return share
        except IntegrityError:
            # Another request shared with this person first, so update that share instead.
            session.rollback()
            share = require_share(session, document_id, user_id)
    share.role = role
    session.commit()
    return share


def find_share(
    session: Session, document_id: uuid.UUID, user_id: uuid.UUID
) -> DocumentShare | None:
    return session.scalar(
        select(DocumentShare).where(
            DocumentShare.document_id == document_id, DocumentShare.user_id == user_id
        )
    )


def require_share(session: Session, document_id: uuid.UUID, user_id: uuid.UUID) -> DocumentShare:
    share = find_share(session, document_id, user_id)
    if share is None:
        raise ApiError(404, "share_not_found", "This person no longer has access.")
    return share
