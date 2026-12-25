"""Points the app at a throwaway schema before anything imports it.

xdist workers inherit the name from the main process, so one run shares one schema.
"""

import os
import secrets

from sqlalchemy.schema import DropSchema

IS_WORKER = "PYTEST_XDIST_WORKER" in os.environ
if not IS_WORKER:
    # No test may spend real model calls.
    os.environ["TWIGGY_GENIE_ENABLED"] = "false"
    os.environ["TWIGGY_DB_SCHEMA"] = f"twiggy_test_{secrets.token_hex(4)}"

import app.main  # noqa: E402, F401  registers every model, so any test file can run alone


def pytest_sessionfinish(session):
    if IS_WORKER:
        return
    from app.db import get_engine

    schema = os.environ["TWIGGY_DB_SCHEMA"]
    assert schema.startswith("twiggy_test_")
    with get_engine().begin() as connection:
        connection.execute(DropSchema(schema, cascade=True, if_exists=True))
