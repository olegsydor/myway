"""Verify effective production ACLs as the actual runtime login."""

import asyncio
from secrets import token_urlsafe

from httpx import ASGITransport, AsyncClient

from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.config import get_settings
from app.core.database import engine
from app.core.security import digest
from app.main import app

READ_ONLY = ("alembic_version", "edge_types", "node_types")
REPLACED = ("layout_annotations", "layout_node_positions")
CRUD = ("auth_action_tokens", "auth_rate_limits", "auth_sessions", "edges", "layouts", "nodes", "users")
SEQUENCES = {f"{table}_id_seq" for table in CRUD if table != "auth_rate_limits"}


async def verify():
    try:
        async with engine.connect() as conn:
            assert await conn.scalar(text("SELECT current_user")) == "myway_runtime"
            for table in (*READ_ONLY, *REPLACED, *CRUD, "entitlement_grants"):
                expected = [True, table not in READ_ONLY, table in CRUD, table in (*REPLACED, *CRUD)]
                actual = []
                for operation in ("SELECT", "INSERT", "UPDATE", "DELETE"):
                    actual.append(await conn.scalar(text(
                        "SELECT has_table_privilege(:name, :operation)"
                    ), {"name": f"public.{table}", "operation": operation}))
                assert actual == expected, (table, actual)
            for name in (*SEQUENCES, "node_types_id_seq", "edge_types_id_seq", "entitlement_grants_id_seq"):
                for operation in ("SELECT", "UPDATE", "USAGE"):
                    actual = await conn.scalar(text("SELECT has_sequence_privilege(:name, :operation)"),
                                               {"name": f"public.{name}", "operation": operation})
                    assert actual == (name in SEQUENCES and operation == "USAGE"), (name, operation)
            assert await conn.scalar(text(
                "SELECT has_column_privilege('public.entitlement_grants','revoked_at','UPDATE')"
            ))

            denied = [
                *(f"INSERT INTO public.{table} SELECT * FROM public.{table} WHERE false" for table in READ_ONLY),
                *(f"DELETE FROM public.{table} WHERE false" for table in (*READ_ONLY, "entitlement_grants")),
                "UPDATE public.alembic_version SET version_num = version_num WHERE false",
                "UPDATE public.node_types SET code = code WHERE false",
                "UPDATE public.edge_types SET code = code WHERE false",
                "UPDATE public.entitlement_grants SET plan_code = plan_code WHERE false",
                "UPDATE public.layout_annotations SET x = x WHERE false",
                "UPDATE public.layout_node_positions SET x = x WHERE false",
                "SELECT nextval('public.node_types_id_seq')",
                "SELECT nextval('public.edge_types_id_seq')",
                "SELECT nextval('public.entitlement_grants_id_seq')",
                "SELECT last_value FROM public.nodes_id_seq",
                "SELECT setval('public.nodes_id_seq', 1)",
                "CREATE TABLE public.acl_runtime_probe (id int)",
                "TRUNCATE public.auth_rate_limits",
                "SELECT * FROM public.acl_internal_probe",
                "SELECT nextval('public.acl_internal_seq')",
            ]
            for statement in denied:
                try:
                    async with conn.begin_nested():
                        await conn.exec_driver_sql(statement)
                        raise AssertionError(f"Unexpected permission: {statement}")
                except DBAPIError as exc:
                    assert exc.orig.sqlstate == "42501", (statement, exc.orig.sqlstate)
        print(f"Runtime ACL matrix and {len(denied)} SQLSTATE 42501 checks passed")
    finally:
        await engine.dispose()


async def verify_session_refresh():
    settings = get_settings()
    raw = token_urlsafe(32)
    async with engine.begin() as conn:
        await conn.execute(text("""
            INSERT INTO auth_sessions
                (user_id, token_hash, csrf_token, created_at, last_seen_at, absolute_expires_at)
            SELECT id, :token, :csrf, now()-interval '10 minutes',
                   now()-interval '10 minutes', now()+interval '1 day'
            FROM users WHERE email_normalized='cp2-a@example.com'
        """), {"token": digest(raw), "csrf": token_urlsafe(32)})
    try:
        async with AsyncClient(transport=ASGITransport(app), base_url=settings.public_origin) as client:
            response = await client.get("/auth/me", headers={"Cookie": f"{settings.session_cookie}={raw}"})
            assert response.status_code == 200, response.status_code
        async with engine.begin() as conn:
            assert await conn.scalar(text("""
                SELECT last_seen_at > now()-interval '1 minute'
                FROM auth_sessions WHERE token_hash=:token
            """), {"token": digest(raw)})
        print("Runtime session refresh passed")
    finally:
        async with engine.begin() as conn:
            await conn.execute(text("DELETE FROM auth_sessions WHERE token_hash=:token"), {"token": digest(raw)})
        await engine.dispose()


if __name__ == "__main__":
    import sys

    asyncio.run(verify_session_refresh() if sys.argv[1:] == ["refresh"] else verify())
