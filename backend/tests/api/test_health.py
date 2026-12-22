def test_health_and_docs(http):
    assert http.get("/health").json() == {"status": "ok"}
    assert "/api/eval/token" in http.get("/openapi.json").json()["paths"]


def test_cors_allows_only_known_origins(http):
    preflight = {"Access-Control-Request-Method": "GET"}
    known = http.options("/api/cart", headers=preflight | {"Origin": "http://localhost:3000"})
    unknown = http.options("/api/cart", headers=preflight | {"Origin": "https://evil.example"})
    assert known.headers["access-control-allow-origin"] == "http://localhost:3000"
    assert "access-control-allow-origin" not in unknown.headers
