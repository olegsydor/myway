"""HTTPS acceptance checks against the disposable CP2 Compose project."""
import argparse
from email import policy
from email.parser import BytesParser
from http.cookiejar import CookieJar
import json
from pathlib import Path
import re
import socket
import ssl
import subprocess
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPCookieProcessor, HTTPSHandler, Request
from uuid import uuid4

ORIGIN = "https://localhost:18443"
PASSWORD = "CP2 local account password"
RESET_PASSWORD = "CP2 local replacement password"
ACCOUNT_A = "cp2-a@example.com"
ACCOUNT_B = "cp2-b@example.com"
NODE_NAME = "CP2 graph persistence"
ANNOTATION_ID = "578bb0f9-7dce-4d67-9bb8-d301ac8d0b04"


def assert_edge_headers(headers, path, cache, hsts_age=0):
    for name, value in {
        "Strict-Transport-Security": f"max-age={hsts_age}",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Server": None,
        "Cache-Control": cache,
        "Access-Control-Allow-Origin": None,
    }.items():
        assert headers.get_all(name, []) == ([] if value is None else [value]), (path, name)


def curl_response(ca, protocol, path, status, *options, origin=ORIGIN):
    raw = subprocess.check_output([
        "curl", "--noproxy", "*", "--silent", "--show-error", "--max-time", "25",
        f"--http{protocol}", "--cacert", str(ca), "--dump-header", "-",
        *options, origin + path,
    ])
    metadata, separator, body = raw.partition(b"\r\n\r\n")
    assert separator, path
    line, _, fields = metadata.partition(b"\n")
    assert line.split()[:2] == [f"HTTP/{protocol}".encode(), str(status).encode()], (path, line)
    return BytesParser(policy=policy.HTTP).parsebytes(fields + b"\r\n\r\n"), body


def curl_headers(ca, protocol, path, status, *options, origin=ORIGIN):
    return curl_response(ca, protocol, path, status, *options, origin=origin)[0]


def api_probe(ca, protocol, path, status, *options, mime="application/json", proxied=True):
    headers, body = curl_response(ca, protocol, path, status, *options)
    assert_edge_headers(headers, path, "no-store")
    content_types = headers.get_all("Content-Type", [])
    assert [value.split(";", 1)[0] for value in content_types] == ([mime] if mime else []), path
    assert bool(headers.get_all("Via")) == proxied, path
    return (json.loads(body) if mime == "application/json" else body), headers


def check_api_matrix(ca, protocol):
    for path, status, expected in (
        ("/api", 404, {"detail": "Not Found"}),
        ("/api/unknown", 404, {"detail": "Not Found"}),
        ("/api/health", 200, {"status": "ok", "environment": "production", "database": "ok"}),
        ("/api/graph", 401, {"detail": "authentication_required"}),
    ):
        assert api_probe(ca, protocol, path, status)[0] == expected
    foreign = ("-H", "Origin: https://foreign.invalid")
    assert api_probe(ca, protocol, "/api/health", 200, *foreign)[0]["status"] == "ok"
    assert api_probe(ca, protocol, "/api/auth/login", 403, *foreign, "-d", "{}")[0] == {
        "detail": "origin_failed",
    }
    origin = ("-H", f"Origin: {ORIGIN}")
    assert api_probe(ca, protocol, "/api/auth/login", 415, *origin, "-d", "{}")[0] == {
        "detail": "json_required",
    }
    assert api_probe(ca, protocol, "/api/auth/login", 413, *origin, "-H",
                     "Content-Type: application/json", "-d", " " * 16385)[0] == {
        "detail": "request_too_large",
    }
    csrf, headers = api_probe(ca, protocol, "/api/auth/csrf", 200)
    assert csrf["csrf_token"]
    assert_cookie(headers, "csrf")
    cookies, headers = api_probe(ca, protocol, "/api/__smoke/cookies", 200)
    assert cookies == {"ok": True}
    assert [field.split(";", 1)[0] for field in headers.get_all("Set-Cookie", [])] == [
        "smoke_one=one", "smoke_two=two",
    ]
    assert api_probe(ca, protocol, "/api/__smoke/unhandled", 500, mime="text/plain")[0] == (
        b"Internal Server Error"
    )


