"""Serve the local Shero dashboard and process its proposal queue."""

import argparse
import gzip
import hashlib
import json
import logging
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

if __package__:
    from .reader import read_workbook
    from .team import Team, Problem, catalog
else:
    from reader import read_workbook
    from team import Team, Problem, catalog

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "resources/docs"
BOOK = DOCS / "Shero_Capabilities.xlsx"
BUILD = ROOT / ".local/workbook"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
ASSETS = {
    "/": (Path(__file__).with_name("index.html"), "text/html; charset=utf-8"),
    "/main.js": (BUILD / "main.js", "text/javascript; charset=utf-8"),
    "/view.css": (BUILD / "view.css", "text/css; charset=utf-8"),
    **{f"/{font}-latin-wght-normal.woff2": (
        BUILD / f"{font}-latin-wght-normal.woff2", "font/woff2"
    ) for font in ("dm-sans", "fraunces")},
}


class Workbook:
    """Cache only complete saves. Each response is from one version of the file."""

    def __init__(self, path):
        self.path = path
        self.lock = threading.Lock()
        self.key = None

    def signature(self):
        info = self.path.stat()
        return info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns

    def snapshot(self):
        with self.lock:
            key = self.signature()
            if self.key != key:
                raw = self.path.read_bytes()
                sheets = read_workbook(raw)
                if key != self.signature():
                    raise OSError("Workbook changed during read")
                payload = json.dumps({
                    "saved": key[2] // 1_000_000,
                    "sheets": sheets,
                }, allow_nan=False, separators=(",", ":")).encode()
                self.data = (f'"{hashlib.sha256(payload).hexdigest()}"',
                             raw, payload, gzip.compress(payload, compresslevel=3))
                self.key = key
            return self.data


MAX_BODY = 24_576
SECURITY = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; "
                               "object-src 'none'; base-uri 'none'; form-action 'none'",
}


def result(code, payload, mime="application/json", **headers):
    if not isinstance(payload, bytes):
        payload = json.dumps(payload).encode()
    return code, {"Content-Type": mime, **SECURITY, **headers}, payload


