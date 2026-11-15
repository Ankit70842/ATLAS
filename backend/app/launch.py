"""Single-process local preview: readiness browser thread, foreground Uvicorn."""

import argparse
import json
import os
import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener

import uvicorn

from app.dev import parse_port


def identity(port: int) -> bool:
    try:
        with build_opener(ProxyHandler({})).open(
            f"http://127.0.0.1:{port}/api/preview", timeout=0.5
        ) as response:
            return json.load(response) == {
                "application": "ATLAS",
                "version": "0.1.0",
                "preview": True,
            }
    except (URLError, OSError, ValueError):
        return False


def configure_demo() -> None:
    # Demo is explicit and cannot inherit live credentials/provider selections.
    os.environ["ATLAS_INTELLIGENCE_FIXTURE"] = "true"
    os.environ["ATLAS_OPENSKY_ENABLED"] = "false"
    for category in ("SATELLITE", "MARITIME", "WEATHER", "SEISMIC"):
        os.environ[f"ATLAS_{category}_MODE"] = "demo"
    os.environ.pop("OPENCAGE_API_KEY", None)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ATLAS v0.1.0 Windows Local Preview")
    parser.add_argument("--port", type=parse_port, default="8001")
    parser.add_argument(
        "--live", action="store_true", help="Use explicit shell provider configuration"
    )
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args(argv)
    root = Path(__file__).resolve().parents[2]
    directory = root / "frontend" / "dist"
    if not (directory / "index.html").is_file():
        print(
            "ATLAS: Missing production frontend. Build or extract the complete release."
        )
        return 1
    if not args.live:
        configure_demo()
    url = f"http://127.0.0.1:{args.port}"
    sock = socket.socket()
    try:
        # Exclusive reservation eliminates concurrent-launch races on Windows.
        if sys.platform == "win32":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        sock.bind(("127.0.0.1", args.port))
        sock.listen(128)
    except OSError:
        sock.close()
        if identity(args.port):
            print(
                f"ATLAS is already running at {url}; use its original window to stop it."
            )
            if not args.no_browser:
                webbrowser.open(url)
            return 0
        print(
            f"ATLAS: Port {args.port} is occupied. Use --port 8002; no process was stopped."
        )
        return 1
    try:
        from app.main import app
        from app.preview import configure_preview

        configure_preview(app, directory)
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=args.port))
        done = threading.Event()

        def open_when_ready():
            deadline = time.monotonic() + 20
            while not done.wait(0.1) and time.monotonic() < deadline:
                if server.started:
                    print(f"ATLAS ready at {url}. Stop with Ctrl+C in this window.")
                    if not args.no_browser:
                        webbrowser.open(url)
                    return
            if not done.is_set():
                print("ATLAS: Startup timed out; inspect the error above.")
                server.should_exit = True

        thread = threading.Thread(target=open_when_ready, daemon=True)
        thread.start()
        try:
            server.run(sockets=[sock])
        finally:
            done.set()
            thread.join(timeout=1)
        return 0 if server.started else 1
    finally:
        sock.close()


if __name__ == "__main__":
    raise SystemExit(main())