def check_authenticated_headers(ca):
    for protocol in ("1.1", "2"):
        csrf, headers = api_probe(ca, protocol, "/api/auth/csrf", 200)
        login, headers = api_probe(
            ca, protocol, "/api/auth/login", 200, "-H", f"Origin: {ORIGIN}",
            "-H", "Content-Type: application/json", "-H", f"X-CSRF-Token: {csrf['csrf_token']}",
            "-b", assert_cookie(headers, "csrf"), "-d",
            json.dumps({"email": ACCOUNT_A, "password": RESET_PASSWORD}),
        )
        assert login["user"]["email"] == ACCOUNT_A
        cookie = ("-b", assert_cookie(headers, "session"))
        auth = (*cookie, "-H", f"X-CSRF-Token: {login['csrf_token']}")
        assert api_probe(ca, protocol, "/api/graph", 403, *cookie)[0] == {"detail": "csrf_failed"}
        graph, _ = api_probe(ca, protocol, "/api/graph", 200, *auth)
        assert any(node["label"] == NODE_NAME for node in graph["nodes"])
        layouts, _ = api_probe(ca, protocol, "/api/layouts", 200, *auth)
        layout = next(row for row in layouts if row["name"] == "CP2 layout")
        workspace, _ = api_probe(ca, protocol, f"/api/layouts/{layout['id']}", 200, *auth)
        assert workspace["positions"] and workspace["annotations"]
        assert api_probe(ca, protocol, "/api/auth/entitlements", 200, *auth)[0]["plan"] == "pro"
        assert api_probe(ca, protocol, "/api/layouts/not-an-id", 422, *auth)[0]["detail"]
        export, headers = api_probe(ca, protocol, "/api/export", 200, *auth)
        assert export["nodes"] and export["edges"]
        assert re.fullmatch(r'attachment; filename="my-way-export-\d{4}-\d{2}-\d{2}\.json"',
                            headers["Content-Disposition"])


def check_edge(ca, client):
    home, _ = client.request("/", 200)
    assets = re.findall(rb'["\'](/assets/[^"\']+\.(?:js|css))["\']', home)
    assert {asset.rsplit(b".", 1)[1] for asset in assets} == {b"js", b"css"}
    for protocol in ("1.1", "2"):
        for path in ("/", "/index.html", "/workspace/deep/path"):
            headers, body = curl_response(ca, protocol, path, 200)
            assert_edge_headers(headers, path, "no-cache")
            assert headers.get_content_type() == "text/html"
            assert body == home
            assert headers["ETag"] and headers["Last-Modified"]
            for validator in (f'If-None-Match: {headers["ETag"]}',
                              f'If-Modified-Since: {headers["Last-Modified"]}'):
                unchanged, body = curl_response(ca, protocol, path, 304, "-H", validator)
                assert_edge_headers(unchanged, path, "no-cache")
                assert unchanged["ETag"] == headers["ETag"]
                assert not body
        for asset in assets + [b"/favicon.svg"]:
            path = asset.decode()
            headers = curl_headers(ca, protocol, path, 200)
            assert_edge_headers(headers, path, None)
            assert headers.get_content_type() == {
                ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
            }[Path(path).suffix]
            assert headers["ETag"] and headers["Last-Modified"]
        check_api_matrix(ca, protocol)
    redirect = curl_headers(ca, "1.1", "/workspace/deep/path?probe=1", 308,
                            origin="http://localhost:18080")
    assert redirect["Location"] == ORIGIN + "/workspace/deep/path?probe=1"
    assert not redirect.get_all("Strict-Transport-Security")


