"""Runs the real server and drives it from a Playwright browser page.

Every HTTP call is made with fetch() inside the page and printed on it, so each feature
module leaves a video and a trace in tests/recordings/ showing every request and response.
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import time
from itertools import count
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
RECORDINGS = ROOT / "tests" / "recordings"
PASSWORD = "password123"
PACE_MS = 200  # pause after each logged step so the videos are watchable
_users = count(1)

FETCH = """async ([method, path, headers, body]) => {
  const r = await fetch(path, {method, headers, body});
  return {status: r.status, headers: Object.fromEntries(r.headers), body: await r.text()};
}"""
LOG = """([title, detail, ok]) => {
  const e = document.createElement('details');
  e.open = true;
  e.innerHTML = `<summary style="color:${ok ? 'green' : 'crimson'}"></summary><pre style="white-space:pre-wrap"></pre>`;
  e.querySelector('summary').textContent = title;
  e.querySelector('pre').textContent = detail;
  document.body.append(e);
  e.scrollIntoView();
}"""


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="session")
def base_url():
    port = _free_port()
    env = os.environ | {"TWIGGY_PORT": str(port)}
    server = subprocess.Popen([sys.executable, "-m", "twiggy_mcp.server"], cwd=ROOT, env=env)
    try:
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", port), timeout=0.2).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError("server did not start")
        yield f"http://127.0.0.1:{port}"
    finally:
        server.terminate()
        server.wait(timeout=10)


@pytest.fixture(scope="session")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


class Response:
    def __init__(self, raw: dict):
        self.status, self.headers, self.body = raw["status"], raw["headers"], raw["body"]
        self.ok = 200 <= self.status < 300

    def json(self):
        return json.loads(self.body)

    def text(self) -> str:
        return self.body


class Http:
    """HTTP client that runs fetch() in a browser page and logs each exchange on it."""

    def __init__(self, page):
        self.page = page

    def request(self, method: str, path: str, data=None, headers: dict | None = None) -> Response:
        headers = {"Content-Type": "application/json"} | (headers or {})
        body = data if data is None or isinstance(data, str) else json.dumps(data)
        response = Response(self.page.evaluate(FETCH, [method, path, headers, body]))
        title = f"{method} {path} {self._label(data)} -> {response.status}"
        ok = response.ok and '"isError":true' not in response.body
        self.page.evaluate(LOG, [title, f"request: {body}\nresponse: {response.body}", ok])
        self.page.wait_for_timeout(PACE_MS)
        return response

    @staticmethod
    def _label(data) -> str:
        if isinstance(data, dict) and data.get("method") == "tools/call":
            return f"[{data['params']['name']}]"
        return f"[{data['method']}]" if isinstance(data, dict) and "method" in data else ""

    def get(self, path: str, **kwargs) -> Response:
        return self.request("GET", path, **kwargs)

    def post(self, path: str, **kwargs) -> Response:
        return self.request("POST", path, **kwargs)


@pytest.fixture(scope="module")
def http(browser, base_url, request):
    """One recorded browser session per feature module."""
    feature = request.module.__name__.removeprefix("test_")
    context = browser.new_context(base_url=base_url, record_video_dir=RECORDINGS / "tmp")
    context.tracing.start(title=feature, snapshots=True)
    page = context.new_page()
    page.goto("/health")
    page.set_content(f"<body style='font:14px sans-serif'><h2>Twiggy MCP e2e: {feature}</h2></body>")
    yield Http(page)
    context.tracing.stop(path=RECORDINGS / f"{feature}.zip")
    context.close()
    page.video.save_as(RECORDINGS / f"{feature}.webm")
    shutil.rmtree(RECORDINGS / "tmp", ignore_errors=True)


@pytest.fixture(autouse=True)
def _mark_test(request):
    """Print the test name on the recording before it runs."""
    if "http" in request.fixturenames:
        request.getfixturevalue("http").page.evaluate(LOG, [f"TEST {request.node.name}", "", True])


class Mcp:
    """Minimal MCP client speaking JSON-RPC over streamable HTTP."""

    def __init__(self, http: Http, token: str | None):
        self.http = http
        self.headers = {"Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18"}
        if token:
            self.headers["Authorization"] = f"Bearer {token}"
        self._ids = count(1)

    def rpc(self, method: str, params: dict | None = None) -> Response:
        body = {"jsonrpc": "2.0", "id": next(self._ids), "method": method, "params": params or {}}
        return self.http.post("/mcp", data=body, headers=self.headers)

    def call(self, name: str, **arguments) -> dict:
        response = self.rpc("tools/call", {"name": name, "arguments": arguments})
        assert response.ok, response.text()
        return response.json()["result"]

    def ok(self, name: str, **arguments) -> dict:
        result = self.call(name, **arguments)
        assert not result["isError"], result
        return json.loads(result["content"][0]["text"])

    def error(self, name: str, **arguments) -> str:
        result = self.call(name, **arguments)
        assert result["isError"], result
        return result["content"][0]["text"]


def login(http: Http) -> str:
    username = f"user{next(_users)}"
    assert http.post("/auth/register", data={"username": username, "password": PASSWORD}).status == 201
    return http.post("/auth/login", data={"username": username, "password": PASSWORD}).json()["access_token"]


@pytest.fixture
def mcp(http):
    """An MCP client logged in as a fresh user."""
    return Mcp(http, login(http))
