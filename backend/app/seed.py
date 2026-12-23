"""Create the schema and load the dataset: python -m app.seed

Safe to run again: it only touches TWIGGY_DB_SCHEMA, keeps users and orders, and updates the catalogue.
"""

import json

from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema

import app.main  # noqa: F401  registers every model on Base
from app.catalogue.models import Dish, Restaurant
from app.catalogue.sanitise import strip_injection
from app.config import DATA_DIR, get_settings
from app.db import Base, get_engine

BATCH = 1000


def load(name: str) -> list[dict]:
    return json.loads((DATA_DIR / f"{name}.json").read_text(encoding="utf-8"))


def create_tables() -> None:
    schema = get_settings().db_schema
    with get_engine().begin() as connection:
        connection.execute(CreateSchema(schema, if_not_exists=True))
        Base.metadata.create_all(connection)
        # create_all never alters a table, so databases from before emails get the column here.
        connection.execute(text(f'ALTER TABLE "{schema}".users ADD COLUMN IF NOT EXISTS email VARCHAR(254) UNIQUE'))


def upsert(db: Session, model: type[Base], rows: list[dict]) -> None:
    for start in range(0, len(rows), BATCH):
        statement = insert(model).values(rows[start : start + BATCH])
        updates = {column: statement.excluded[column] for column in rows[0] if column != "id"}
        db.execute(statement.on_conflict_do_update(index_elements=["id"], set_=updates))


def seed() -> dict[str, int]:
    create_tables()
    restaurants = [r | {"description": strip_injection(r["description"])} for r in load("restaurants")]
    with Session(get_engine()) as db:
        upsert(db, Restaurant, restaurants)
        upsert(db, Dish, load("dishes"))
        db.commit()
        return {m.__tablename__: db.scalar(select(func.count()).select_from(m)) for m in (Restaurant, Dish)}


if __name__ == "__main__":
    print(seed())
