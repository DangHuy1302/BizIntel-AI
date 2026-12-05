from alembic import context
from sqlalchemy import create_engine

from app.db import database_url, metadata


if context.is_offline_mode():
    context.configure(url=database_url(migration=True), target_metadata=metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
else:
    with create_engine(database_url(migration=True), hide_parameters=True).connect() as connection:
        context.configure(connection=connection, target_metadata=metadata)
        with context.begin_transaction():
            context.run_migrations()
