"""Database engine, session dependency and declarative base.

Tables are schema-qualified through schema_translate_map instead of search_path,
because Neon's transaction pooler does not keep session settings.
"""

from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session

from app.config import get_settings


class Base(DeclarativeBase):
    pass


@lru_cache
def get_engine() -> Engine:
    settings = get_settings()
    return create_engine(
        make_url(settings.database_url.get_secret_value()).set(drivername="postgresql+psycopg2"),
        execution_options={"schema_translate_map": {None: settings.db_schema}},
        # Recycling idle connections instead of pinging before every use saves a round trip per request.
        pool_recycle=240,
        pool_use_lifo=True,
        hide_parameters=True,
    )


def get_session() -> Iterator[Session]:
    with Session(get_engine(), expire_on_commit=False) as session:
        yield session


Db = Annotated[Session, Depends(get_session)]