def check_public_profile(ca, http_port, https_port, hsts_age):
    apex = "mywaygraph.com"
    www = f"www.{apex}"
    path = "/workspace/deep/path?probe=1"
    for protocol in ("1.1", "2"):
        for hostname, status, cache in ((apex, 200, "no-cache"), (www, 301, None)):
            headers, body = curl_response(
                ca, protocol, path, status, "--connect-to", f"{hostname}:443:127.0.0.1:{https_port}",
                origin=f"https://{hostname}",
            )
            assert_edge_headers(headers, path, cache, hsts_age=hsts_age)
            if hostname == www:
                assert headers.get_all("Location") == [f"https://{apex}{path}"]
            else:
                assert headers.get_content_type() == "text/html" and b'id="root"' in body
    for hostname in (apex, www):
        headers = curl_headers(ca, "1.1", path, 308, "--connect-to",
                               f"{hostname}:80:127.0.0.1:{http_port}", origin=f"http://{hostname}")
        assert headers.get_all("Location") == [f"https://{hostname}{path}"]
        assert not headers.get_all("Strict-Transport-Security")


class Client:
    def __init__(self, ca, base_url=ORIGIN):
        self.base_url = base_url
        self.csrf_token = ""
        self.opener = build_opener(
            HTTPSHandler(context=ssl.create_default_context(cafile=str(ca))),
            HTTPCookieProcessor(CookieJar()),
        )

    def request(self, path, expected, *, data=None, headers=None, method=None):
        payload = None if data is None else data if isinstance(data, bytes) else json.dumps(data).encode()
        request = Request(self.base_url + path, data=payload, method=method, headers={
            "Origin": ORIGIN,
            "X-CSRF-Token": self.csrf_token,
            "Content-Type": "application/json",
            **(headers or {}),
        })
        try:
            response = self.opener.open(request, timeout=25)
        except HTTPError as exc:
            response = exc
        with response:
            assert response.code == expected, f"{path}: expected {expected}, received {response.code}"
            body = response.read()
            if path.split("?", 1)[0] == "/api" or path.startswith("/api/"):
                assert_edge_headers(response.headers, path, "no-store")
            if body and response.headers.get_content_type() == "application/json":
                body = json.loads(body)
            return body, response.headers

    def csrf(self):
        body, headers = self.request("/api/auth/csrf", 200)
        self.csrf_token = body["csrf_token"]
        assert_cookie(headers, "csrf")

    def login(self, email, password=PASSWORD):
        body, headers = self.request("/api/auth/login", 200, data={"email": email, "password": password})
        self.csrf_token = body["csrf_token"]
        assert_cookie(headers, "session")

    def logout(self):
        self.request("/api/auth/logout", 204, data={})
        self.request("/api/auth/me", 401)
        self.csrf()


def assert_cookie(headers, name):
    cookies = [cookie for cookie in headers.get_all("Set-Cookie", [])
               if cookie.startswith(f"__Host-myway_{name}=")]
    assert len(cookies) == 1
    cookie = cookies[0]
    assert {"secure", "httponly", "path=/", "samesite=lax"} <= {
        part.strip().lower() for part in cookie.split(";")
    }
    assert "domain=" not in cookie.lower()
    return cookie.split(";", 1)[0]


def mail_token(directory, recipient, purpose):
    for path in directory.glob("*.eml"):
        message = BytesParser(policy=policy.default).parsebytes(path.read_bytes())
        if message["To"] == recipient:
            token = re.search(re.escape(f"{ORIGIN}/#{purpose}/") + r"([\w-]{32,128})", message.get_content())
            if token:
                assert message["From"].addresses[0].addr_spec == "noreply@localhost"
                return token[1]
    raise AssertionError(f"Missing local STARTTLS mail for {purpose}")


