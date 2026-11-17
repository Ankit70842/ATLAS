from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.launch import configure_demo, identity, main
from app.preview import configure_preview


@pytest.fixture(autouse=True)
def isolate_launcher_environment(tmp_path, monkeypatch):
    import os

    with patch.dict(os.environ):
        monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "user-profile"))
        yield


@pytest.fixture
def preview(tmp_path):
    (tmp_path / "index.html").write_text("<html>ATLAS</html>")
    for folder in ("assets", "cesium"):
        (tmp_path / folder).mkdir()
        (tmp_path / folder / "test.js").write_text("/* fixture */")
    app = FastAPI()
    configure_preview(app, tmp_path)
    with TestClient(app, base_url="http://127.0.0.1:8001") as client:
        yield client


def test_spa_aliases_and_worker_assets(preview):
    assert preview.get("/investigation").text == "<html>ATLAS</html>"
    assert preview.get("/api/health").json() == {"status": "ok"}
    assert preview.get("/cesium/test.js").status_code == 200
    assert preview.get("/assets/test.js").headers["cache-control"].endswith("immutable")
    assert preview.get("/").headers["cache-control"] == "no-cache"
    assert preview.get("/").headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize(
    "path",
    [
        "/missing.js",
        "/cesium/missing.js",
        "/assets/missing.js",
        "/api/v1/unknown",
        "/.env",
        "/%2e%2e/secret.txt",
        "/cesium/%2e%2e/%2e%2e/secret.txt",
    ],
)
def test_missing_or_private_files_never_receive_spa(preview, path):
    assert preview.get(path).status_code == 404


def test_loopback_boundary(preview):
    assert preview.get("/", headers={"host": "attacker.example"}).status_code == 400
    assert (
        preview.post(
            "/api/v1/anything", headers={"origin": "https://evil.example"}
        ).status_code
        == 403
    )
    assert (
        preview.get("/", headers={"origin": "http://127.0.0.1:8001"}).status_code == 200
    )
    assert "access-control-allow-origin" not in preview.get("/").headers


def test_symlink_cannot_escape(tmp_path):
    root = tmp_path / "dist"
    root.mkdir()
    (root / "index.html").write_text("ATLAS")
    for folder in ("assets", "cesium"):
        (root / folder).mkdir()
    secret = tmp_path / "secret.txt"
    secret.write_text("private")
    try:
        (root / "leak.txt").symlink_to(secret)
    except OSError:
        pytest.skip("Windows symlink privilege unavailable")
    app = FastAPI()
    configure_preview(app, root)
    assert (
        TestClient(app, base_url="http://localhost").get("/leak.txt").status_code == 404
    )


def test_missing_frontend_fails_early(tmp_path):
    with pytest.raises(ValueError, match="missing index"):
        configure_preview(FastAPI(), tmp_path)
    with patch("app.launch.Path.is_file", return_value=False):
        assert main(["--no-browser"]) == 1


def test_demo_overrides_live_without_leaking_credentials(monkeypatch):
    monkeypatch.setenv("ATLAS_WEATHER_MODE", "live")
    monkeypatch.setenv("OPENCAGE_API_KEY", "fixture-only")
    monkeypatch.setenv("ATLAS_OPENSKY_ENABLED", "true")
    import os

    with patch.dict(os.environ):
        configure_demo()
        assert os.environ["ATLAS_WEATHER_MODE"] == "demo"
        assert os.environ["ATLAS_OPENSKY_ENABLED"] == "false"
        assert "OPENCAGE_API_KEY" not in os.environ


def test_port_conflict_and_duplicate_detection(capsys):
    import socket

    with (
        patch("app.launch.Path.is_file", return_value=True),
        socket.socket() as occupied,
    ):
        occupied.bind(("127.0.0.1", 0))
        occupied.listen()
        port = occupied.getsockname()[1]
        with patch("app.launch.identity", return_value=False):
            assert main(["--port", str(port), "--no-browser"]) == 1
        assert "occupied" in capsys.readouterr().out
        with patch("app.launch.identity", return_value=True):
            assert main(["--port", str(port), "--no-browser"]) == 0
        assert "already running" in capsys.readouterr().out


def test_identity_does_not_accept_another_service():
    with patch("app.launch.build_opener") as opener:
        opener.return_value.open.return_value.__enter__.return_value.read.return_value = b'{"status":"ok"}'
        assert not identity(8001)


def test_browser_waits_for_server_readiness_and_failure_releases_port():
    import socket
    import time

    with socket.socket() as reservation:
        reservation.bind(("127.0.0.1", 0))
        port = reservation.getsockname()[1]

    class ReadyServer:
        started = False

        def __init__(self, config):
            pass

        def run(self, sockets):
            assert browser.call_count == 0
            self.started = True
            time.sleep(0.25)

    with (
        patch("app.launch.Path.is_file", return_value=True),
        patch("app.preview.configure_preview"),
        patch("app.launch.uvicorn.Server", ReadyServer),
        patch("app.launch.webbrowser.open") as browser,
    ):
        assert main(["--port", str(port)]) == 0
        browser.assert_called_once_with(f"http://127.0.0.1:{port}")

    with (
        patch("app.launch.Path.is_file", return_value=True),
        patch(
            "app.preview.configure_preview", side_effect=ValueError("fixture failure")
        ),
        pytest.raises(ValueError, match="fixture failure"),
    ):
        main(["--port", str(port), "--no-browser"])
    with socket.socket() as freed:
        freed.bind(("127.0.0.1", port))


@pytest.mark.parametrize("port", ["0", "65536", "invalid"])
def test_invalid_ports(port):
    with pytest.raises(SystemExit) as error:
        main(["--port", port])
    assert error.value.code == 2
