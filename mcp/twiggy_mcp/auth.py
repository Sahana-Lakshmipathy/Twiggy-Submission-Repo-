"""In-memory user accounts and bearer tokens for the MCP endpoint."""

import hashlib
import hmac
import secrets
import time

from mcp.server.auth.provider import AccessToken

TOKEN_TTL_SECONDS = 3600
SCOPE = "twiggy"


class AuthError(Exception):
    pass


def _hash(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)


# Unknown users are checked against this so login takes the same time either way.
_DUMMY = (bytes(16), _hash("", bytes(16)))


class Auth:
    """Registers users, issues tokens on login and verifies them (MCP TokenVerifier)."""

    def __init__(self, ttl: int = TOKEN_TTL_SECONDS):
        self.ttl = ttl
        self._users: dict[str, tuple[bytes, bytes]] = {}
        self._tokens: dict[str, AccessToken] = {}

    def register(self, username: str, password: str) -> None:
        if not username.isalnum() or len(username) > 32:
            raise AuthError("Username must be 1-32 letters or digits")
        if len(password) < 8:
            raise AuthError("Password must be at least 8 characters")
        if username in self._users:
            raise AuthError("Username already taken")
        salt = secrets.token_bytes(16)
        self._users[username] = (salt, _hash(password, salt))

    def login(self, username: str, password: str) -> AccessToken:
        salt, stored = self._users.get(username, _DUMMY)
        if not hmac.compare_digest(stored, _hash(password, salt)) or username not in self._users:
            raise AuthError("Invalid username or password")
        now = time.time()
        self._tokens = {t: a for t, a in self._tokens.items() if a.expires_at > now}
        token = AccessToken(
            token=secrets.token_urlsafe(32),
            client_id=username,
            subject=username,
            scopes=[SCOPE],
            expires_at=int(now) + self.ttl,
        )
        self._tokens[token.token] = token
        return token

    def logout(self, token: str) -> None:
        self._tokens.pop(token, None)

    async def verify_token(self, token: str) -> AccessToken | None:
        access = self._tokens.get(token)
        if access and access.expires_at <= time.time():
            del self._tokens[token]
            return None
        return access
