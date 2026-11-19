import hashlib
import importlib.util
import json
import os
import re
import socket
import subprocess
import sys
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import ProxyHandler, build_opener
from zipfile import ZipFile

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/package-preview.py"
spec = importlib.util.spec_from_file_location("package_preview", SCRIPT)
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


def test_deterministic_zip_and_safe_members(tmp_path):
    files = {"frontend/dist/index.html": b"ATLAS", "backend/app/main.py": b"# API"}
    first, second = tmp_path / "first.zip", tmp_path / "second.zip"
    package.write_zip(files, first)
    package.write_zip(files, second)
    assert first.read_bytes() == second.read_bytes()
    with ZipFile(first) as archive:
        assert archive.testzip() is None
        assert len(archive.namelist()) == 2
        assert all(name.startswith(package.NAME + "/") for name in archive.namelist())


def test_release_allowlist_and_manifest():
    # Verify actual prepared release assets when available, without requiring npm
    # installs/builds or network calls in backend-only CI.
    root = SCRIPT.parents[1]
    if not (root / "frontend/dist/index.html").exists() or not list(
        (root / "dist/wheelhouse").glob("*.whl")
    ):
        pytest.skip("Build/wheelhouse not prepared in backend-only environment")
    files = package.collect_files(root)
    assert "README.md" in files
    assert "backend/app/intelligence/satellite-demo.json" in files
    forbidden = (
        "node_modules/",
        "__pycache__",
        ".git/",
        ".venv/",
        ".tools/",
        ".satellite-cache",
    )
    assert not any(any(value in name for value in forbidden) for name in files)
    assert not any(name.endswith((".map", ".pyc")) for name in files)
    assert ".env" not in files
    for line in files["MANIFEST.sha256"].decode().splitlines():
        digest, name = line.split("  ", 1)
        assert hashlib.sha256(files[name]).hexdigest() == digest
    wheels = [name for name in files if name.startswith("wheelhouse/")]
    assert len(wheels) == 19
    assert not any("pytest" in name or "ruff" in name for name in wheels)


@pytest.mark.parametrize("missing", package.REQUIRED_RELEASE_FILES)
def test_packaging_rejects_missing_launcher_dependencies(missing):
    files = dict.fromkeys(package.REQUIRED_RELEASE_FILES, b"fixture")
    del files[missing]
    with pytest.raises(ValueError, match=re.escape(missing)):
        package.validate_release(files)


