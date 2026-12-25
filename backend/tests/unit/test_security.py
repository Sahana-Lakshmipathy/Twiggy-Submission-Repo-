from app.auth.security import hash_password, hash_token, new_token, verify_password


def test_password_hash_is_salted_and_verifies():
    first, second = hash_password("correct horse"), hash_password("correct horse")
    assert first != second and first.startswith("$argon2id$")
    assert verify_password("correct horse", first)
    assert not verify_password("wrong horse", first)


def test_user_without_password_never_verifies():
    assert not verify_password("", None)
    assert not verify_password("anything", None)


def test_tokens_are_unique_and_stored_as_digests():
    token = new_token()
    assert token != new_token() and len(token) >= 43
    assert token not in hash_token(token)
