"""Retire unused historical Connection codes without changing any map."""
from alembic import op
import sqlalchemy as sa

revision = "a26a03e4b901"
down_revision = "a26a02e4b901"
branch_labels = None
depends_on = None

ITEMS = "person place organization skill event project hobby story pet".split()
CURRENT = (
    "connected_to family met introduced_me_to met_through told_me_about inspired_me "
    "worked_at worked_on took_part_in learned studied_at lived_in located_in led_to"
).split()
OLD = "knows works_at lives_in has_skill participates_in works_on leads_to pushed shared".split()


def check(db, table, codes):
    actual = dict(db.execute(sa.text(f"SELECT code, name FROM {table}")).all())
    if actual != {code: code.replace("_", " ").capitalize() for code in codes}:
        raise RuntimeError(f"Unexpected {table} dictionary. Check codes and labels before migration.")


def upgrade():
    db = op.get_bind()
    db.execute(sa.text("LOCK TABLE node_types, edge_types, edges IN SHARE ROW EXCLUSIVE MODE"))
    check(db, "node_types", ITEMS)
    check(db, "edge_types", CURRENT + OLD)
    if db.scalar(sa.text("""
        SELECT EXISTS (SELECT FROM edges e JOIN edge_types t ON t.id=e.edge_type_id
                       WHERE t.code = ANY(:codes))
    """), {"codes": OLD}):
        raise RuntimeError("Historical Connection types are still in use. No map was changed.")
    db.execute(sa.text("DELETE FROM edge_types WHERE code = ANY(:codes)"), {"codes": OLD})
    check(db, "edge_types", CURRENT)


def downgrade():
    # Restore dictionary entries with new IDs only. No workspace data is restored.
    op.get_bind().execute(sa.text("INSERT INTO edge_types(code,name) VALUES (:code,:name)"),
                          [{"code": c, "name": c.replace("_", " ").capitalize()} for c in OLD])