def prelaunch(client):
    home, headers = client.request("/#verify-email/" + "x" * 48, 200)
    assert b'id="root"' in home
    assert_edge_headers(headers, "/", "no-cache")
    assert client.request("/workspace/deep/path", 200)[0] == home
    assert client.request("/api/health", 200)[0] == {
        "status": "ok", "environment": "production", "database": "ok",
    }
    for path in ("/api", "/api/missing?test=1", "/api/docs", "/api/openapi.json", "/api/redoc"):
        assert client.request(path, 404)[0] == {"detail": "Not Found"}
    register = {"email": ACCOUNT_A, "password": PASSWORD, "display_name": "Account A"}
    assert client.request("/api/auth/register", 403, data=register, headers={"Origin": "https://example.com"})[0] == {
        "detail": "origin_failed",
    }
    assert client.request("/api/auth/register", 403, data=register)[0] == {"detail": "csrf_failed"}
    client.csrf()
    assert client.request("/api/auth/register", 403, data=register)[0] == {"detail": "registration_disabled"}


def invitation(client, mail):
    email = "invite-smoke@example.com"
    client.csrf()
    assert client.request("/api/auth/login", 401, data={"email": email, "password": PASSWORD})[0] == {
        "detail": "invalid_credentials",
    }
    token = mail_token(mail, email, "verify-email")
    client.request("/api/auth/email/verify", 204, data={"token": token, "password": PASSWORD})
    client.csrf()
    client.login(email)
    assert client.request("/api/graph", 200)[0]["nodes"] == []
    assert client.request("/api/layouts", 200)[0] == []
    assert client.request("/api/auth/entitlements", 200)[0]["plan"] == "free"
    assert client.request("/api/auth/register", 403, data={
        "email": email, "password": PASSWORD, "display_name": "Smoke",
    })[0] == {"detail": "registration_disabled"}
    client.logout()


def lifecycle(a, b, mail):
    for client, email in ((a, ACCOUNT_A), (b, ACCOUNT_B)):
        client.csrf()
        client.request("/api/auth/register", 202, data={
            "email": email, "password": PASSWORD, "display_name": email,
        })
        verify = mail_token(mail, email, "verify-email")
        client.request("/api/auth/email/verify", 204, data={"token": verify, "password": PASSWORD})
        client.login(email)

    a.logout()
    # The app intentionally enforces a one-minute shared mail cooldown.
    # The operator test runner expires the register cooldown before the reset phase.
    b.request("/api/auth/me", 200)
    print("STARTTLS registration, verification, secure cookies and logout passed")


