"""Runs the real backend on a throwaway schema, so the tests cover the two together."""

import os
import secrets
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx2
import pytest

BACKEND = Path(__file__).resolve().parents[2] / "backend"
DROP_SCHEMA = """
import os
from sqlalchemy.schema import DropSchema
from app.db import get_engine
schema = os.environ["TWIGGY_DB_SCHEMA"]
assert schema.startswith("twiggy_test_")
with get_engine().begin() as connection:
    connection.execute(DropSchema(schema, cascade=True, if_exists=True))
"""


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


PORT = free_port()
os.environ["BACKEND_URL"] = f"http://127.0.0.1:{PORT}"
os.environ.pop("TABLE_NAME", None)  # sign-ins stay in memory


@pytest.fixture(scope="session", autouse=True)
def running_backend():
    env = os.environ | {
        "TWIGGY_DB_SCHEMA": f"twiggy_test_{secrets.token_hex(4)}",
        "TWIGGY_GENIE_ENABLED": "false",
        "TWIGGY_EVAL_TOKENS_ENABLED": "true",
    }
    python = [sys.executable, "-c"]
    server = None
    try:
        subprocess.run([sys.executable, "-m", "app.seed"], cwd=BACKEND, env=env, check=True)
        command = [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(PORT), "--log-level", "warning"]
        server = subprocess.Popen(command, cwd=BACKEND, env=env)
        wait_until_healthy(server)
        yield
    finally:
        if server:
            server.terminate()
            server.wait(10)
        subprocess.run([*python, DROP_SCHEMA], cwd=BACKEND, env=env, check=True)


def wait_until_healthy(server: subprocess.Popen) -> None:
    for _ in range(120):
        assert server.poll() is None, "the backend stopped"
        try:
            httpx2.get(f"{os.environ['BACKEND_URL']}/health", timeout=2)
            return
        except httpx2.TransportError:
            time.sleep(0.5)
    raise TimeoutError("the backend did not start")


@pytest.fixture(scope="session")
def token():
    """Factory: the token of a fresh user."""

    def make(diet="nonveg", allergens=(), city="Bengaluru", budget=None) -> str:
        profile = {"diet": diet, "allergens": list(allergens), "city": city, "budget": budget}
        response = httpx2.post(f"{os.environ['BACKEND_URL']}/api/eval/token", json=profile, timeout=30)
        assert response.status_code == 200, response.text
        return response.json()["token"]

    return make
