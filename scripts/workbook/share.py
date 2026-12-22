"""Run the named Shero tunnel to a dedicated, authenticated loopback listener."""
import asyncio
import contextlib
import json
import os
import re
import shutil
import socket
import subprocess
import tempfile
import threading
from pathlib import Path
from uuid import UUID

import uvicorn

if __package__:
    from .server import BOOK, MAX_BODY, Workbook, respond, result
    from .team import HOME, REMOTE, Team, write_private
else:
    from server import BOOK, MAX_BODY, Workbook, respond, result
    from team import HOME, REMOTE, Team, write_private


LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"


def settings(home):
    """Read only the dedicated tunnel's identity, never the account certificate."""
    host = (home / "team-hostname.txt").read_text().strip()
    if len(host) > 253 or not re.fullmatch(rf"(?:{LABEL}\.)+[a-z]{{2,63}}", host):
        raise ValueError("Expected a single DNS hostname for the team dashboard.")
    credentials = home / "team-tunnel.json"
    if credentials.stat().st_mode & 0o077:
        raise ValueError("The tunnel credential file must be private to this Mac user.")
    identifier = str(UUID(json.loads(credentials.read_bytes())["TunnelID"]))
    return host, identifier, credentials


def ingress(host, identifier, credentials, port):
    if port == 3211 or not 1 <= port <= 65535:
        raise ValueError("The team listener needs a separate port.")
    return (
        f"tunnel: {identifier}\n"
        f"credentials-file: {json.dumps(str(credentials))}\n"
        "ingress:\n"
        f"  - hostname: {host}\n"
        f"    service: http://127.0.0.1:{port}\n"
        "  - service: http_status:404\n"
    )


def application(book, team, origin):
    async def app(scope, receive, send):
        headers = {k.decode("latin1"):v.decode("latin1") for k,v in scope["headers"]}
        body = bytearray()
        while True:
            event = await receive()
            if event["type"] == "http.disconnect":
                return
            body.extend(event.get("body", b""))
            if len(body) > MAX_BODY:
                response = result(413, {"error":"Request too large."})
                break
            if not event.get("more_body",False):
                response = await asyncio.to_thread(respond, book, team, origin, scope["method"],
                                                   scope["path"], headers, bytes(body))
                break
        status, meta, payload = response
        await send({"type":"http.response.start","status":status,
                    "headers":[(k.lower().encode(),v.encode()) for k,v in meta.items()]})
        await send({"type":"http.response.body",
                    "body":b"" if scope["method"]=="HEAD" else payload})
    return app


@contextlib.contextmanager
def tunnel(port):
    host, identifier, credentials = settings(HOME)
    binary = shutil.which("cloudflared")
    if not binary:
        raise SystemExit("Install cloudflared to share this dashboard.")
    with tempfile.TemporaryDirectory(prefix="shero-tunnel-") as scratch:
        # cloudflared also searches /etc/cloudflared even with an empty HOME.
        # Explicitly select an isolated config so no other application's routes apply.
        config = Path(scratch) / "shero.yml"
        config.write_text(ingress(host, identifier, credentials, port), encoding="utf-8")
        args = [binary, "tunnel", "--config", str(config), "--no-autoupdate", "--metrics", "127.0.0.1:0",
                "--protocol", "http2", "--loglevel", "warn", "run", identifier]
        with subprocess.Popen(args, env={"HOME":scratch,"PATH":os.defpath}, cwd=scratch,
                              stdin=subprocess.DEVNULL) as child:
            try:
                yield child, f"https://{host}"
            finally:
                child.terminate()
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    child.kill()


def main():
    os.umask(0o077)
    team = Team()
    book = Workbook(BOOK)
    book.snapshot()
    current = HOME / "team-url.txt"
    current.unlink(missing_ok=True)
    # Reserve the team socket before starting the tunnel. Port 3211 is never proxied.
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        with tunnel(listener.getsockname()[1]) as (child, origin):
            app = application(book, team, origin)
            config = uvicorn.Config(app, proxy_headers=False, lifespan="off", ws="none",
                                    access_log=False, server_header=False, limit_concurrency=24,
                                    timeout_keep_alive=5)
            server = uvicorn.Server(config)

            def watch():
                child.wait()
                # Exit together so launchd can replace both on a fresh socket.
                server.should_exit = True

            threading.Thread(target=watch,daemon=True).start()
            for name in REMOTE:
                team.invite(name,origin)
            write_private(current,origin+"\n")
            try:
                server.run(sockets=[listener])
            finally:
                current.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
