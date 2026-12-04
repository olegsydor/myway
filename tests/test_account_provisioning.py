import asyncio
import json
import subprocess
import sys
from contextlib import asynccontextmanager
from datetime import timedelta

import pytest
from sqlalchemy import func, select, text, update
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import async_sessionmaker

from app.commands import auth
from app.core import mail
from app.core.config import get_settings
from app.core.security import db_now, digest, issue_action
from app.models import Edge, EntitlementGrant, Layout, LayoutAnnotation, LayoutNodePosition, Node, NodeType, User
from app.models.auth import ActionToken, AuthSession
from app.services import account_provisioning as provisioning
from app.services.entitlements import public_entitlements
from tests.test_auth_lifecycle import PASSWORD, login, real_clients, register

EMAIL = "invite@example.com"

@pytest.mark.parametrize(("args", "domain_error"), [
    (["--email", EMAIL, "unexpected-marker"], False),
    (["--email", EMAIL, "--unexpected-option"], False),
    ([], False),
    (["--email"], False),
    (["--email", EMAIL, "https://example.invalid/#verify-email/synthetic-token"], False),
    (["--email", EMAIL, "--unexpected-option", "synthetic-password"], False),
    (["--email", "invalid-email-marker"], True),
])
def test_invite_parser_sanitizes_input(args, domain_error):
    result = subprocess.run(
        [sys.executable, "-m", "app.commands.auth", "invite", *args],
        capture_output=True, text=True, timeout=15,
    )
    assert result.returncode == 2
    for argument in args:
        if argument != "--email":
            assert argument not in result.stdout and argument not in result.stderr
    if domain_error:
        assert json.loads(result.stdout) == {"action": "invite", "created": False, "outcome": "invalid_email"}
        assert not result.stderr
    else:
        assert not result.stdout
        assert "invite --email EMAIL" in result.stderr


@pytest.fixture
def invitation_db(test_engine, monkeypatch):
    factory = async_sessionmaker(test_engine, expire_on_commit=False)
    monkeypatch.setattr(get_settings(), "registration_enabled", False)
    delivered = []

    async def submit(email, purpose, token):
        # The mail boundary must see the account and token committed.
        async with factory() as session:
            assert await session.scalar(select(User.id).where(User.email_normalized == email))
            assert await session.scalar(select(ActionToken.id).where(ActionToken.token_hash == digest(token)))
        delivered.append((email, purpose, token))
        return True

    monkeypatch.setattr(provisioning, "send_action", submit)
    monkeypatch.setattr(auth, "AsyncSessionFactory", factory)
    return factory, delivered


@pytest.mark.asyncio
async def test_invitation_initial_state_and_cli(invitation_db, capsys):
    factory, delivered = invitation_db
    assert await auth.run_invite(" Invite@EXAMPLE.COM ") == 0
    async with factory() as session:
        user = (await session.scalars(select(User))).one()
        assert user.email == user.email_normalized == EMAIL
        assert user.activation_allowed and user.status == "active"
        assert user.password_hash is user.email_verified_at is None
        assert user.deletion_due_at is user.blocked_until is user.blocked_reason is None
        assert (await session.scalars(select(ActionToken))).one().token_hash == digest(delivered[0][2])
        for model in (AuthSession, EntitlementGrant, Node, Edge, Layout, LayoutNodePosition, LayoutAnnotation):
            assert await session.scalar(select(func.count()).select_from(model)) == 0
        entitlements = await public_entitlements(session, user.id)
        assert (entitlements.plan, entitlements.source) == ("free", "default")
    assert json.loads(capsys.readouterr().out) == {
        "action": "invite", "created": True, "user_id": user.id, "outcome": "email_submitted",
    }


