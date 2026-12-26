"""Add CP2 vocabulary without reinterpreting historical connections."""
from alembic import op

revision = "a26a01e4b901"
down_revision = "a24b01e4b901"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Manual dictionary inserts may have bypassed the serial sequence.
    for table in ("node_types", "edge_types"):
        op.execute(f"LOCK TABLE {table} IN SHARE ROW EXCLUSIVE MODE")
        op.execute(f"""
            SELECT setval(pg_get_serial_sequence('{table}', 'id'), max(id))
            FROM {table}
            HAVING max(id) > pg_sequence_last_value(pg_get_serial_sequence('{table}', 'id')::regclass)
        """)
    op.execute("INSERT INTO node_types(code, name) VALUES ('pet', 'Pet') ON CONFLICT (code) DO NOTHING")
    op.execute("""
        INSERT INTO edge_types(code, name) VALUES
        ('connected_to', 'Connected to'), ('met', 'Met'),
        ('introduced_me_to', 'Introduced me to'), ('met_through', 'Met through'),
        ('told_me_about', 'Told me about'), ('inspired_me', 'Inspired me'),
        ('worked_at', 'Worked at'), ('worked_on', 'Worked on'),
        ('took_part_in', 'Took part in'), ('learned', 'Learned'),
        ('studied_at', 'Studied at'), ('lived_in', 'Lived in'), ('led_to', 'Led to')
        ON CONFLICT (code) DO NOTHING
    """)


def downgrade() -> None:
    # Entries can predate this migration or already have references.
    pass