def workspace(a, b, plan):
    a.csrf()
    a.login(ACCOUNT_A, RESET_PASSWORD)
    b.csrf()
    b.login(ACCOUNT_B)
    kinds, _ = a.request("/api/node-types", 200)
    relationships, _ = a.request("/api/edge-types", 200)
    person, connected_to = kinds[0], relationships[0]
    assert (person["code"], person["name"]) == ("person", "Person")
    assert (connected_to["code"], connected_to["name"]) == ("connected_to", "Connected to")
    node, _ = a.request("/api/nodes", 201, data={"display_name": NODE_NAME, "node_type_id": person["id"]})
    other, _ = a.request("/api/nodes", 201, data={"display_name": "CP2 other person", "node_type_id": person["id"]})
    edge, _ = a.request("/api/edges", 201, data={
        "source_node_id": node["id"], "target_node_id": other["id"], "edge_type_id": connected_to["id"],
    })
    a.request(f"/api/nodes/{node['id']}", 200, method="PATCH", data={"description": "ACL update"})
    a.request(f"/api/edges/{edge['id']}", 200, method="PATCH", data={"description": "ACL update"})
    a.request(f"/api/edges/{edge['id']}", 204, method="DELETE", data={})
    a.request("/api/edges", 201, data={
        "source_node_id": node["id"], "target_node_id": other["id"], "edge_type_id": connected_to["id"],
    })
    spare, _ = a.request("/api/nodes", 201, data={"display_name": "Disposable third node", "node_type_id": person["id"]})
    a.request(f"/api/nodes/{spare['id']}", 204, method="DELETE", data={})
    layout, _ = a.request("/api/layouts", 201, data={
        "name": "CP2 layout",
        "positions": [
            {"node_id": node["id"], "x": 12.5, "y": -7},
            {"node_id": other["id"], "x": 25, "y": 9},
        ],
        "annotations": [{"id": ANNOTATION_ID, "kind": "text", "x": 1, "y": 2,
                         "text": "CP2 annotation", "color": "gray", "size": "medium"}],
    })
    layout, _ = a.request(f"/api/layouts/{layout['id']}/positions", 200, method="PUT",
              headers={"X-Layout-Version": layout["updated_at"]}, data={"positions": layout["positions"]})
    a.request(f"/api/layouts/{layout['id']}/workspace", 200, method="PUT",
              headers={"X-Layout-Version": layout["updated_at"]}, data={
        "positions": layout["positions"], "annotations": layout["annotations"],
    })
    spare_layout, _ = a.request("/api/layouts", 201, data={
        "name": "Disposable layout", "positions": layout["positions"],
    })
    spare_layout, _ = a.request(f"/api/layouts/{spare_layout['id']}", 200, method="PATCH",
              headers={"X-Layout-Version": spare_layout["updated_at"]}, data={"name": "Renamed disposable layout"})
    a.request(f"/api/layouts/{spare_layout['id']}", 204, method="DELETE",
              headers={"X-Layout-Version": spare_layout["updated_at"]}, data={})
    b.request(f"/api/nodes/{node['id']}", 404)
    b.request(f"/api/layouts/{layout['id']}", 404)
    assert not b.request("/api/graph", 200)[0]["nodes"]
    assert a.request("/api/auth/entitlements", 200)[0]["plan"] == plan
    assert b.request("/api/auth/entitlements", 200)[0]["plan"] == "free"
    snapshot, headers = a.request("/api/export", 200)
    assert re.fullmatch(r'attachment; filename="my-way-export-\d{4}-\d{2}-\d{2}\.json"',
                        headers["Content-Disposition"])
    assert {record["type"] for record in snapshot["nodes"]} == {"person"}
    assert {record["type"] for record in snapshot["edges"]} == {"connected_to"}
    b.request("/api/import", 201, data=snapshot)
    b.request("/api/restore/preview", 200, data=snapshot)
    b.request("/api/restore?confirmed=true", 200, data=snapshot)
    restored, _ = b.request("/api/export", 200)
    assert {record["type"] for record in restored["nodes"]} == {"person"}
    assert {record["type"] for record in restored["edges"]} == {"connected_to"}
    invalid = json.loads(json.dumps(snapshot))
    invalid["nodes"][0]["type"] = "unsupported_acl_fixture_type"
    b.request("/api/restore?confirmed=true", 422, data=invalid)
    after, _ = b.request("/api/export", 200)
    assert {k: v for k, v in restored.items() if k != "exported_at"} == {
        k: v for k, v in after.items() if k != "exported_at"
    }
    snapshot_bytes = json.dumps(snapshot).encode()
    exact = snapshot_bytes.ljust(64 * 1024 * 1024, b" ")
    a.request("/api/restore/preview", 200, data=exact)
    # With Expect: 100-continue, Caddy rejects the advertised size before upload.
    a.request("/api/restore/preview", 413, data=b"", headers={
        "Content-Length": str(len(exact) + 1), "Expect": "100-continue",
    })
    pending, _ = b.request("/api/auth/account/deletion", 200, data={"current_password": PASSWORD})
    assert pending["deletion_due_at"]
    b.request("/api/auth/me", 401)
    b.csrf()
    b.request("/api/auth/account/deletion/cancel", 204, data={"email": ACCOUNT_B, "password": PASSWORD})
    b.login(ACCOUNT_B)
    b.request("/api/auth/account/deletion", 200, data={"current_password": PASSWORD})
    print("Workspace isolation, entitlements, import/restore, 64 MiB boundary and deletion cancellation passed")