@pytest.mark.asyncio
async def test_invalid_input_and_database_failure(invitation_db, monkeypatch, capsys):
    factory, delivered = invitation_db
    assert await auth.run_invite("invalid-secret-marker") == 2
    assert json.loads(capsys.readouterr().out)["outcome"] == "invalid_email"
    async with factory() as session:
        assert await session.scalar(select(func.count(User.id))) == 0

    async def fail_after_token(session, user_id, purpose):
        await issue_action(session, user_id, purpose)
        await session.flush()
        raise SQLAlchemyError("sensitive exception marker")

    monkeypatch.setattr(provisioning, "issue_action", fail_after_token)
    assert await auth.run_invite(EMAIL) == 4
    assert json.loads(capsys.readouterr().out) == {
        "action": "invite", "created": None, "outcome": "database_error",
    }
    async with factory() as session:
        assert await session.scalar(select(func.count(User.id))) == 0
        assert await session.scalar(select(func.count(ActionToken.id))) == 0
    assert not delivered


@pytest.mark.asyncio
async def test_commit_acknowledgement_loss(invitation_db, monkeypatch, capsys):
    factory, delivered = invitation_db

    class LostAcknowledgement:
        @asynccontextmanager
        async def begin(self):
            async with factory.begin() as session:
                yield session
            raise OSError("synthetic error after successful commit")

    monkeypatch.setattr(auth, "AsyncSessionFactory", LostAcknowledgement())
    assert await auth.run_invite(EMAIL) == 4
    assert json.loads(capsys.readouterr().out) == {
        "action": "invite", "created": None, "outcome": "database_error",
    }
    async with factory() as session:
        user = (await session.scalars(select(User))).one()
        token = (await session.scalars(select(ActionToken))).one()
        assert user.activation_allowed and user.email_verified_at is None
        assert user.email_normalized == EMAIL and token.user_id == user.id
    assert not delivered


@pytest.mark.asyncio
async def test_unrelated_primary_key_collision(invitation_db, capsys):
    factory, delivered = invitation_db
    async with factory.begin() as session:
        session.add(User(id=1, email="other@example.com", display_name="Existing"))
    # The sequence's first ID now collides with an unrelated existing row.
    assert await auth.run_invite(EMAIL) == 4
    assert json.loads(capsys.readouterr().out)["outcome"] == "database_error"
    async with factory() as session:
        assert (await session.scalars(select(User.email))).all() == ["other@example.com"]
        assert await session.scalar(select(func.count(ActionToken.id))) == 0
    assert not delivered


@pytest.mark.parametrize("state", ["active", "pending", "legacy", "blocked", "deletion_pending"])
@pytest.mark.asyncio
async def test_duplicate_preserves_account_and_related_rows(invitation_db, state, capsys):
    factory, delivered = invitation_db
    async with factory.begin() as session:
        now = await db_now(session)
        user = User(email=EMAIL, email_normalized=EMAIL, display_name="Existing",
                    activation_allowed=state == "pending", status="blocked" if state == "blocked" else "active")
        if state in {"active", "blocked", "deletion_pending"}:
            user.password_hash = "existing-hash"
            user.email_verified_at = now
        if state == "deletion_pending":
            user.deletion_due_at = now + timedelta(days=1)
        session.add(user)
        await session.flush()
        await issue_action(session, user.id, "verify_email")
        kind = NodeType(code="synthetic", name="Synthetic")
        session.add(kind)
        await session.flush()
        session.add(Node(user_id=user.id, node_type_id=kind.id, display_name="Existing node",
                         properties={"fixture": "preserved"}))
        session.add(Layout(user_id=user.id, name="Existing layout", is_default=True))
        session.add(AuthSession(user_id=user.id, token_hash=digest("existing-session"),
                                csrf_token="existing-csrf", created_at=now, last_seen_at=now,
                                absolute_expires_at=now))
        session.add(EntitlementGrant(user_id=user.id, plan_code="pro", source="manual", starts_at=now))
    async with factory() as session:
        async def snapshot():
            return [(await session.execute(select(model.__table__))).all()
                    for model in (User, ActionToken, AuthSession, EntitlementGrant, Node, Layout)]

        before = await snapshot()
        assert await auth.run_invite(" INVITE@example.com ") == 3
        assert json.loads(capsys.readouterr().out) == {
            "action": "invite", "created": False, "outcome": "account_conflict",
        }
        assert await snapshot() == before
    assert not delivered


