import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import get_settings
from app.core.database import get_db_session
from app.main import app


@pytest.mark.asyncio
async def test_direct_api_headers_cover_handled_and_unhandled_errors(monkeypatch):
    async def broken_database():
        raise RuntimeError("synthetic unhandled failure")

    monkeypatch.setitem(app.dependency_overrides, get_db_session, broken_database)
    transport = ASGITransport(app=app, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        origin = {"Origin": get_settings().public_origin}
        for method, path, status, body, options in (
            ("GET", "/missing", 404, '{"detail":"Not Found"}', {}),
            ("POST", "/auth/login", 403, '{"detail":"origin_failed"}', {}),
            ("POST", "/auth/login", 415, '{"detail":"json_required"}', {"headers": origin}),
            ("POST", "/auth/login", 413, '{"detail":"request_too_large"}', {
                "headers": {**origin, "Content-Type": "application/json"},
                "content": b" " * 16385,
            }),
            ("GET", "/health", 500, "Internal Server Error", {}),
        ):
            response = await client.request(method, path, **options)
            assert response.status_code == status
            assert response.text == body
            assert response.headers.get_list("Cache-Control") == ["no-store"]
            assert response.headers.get_list("Referrer-Policy") == ["no-referrer"]
            assert response.headers.get_list("X-Content-Type-Options") == ["nosniff"]
            assert "Strict-Transport-Security" not in response.headers
