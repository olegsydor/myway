from dataclasses import dataclass

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.mail import send_action
from app.core.security import issue_action
from app.models import User
from app.schemas.auth import EmailInput


class InvitationError(Exception):
    pass


class InvalidInvitationEmail(InvitationError):
    pass


class InvitationConflict(InvitationError):
    pass


class InvitationDatabaseError(InvitationError):
    pass


@dataclass(frozen=True)
class InvitationResult:
    user_id: int
    email_submitted: bool


async def invite_account(
    session_factory: async_sessionmaker[AsyncSession], email: str,
) -> InvitationResult:
    try:
        email = EmailInput(email=email).email
    except ValidationError:
        raise InvalidInvitationEmail("Invalid invitation email") from None

    try:
        async with session_factory.begin() as session:
            existing_account = select(User.id).where((User.email_normalized == email) | (User.email == email))
            if await session.scalar(existing_account) is not None:
                raise InvitationConflict("Account already exists")
            user_id = await session.scalar(
                insert(User)
                .values(email=email, email_normalized=email, display_name="My Way user",
                        activation_allowed=True)
                .on_conflict_do_nothing()
                .returning(User.id)
            )
            if user_id is None:
                if await session.scalar(existing_account) is not None:
                    raise InvitationConflict("Account already exists")
                raise InvitationDatabaseError("Invitation insert did not create an account")
            token = await issue_action(session, user_id, "verify_email")
    except (SQLAlchemyError, OSError):
        raise InvitationDatabaseError("Invitation database transaction was not confirmed") from None

    submitted = await send_action(email, "verify_email", token)
    return InvitationResult(user_id=user_id, email_submitted=submitted)
