"""Reapply the CP4.1.4 ACL contract to a restored production database."""

import asyncio

from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import get_settings

ACL_REVISION = "a24b01e4b901"


def reconcile(connection):
    versions = connection.scalars(text("SELECT version_num FROM public.alembic_version")).all()
    if versions != [ACL_REVISION]:
        raise RuntimeError(f"ACL reconciliation requires exactly revision {ACL_REVISION}")
    migration = ScriptDirectory.from_config(Config("alembic.ini")).get_revision(ACL_REVISION)
    migration.module.apply_acl(connection)


async def main():
    settings = get_settings()
    if not settings.is_production:
        raise RuntimeError("ACL reconciliation requires APP_ENV=production")
    engine = create_async_engine(settings.database_url, hide_parameters=True)
    try:
        async with engine.begin() as connection:
            await connection.run_sync(reconcile)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())