def check_rate_limit(client, attempts):
    client.csrf()
    for index in range(attempts):
        fake_ip = f"192.0.2.{index + 10}"
        expected = 429 if index >= 10 else 401
        client.request("/api/auth/login", expected, data={
            "email": f"{uuid4().hex}@example.com", "password": "invalid",
        }, headers={
            "X-Forwarded-For": fake_ip,
            "X-Forwarded-Proto": "http",
            "Forwarded": f"for={fake_ip}",
        })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("prelaunch", "headers", "public-headers", "authenticated-headers", "invitation", "lifecycle", "reset", "workspace",
                                         "persist", "rate", "unavailable-db", "unavailable-api"))
    parser.add_argument("--ca", type=Path, required=True)
    parser.add_argument("--mail", type=Path)
    parser.add_argument("--attempts", type=int, default=1)
    parser.add_argument("--family", choices=("ipv4", "ipv6"), default="ipv4")
    parser.add_argument("--plan", choices=("free", "pro"), default="free")
    parser.add_argument("--public-ports", nargs=2, type=int, metavar=("HTTP", "HTTPS"))
    parser.add_argument("--hsts-age", type=int, choices=(0, 300, 31536000))
    args = parser.parse_args()
    if args.phase == "rate":
        resolve = socket.getaddrinfo
        family = socket.AF_INET6 if args.family == "ipv6" else socket.AF_INET

        def resolve_caddy(host, port, *rest, **kwargs):
            if host == "localhost":
                return resolve("caddy", port, family, socket.SOCK_STREAM)
            return resolve(host, port, *rest, **kwargs)

        socket.getaddrinfo = resolve_caddy
        check_rate_limit(Client(args.ca), args.attempts)
    else:
        client = Client(args.ca)
        if args.phase == "prelaunch":
            prelaunch(client)
        elif args.phase == "headers":
            check_edge(args.ca, client)
        elif args.phase == "public-headers":
            check_public_profile(args.ca, *args.public_ports, args.hsts_age)
        elif args.phase == "authenticated-headers":
            check_authenticated_headers(args.ca)
        elif args.phase in ("unavailable-db", "unavailable-api"):
            status = 503 if args.phase == "unavailable-db" else 502
            for protocol in ("1.1", "2"):
                path = "/api/health"
                if status == 503:
                    assert api_probe(args.ca, protocol, path, 503)[0] == {"status": "unavailable"}
                else:
                    assert api_probe(args.ca, protocol, path, 502, mime=None, proxied=False)[0] == b""
        elif args.phase == "lifecycle":
            lifecycle(client, Client(args.ca), args.mail)
        elif args.phase == "invitation":
            invitation(client, args.mail)
        elif args.phase == "reset":
            client.csrf()
            client.request("/api/auth/password/forgot", 202, data={"email": ACCOUNT_A})
            token = mail_token(args.mail, ACCOUNT_A, "reset-password")
            client.request("/api/auth/password/reset", 204, data={"token": token, "password": RESET_PASSWORD})
            client.request("/api/auth/password/reset", 400, data={"token": token, "password": RESET_PASSWORD})
        elif args.phase == "workspace":
            workspace(client, Client(args.ca), args.plan)
        elif args.phase == "persist":
            client.csrf()
            client.login(ACCOUNT_A, RESET_PASSWORD)
            graph, _ = client.request("/api/graph", 200)
            assert any(node["label"] == NODE_NAME for node in graph["nodes"])
            layouts, _ = client.request("/api/layouts", 200)
            layout = next(row for row in layouts if row["name"] == "CP2 layout")
            details, _ = client.request(f"/api/layouts/{layout['id']}", 200)
            assert details["positions"][0]["x"] == 12.5
            assert details["annotations"][0]["id"] == ANNOTATION_ID
    print(f"{args.phase}: OK")


if __name__ == "__main__":
    main()
