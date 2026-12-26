# Auth

Sign up, log in, log out, and the token check behind every private route.

| Route | Input | Output |
| --- | --- | --- |
| `POST /api/auth/signup` | `username` (3-32 letters, digits, `_`), `email`, `password` (8-128) | 201 `access_token`, `token_type`, `expires_at` |
| `POST /api/auth/login` | `username`, `password` | 200, same as signup |
| `POST /api/auth/logout` | bearer token | 204 |
| `POST /api/eval/token` | `diet`, `allergens`, `city`, `budget` | 200 `{"token": "..."}` for a fresh user |

## Business logic

- Passwords are hashed with Argon2id. An unknown username is checked against a dummy hash, so it takes as long
  as a wrong password and returns the same error.
- Tokens are random and opaque. The database holds only their SHA-256 digest and an expiry (24 hours).
- Logging out deletes that one token. Logging in clears the user's expired ones.
- Signing up creates the user, cart and first token in one transaction. The profile comes next, through
  `PUT /api/profile`. Until then every other private route answers `409 profile_needed`, so nobody can be served food
  before their diet and allergies are known.
- Emails are checked for form and stored in lower case. They are not verified by sending a message.
- Evaluation users have no password, so nobody can log in as them. `TWIGGY_EVAL_TOKENS_ENABLED=false` turns the
  route off.
- Per address and minute: 10 logins, 10 signups, 120 evaluation tokens. Counts are kept in Postgres, so every server shares them.
- `CurrentProfile` in `dependencies.py` turns a token into the user's profile. Services never take a user id from a request.

## Errors

`401 invalid_credentials`, `401 unauthenticated`, `409 username_taken`, `409 email_taken`, `409 profile_needed`,
`429 rate_limited`
