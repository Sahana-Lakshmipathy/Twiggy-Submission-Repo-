# Auth

Sign up, log in, log out, and the token check behind every private route.

| Route | Input | Output |
| --- | --- | --- |
| `POST /api/auth/signup` | `username` (3-32 letters, digits, `_`), `password` (8-128), `profile` | 201 `access_token`, `token_type`, `expires_at` |
| `POST /api/auth/login` | `username`, `password` | 200, same as signup |
| `POST /api/auth/logout` | bearer token | 204 |
| `POST /api/eval/token` | `diet`, `allergens`, `city`, `budget` | 200 `{"token": "..."}` for a fresh user |

## Business logic

- Passwords are hashed with Argon2id. An unknown username is checked against a dummy hash, so it takes as long
  as a wrong password and returns the same error.
- Tokens are random and opaque. The database holds only their SHA-256 digest and an expiry (24 hours).
- Logging out deletes that one token. Logging in clears the user's expired ones.
- Signing up creates the user, profile, cart and first token in one transaction.
- Evaluation users have no password, so nobody can log in as them. `TWIGGY_EVAL_TOKENS_ENABLED=false` turns the
  route off.
- Per address and minute: 10 logins, 10 signups, 120 evaluation tokens. Counts live in memory, so they are per process.
- `CurrentProfile` in `dependencies.py` turns a token into the user's profile. Services never take a user id from a request.

## Errors

`401 invalid_credentials`, `401 unauthenticated`, `409 username_taken`, `429 rate_limited`
