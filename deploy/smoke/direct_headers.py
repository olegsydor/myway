"""Check the live production-mode API from its disposable container."""

from urllib.error import HTTPError
from urllib.request import Request, urlopen

for method, path, status, mime, body in (
    ("GET", "/health", 200, "application/json", b'"environment":"production"'),
    ("GET", "/unknown", 404, "application/json", b'"detail":"Not Found"'),
    ("POST", "/auth/login", 403, "application/json", b'"detail":"origin_failed"'),
    ("GET", "/__smoke/unhandled", 500, "text/plain", b"Internal Server Error"),
):
    try:
        response = urlopen(Request(f"http://127.0.0.1:8000{path}", method=method), timeout=10)
    except HTTPError as error:
        response = error
    with response:
        assert response.status == status and response.headers.get_content_type() == mime, path
        assert body in response.read(), path
        assert response.headers.get_all("Cache-Control") == ["no-store"], path
        assert response.headers.get_all("Referrer-Policy") == ["no-referrer"], path
        assert response.headers.get_all("X-Content-Type-Options") == ["nosniff"], path
        assert not response.headers.get_all("Strict-Transport-Security"), path
print("Direct production API security headers passed")