def test_windows_extracted_release_setup_start_and_shutdown(tmp_path):
    """Opt-in native regression: install actual ZIP wheels, never contact PyPI."""
    artifact = os.environ.get("ATLAS_TEST_RELEASE_ZIP")
    if sys.platform != "win32" or not artifact:
        pytest.skip(
            "Requires Windows and ATLAS_TEST_RELEASE_ZIP pointing to a built ZIP"
        )
    assert sys.version_info[:2] == (3, 12)
    assert not tmp_path.resolve().is_relative_to(SCRIPT.parents[1].resolve())
    with ZipFile(artifact) as archive:
        assert archive.testzip() is None
        files = {
            name.removeprefix(package.NAME + "/"): archive.read(name)
            for name in archive.namelist()
        }
        package.validate_release(files)
        for name in ("Setup ATLAS.cmd", "Start ATLAS.cmd"):
            assert b"\n" not in files[name].replace(b"\r\n", b"")
        for line in files["MANIFEST.sha256"].decode().splitlines():
            digest, name = line.split("  ", 1)
            assert hashlib.sha256(files[name]).hexdigest() == digest
        archive.extractall(tmp_path / "fresh extraction with spaces")
    root = tmp_path / "fresh extraction with spaces" / package.NAME
    caller = tmp_path / "unrelated working directory"
    caller.mkdir()
    # Decoy files expose accidental resolution against the caller's directory.
    (caller / "backend").mkdir()
    (caller / "backend/requirements-preview.txt").write_text(
        "invalid-caller-package==0"
    )
    (caller / "wheelhouse").mkdir()
    env = dict(os.environ, ATLAS_PYTHON=str(Path(sys.base_prefix) / "python.exe"))
    setup = subprocess.run(
        ["cmd.exe", "/d", "/c", "call", str(root / "Setup ATLAS.cmd")],
        cwd=caller,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        timeout=120,
    )
    (tmp_path / "setup.log").write_text(setup.stdout)
    assert setup.returncode == 0, setup.stdout
    assert "Successfully installed" in setup.stdout
    assert "Downloading" not in setup.stdout and "https://" not in setup.stdout
    assert str(root / "wheelhouse").lower() in setup.stdout.lower()
    runtime = root / "backend/.venv/Scripts/python.exe"
    assert runtime.is_file() and not (caller / "backend/.venv").exists()
    subprocess.run([str(runtime), "-m", "pip", "check"], cwd=caller, check=True)
    with socket.socket() as reservation:
        reservation.bind(("127.0.0.1", 0))
        port = reservation.getsockname()[1]
    startup = subprocess.STARTUPINFO()
    startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startup.wShowWindow = subprocess.SW_HIDE
    log = tmp_path / "startup.log"
    opener = build_opener(ProxyHandler({}))
    with log.open("w") as output:
        process = subprocess.Popen(
            [
                "cmd.exe",
                "/d",
                "/c",
                "call",
                str(root / "Start ATLAS.cmd"),
                "--port",
                str(port),
                "--no-browser",
            ],
            cwd=caller,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=output,
            stderr=subprocess.STDOUT,
            startupinfo=startup,
            creationflags=subprocess.CREATE_NEW_CONSOLE
            | subprocess.CREATE_NEW_PROCESS_GROUP,
        )
        try:
            deadline = time.monotonic() + 20
            while True:
                try:
                    with opener.open(
                        f"http://127.0.0.1:{port}/api/health", timeout=1
                    ) as response:
                        assert json.load(response) == {"status": "ok"}
                    break
                except (URLError, OSError):
                    assert time.monotonic() < deadline, log.read_text()
                    time.sleep(0.1)
            with opener.open(f"http://127.0.0.1:{port}") as response:
                html = response.read().decode()
            assert '<div id="root">' in html
            asset = re.search(r'src="(/assets/[^\"]+\.js)"', html).group(1)
            for path in (
                asset,
                "/cesium/Assets/Textures/NaturalEarthII/0/0/0.jpg",
                "/imagery/blue-marble.png",
            ):
                with opener.open(f"http://127.0.0.1:{port}{path}") as response:
                    assert response.status == 200 and len(response.read()) > 1000
            with opener.open(f"http://127.0.0.1:{port}/openapi.json") as response:
                assert not any(
                    "maritime" in path for path in json.load(response)["paths"]
                )
            for endpoint, count in (("catalog/airports", None), ("cameras", 22)):
                with opener.open(
                    f"http://127.0.0.1:{port}/api/v1/global/{endpoint}"
                ) as response:
                    snapshot = json.load(response)
                    assert snapshot["items"]
                    if count is not None:
                        assert len(snapshot["items"]) == count
            with opener.open(
                f"http://127.0.0.1:{port}/api/v1/global/hazards"
            ) as response:
                assert json.load(response)["items"] == []
            with pytest.raises(HTTPError) as retired:
                opener.open(
                    f"http://127.0.0.1:{port}/api/v1/intelligence/maritime/objects"
                )
            assert retired.value.code == 404
        finally:
            # Signal only this owned console group. The helper attaches to it so
            # GenerateConsoleCtrlEvent can deliver Ctrl+Break on native Windows.
            helper = (
                "import ctypes,sys; k=ctypes.windll.kernel32; k.FreeConsole(); "
                "assert k.AttachConsole(int(sys.argv[1])); "
                "assert k.GenerateConsoleCtrlEvent(1,int(sys.argv[1]))"
            )
            subprocess.run([sys.executable, "-c", helper, str(process.pid)], check=True)
            try:
                process.wait(timeout=15)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=5)
                pytest.fail(f"Launcher failed to shut down: {log.read_text()}")
    text = log.read_text()
    deadline = time.monotonic() + 10
    while "Finished server process" not in text and time.monotonic() < deadline:
        time.sleep(0.1)
        text = log.read_text()
    assert "Application shutdown complete" in text and "Finished server process" in text
    with socket.socket() as freed:
        freed.bind(("127.0.0.1", port))
    print(f"Verified native extracted release: {root}; logs: {tmp_path}")