@pytest.mark.asyncio
async def test_concurrent_invites(invitation_db, test_engine):
    factory, delivered = invitation_db
    both_selected = asyncio.Barrier(2)

    class ConcurrentSession(factory.class_):
        synchronized = False

        async def scalar(self, statement, *args, **kwargs):
            result = await super().scalar(statement, *args, **kwargs)
            if statement.is_select and not self.synchronized:
                self.synchronized = True
                await asyncio.wait_for(both_selected.wait(), timeout=10)
            return result

    raced = async_sessionmaker(test_engine, class_=ConcurrentSession, expire_on_commit=False)
    outcomes = await asyncio.gather(provisioning.invite_account(raced, EMAIL),
                                    provisioning.invite_account(raced, EMAIL.upper()), return_exceptions=True)
    assert sum(isinstance(result, provisioning.InvitationConflict) for result in outcomes) == 1
    assert sum(isinstance(result, provisioning.InvitationResult) for result in outcomes) == 1
    assert len(delivered) == 1
    async with factory() as session:
        assert await session.scalar(select(func.count(User.id))) == 1
        assert await session.scalar(select(func.count(ActionToken.id))) == 1


@pytest.mark.asyncio
async def test_email_failure_resend_and_activation(invitation_db, test_engine, monkeypatch, capsys, caplog):
    factory, _ = invitation_db
    attempted = []

    def failing_smtp(email, purpose, token):
        attempted.append(token)
        raise OSError(f"private SMTP diagnostic {email} {token}")

    monkeypatch.setattr(mail, "send_sync", failing_smtp)
    monkeypatch.setattr(provisioning, "send_action", mail.send_action)
    assert await auth.run_invite(EMAIL) == 5
    output = capsys.readouterr().out
    async with factory() as session:
        user = (await session.scalars(select(User))).one()
        token = (await session.scalars(select(ActionToken))).one()
        assert user.activation_allowed and user.password_hash is user.email_verified_at is None
        assert token.token_hash == digest(attempted[0])
    assert json.loads(output) == {
        "action": "invite", "created": True, "user_id": user.id, "outcome": "email_unconfirmed",
    }
    assert len(attempted) == 1
    for secret in (EMAIL, attempted[0], token.token_hash, "private SMTP diagnostic"):
        assert secret not in output + caplog.text

    async with real_clients(test_engine, monkeypatch) as (client, _, factory, resent):
        assert (await login(client, EMAIL)).status_code == 401
        assert (await register(client, EMAIL)).json() == {"detail": "registration_disabled"}
        assert (await client.post("/auth/email/resend", json={"email": EMAIL})).status_code == 202
        resent_token = resent[-1][2]
        for raw, status in ((attempted[0], 400), (resent_token, 204), (resent_token, 400)):
            assert (await client.post("/auth/email/verify", json={
                "token": raw, "password": PASSWORD,
            })).status_code == status
        assert (await login(client, EMAIL)).json()["user"]["id"] == user.id
        assert (await client.get("/graph")).json()["nodes"] == []
        assert (await client.get("/layouts")).json() == []
        async with factory() as session:
            activated = await session.get(User, user.id)
            assert activated.email_verified_at and not activated.activation_allowed
            assert activated.password_hash.startswith("$argon2id$")


@pytest.mark.asyncio
async def test_expired_invitation(invitation_db, test_engine, monkeypatch):
    factory, delivered = invitation_db
    await provisioning.invite_account(factory, EMAIL)
    async with factory.begin() as session:
        now = await db_now(session)
        await session.execute(update(ActionToken).values(expires_at=now))
    async with real_clients(test_engine, monkeypatch) as (client, _, _, _):
        assert (await client.post("/auth/email/verify", json={
            "token": delivered[0][2], "password": PASSWORD,
        })).json() == {"detail": "invalid_or_expired_token"}
