import asyncio
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from twiggy_mcp.auth import SCOPE, Auth, AuthError


@pytest.fixture
def auth():
    a = Auth()
    a.register("asha", "password123")
    return a


def verify(auth, token):
    # Own thread and event loop: Playwright's sync API may already run a loop in this one.
    with ThreadPoolExecutor(1) as pool:
        return pool.submit(asyncio.run, auth.verify_token(token)).result()


def test_login_issues_token_that_verifies(auth):
    token = auth.login("asha", "password123")
    access = verify(auth, token.token)
    assert access.subject == "asha" and access.scopes == [SCOPE]


@pytest.mark.parametrize(
    "username, password", [("asha", "password123"), ("", "password123"), ("bad name", "password123"), ("ravi", "short")]
)
def test_register_rejects_bad_input(auth, username, password):
    with pytest.raises(AuthError):
        auth.register(username, password)


@pytest.mark.parametrize("username, password", [("asha", "wrongpass1"), ("nobody", "password123")])
def test_login_rejects_bad_credentials(auth, username, password):
    with pytest.raises(AuthError):
        auth.login(username, password)


def test_unknown_token_is_rejected(auth):
    assert verify(auth, "made-up") is None


def test_logout_revokes_token(auth):
    token = auth.login("asha", "password123").token
    auth.logout(token)
    assert verify(auth, token) is None


def test_expired_token_is_rejected():
    auth = Auth(ttl=-1)
    auth.register("asha", "password123")
    token = auth.login("asha", "password123")
    assert token.expires_at < time.time()
    assert verify(auth, token.token) is None


def test_expired_tokens_are_pruned_on_login():
    auth = Auth(ttl=-1)
    auth.register("asha", "password123")
    auth.login("asha", "password123")
    auth.login("asha", "password123")
    assert len(auth._tokens) == 1


def test_passwords_are_not_stored_in_plain_text(auth):
    assert all(b"password123" not in salt + digest for salt, digest in auth._users.values())