def respond(book, team, origin, method, path, headers, body):
    """Same policy for both listeners. The tunnel never connects to the local listener."""
    shared = origin.startswith("https://")
    read = method in ("GET", "HEAD")
    if not origin or headers.get("host", "").lower() != urlsplit(origin).netloc:
        return result(403, {"error": "Invalid host."})
    if shared and headers.get("x-forwarded-proto") != "https":
        return result(403, {"error": "Use the HTTPS team address."})
    if path in ASSETS and read:
        file, mime = ASSETS[path]
        return result(200, file.read_bytes(), mime)
    cookie_name = "__Host-shero-team" if shared else "shero-caglar"
    token = ""
    for part in headers.get("cookie", "").split(";"):
        name, _, val = part.strip().partition("=")
        if name == cookie_name:
            token = val
    try:
        if not read:
            if not team or method != "POST":
                return result(501, {"error": "Unsupported method."})
            if (headers.get("origin") != origin or headers.get("x-shero") != "1"
                    or headers.get("content-type", "").split(";")[0].strip() != "application/json"):
                raise Problem(403, "Submit from this dashboard.")
            if len(body) > MAX_BODY:
                raise Problem(413, "Request too large.")
            data = json.loads(body.decode("utf-8"))
            if not isinstance(data, dict):
                raise Problem(400, "Invalid request.")
            if path in ("/api/activate", "/api/login", "/api/logout"):
                if path == "/api/logout":
                    team.logout(token, origin)
                    session, ttl = "", 0
                else:
                    session, ttl = team.sign_in(data, origin, shared, path == "/api/activate")
                cookie = f"{cookie_name}={session}; Max-Age={ttl}; HttpOnly; Path=/; SameSite=Strict"
                if shared:
                    cookie += "; Secure"
                return result(200, {"ok": True}, **{"Set-Cookie": cookie})
            user = team.session(token, origin)
            if not user:
                raise Problem(401, "Sign in before submitting.")
            if headers.get("x-shero-actor") != user:
                raise Problem(409, "Sign-in changed. Refresh this page before posting.")
            if path in ("/api/proposals", "/api/comments"):
                targets, inventory = catalog(json.loads(book.snapshot()[2])["sheets"])
                team.add(user, data, targets, path == "/api/proposals", inventory)
                return result(201, {"ok": True})
            return result(404, {"error": "Not found."})
        if path == "/api/team" and team:
            return result(200, team.feed(team.session(token, origin), shared))
        if path not in {"/api/workbook", f"/{BOOK.name}"}:
            return result(404, {"error": "Not found."})
        if shared and (not team or not team.session(token, origin)):
            raise Problem(401, "Sign in to view the workbook.")
        tag, raw, payload, compressed = book.snapshot()
        if path == f"/{BOOK.name}":
            return result(200, raw, XLSX, **{
                "Content-Disposition": f'attachment; filename="{BOOK.name}"'
            })
        meta = {"ETag": tag, "Vary": "Accept-Encoding"}
        if headers.get("if-none-match") == tag:
            return result(304, b"", **meta)
        if "gzip" in headers.get("accept-encoding", ""):
            meta["Content-Encoding"] = "gzip"
            payload = compressed
        return result(200, payload, **meta)
    except Problem as exc:
        return result(exc.status, {"error": str(exc)})
    except (json.JSONDecodeError, UnicodeError, RecursionError):
        return result(400, {"error": "Invalid request."})
    except Exception as exc:
        logging.error("Waiting for a readable workbook or team store (%s)",type(exc).__name__)
        return result(503, {"error": "Please try again after the current save."})


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def log_message(self, *_):
        # Never put query strings, cookies or user data in the logs.
        pass

    def do_GET(self):
        port = self.server.server_port
        headers = {k.lower(): v for k, v in self.headers.items()}
        host = headers.get("host", "").lower()
        origin = f"http://{host}" if host in (f"localhost:{port}",f"127.0.0.1:{port}") else ""
        try:
            length = int(headers.get("content-length", 0))
            if not 0 <= length <= MAX_BODY:
                raise ValueError
            body = self.rfile.read(length) if self.command == "POST" else b""
            code, meta, payload = respond(self.server.book, getattr(self.server,"team",None),
                origin, self.command, urlsplit(self.path).path, headers, body)
        except ValueError:
            code, meta, payload = result(400, {"error": "Invalid request."})
        self.send_response(code)
        for key, value in meta.items():
            self.send_header(key, value)
        if code != 304:
            self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        if self.command != "HEAD" and payload:
            self.wfile.write(payload)

    do_POST = do_HEAD = do_GET


def worker(team, book, stopping):
    while not stopping.is_set():
        try:
            if __package__:
                from .astra import evaluate
                from .publish import publish
            else:
                from astra import evaluate
                from publish import publish
            # Drain approved work on startup and immediately after each review.
            # The team HTTPS listener never runs the writer or the reviewer.
            if team.publish_one(book, publish) or team.review_one(book, evaluate):
                continue
        except Exception as exc:
            logging.warning("Review worker waiting (%s)", type(exc).__name__)
        stopping.wait(10)


def serve(port, workbook=BOOK):
    if any(not path.exists() for path, _ in ASSETS.values()):
        raise SystemExit("Run pnpm build:workbook before starting the server.")
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.book = Workbook(workbook)
        if workbook == BOOK:
            if __package__:
                from .notify import notification_worker
            else:
                from notify import notification_worker
            server.team = Team()
            server.team.invite("Caglar", f"http://localhost:{server.server_port}")
            stop = threading.Event()
            threading.Thread(target=worker, args=(server.team, server.book, stop), daemon=True).start()
            threading.Thread(target=notification_worker, args=(server.team, stop), daemon=True).start()
        print(f"Shero workbook at http://localhost:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            if workbook == BOOK:
                stop.set()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=3211)
    serve(parser.parse_args().port)
