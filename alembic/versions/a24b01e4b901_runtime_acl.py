"""Restrict production runtime grants to the application schema contract."""

from alembic import context, op
import sqlalchemy as sa

from app.core.config import get_settings

revision = "a24b01e4b901"
down_revision = "a24a01e4b901"
branch_labels = None
depends_on = None

ROLE = "myway_runtime"
TABLES = {
    "SELECT": ("alembic_version", "edge_types", "node_types"),
    "SELECT, INSERT, UPDATE, DELETE": (
        "auth_action_tokens", "auth_rate_limits", "auth_sessions", "edges", "layouts", "nodes", "users",
    ),
    "SELECT, INSERT, DELETE": ("layout_annotations", "layout_node_positions"),
    "SELECT, INSERT, UPDATE (revoked_at)": ("entitlement_grants",),
}
RUNTIME_SEQUENCES = (
    "users_id_seq", "nodes_id_seq", "edges_id_seq", "layouts_id_seq",
    "auth_sessions_id_seq", "auth_action_tokens_id_seq",
)
SEQUENCES = (*RUNTIME_SEQUENCES, "node_types_id_seq", "edge_types_id_seq", "entitlement_grants_id_seq")


def qualified(names):
    return ", ".join(f"public.{name}" for name in names)


def apply_acl(connection, *, legacy=False):
    identity = connection.execute(sa.text("SELECT current_user, current_database()")).one()
    if tuple(identity) != ("myway_migrate", "myway"):
        raise RuntimeError("Database ACL changes require myway_migrate on database myway")

    roles = dict(connection.execute(sa.text("""
        SELECT rolname, rolsuper FROM pg_roles
        WHERE rolcanlogin AND rolname IN ('myway_admin', 'myway_migrate', 'myway_runtime')
    """)).all())
    if roles != {"myway_admin": True, "myway_migrate": False, ROLE: False}:
        raise RuntimeError("Production database roles are missing or have unexpected superuser privileges")

    table_names = tuple(name for names in TABLES.values() for name in names)
    owned = set(connection.execute(sa.text("""
        SELECT c.relname, c.relkind::text
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relowner = (current_user::regrole)::oid
    """)).all())
    expected = {(name, "r") for name in table_names} | {(name, "S") for name in SEQUENCES}
    owns_schema = connection.scalar(sa.text("""
        SELECT nspowner = (current_user::regrole)::oid FROM pg_namespace WHERE nspname = 'public'
    """))
    missing = sorted(name for name, kind in expected - owned)
    if not owns_schema or missing:
        raise RuntimeError(f"Unexpected production ownership: public owned={owns_schema}, missing={missing}")

    defaults = "ALTER DEFAULT PRIVILEGES FOR ROLE myway_migrate IN SCHEMA public"
    connection.exec_driver_sql(f"REVOKE UPDATE (revoked_at) ON public.entitlement_grants FROM {ROLE}")
    connection.exec_driver_sql(f"REVOKE ALL ON TABLE {qualified(table_names)} FROM {ROLE}")
    connection.exec_driver_sql(f"REVOKE ALL ON SEQUENCE {qualified(SEQUENCES)} FROM {ROLE}")
    if legacy:
        connection.exec_driver_sql(f"{defaults} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {ROLE}")
        connection.exec_driver_sql(f"{defaults} GRANT USAGE, SELECT ON SEQUENCES TO {ROLE}")
        connection.exec_driver_sql(
            f"GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE {qualified(table_names)} TO {ROLE}"
        )
        connection.exec_driver_sql(f"GRANT USAGE, SELECT ON SEQUENCE {qualified(SEQUENCES)} TO {ROLE}")
    else:
        connection.exec_driver_sql(f"{defaults} REVOKE ALL ON TABLES FROM {ROLE}")
        connection.exec_driver_sql(f"{defaults} REVOKE ALL ON SEQUENCES FROM {ROLE}")
        for privileges, names in TABLES.items():
            connection.exec_driver_sql(f"GRANT {privileges} ON TABLE {qualified(names)} TO {ROLE}")
        connection.exec_driver_sql(f"GRANT USAGE ON SEQUENCE {qualified(RUNTIME_SEQUENCES)} TO {ROLE}")


def migrate_acl(*, legacy=False):
    if not get_settings().is_production:
        return
    if context.is_offline_mode():
        raise RuntimeError("Production ACL migration requires an online database connection")
    apply_acl(op.get_bind(), legacy=legacy)


def upgrade():
    migrate_acl()


def downgrade():
    migrate_acl(legacy=True)
