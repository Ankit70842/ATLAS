import hashlib
import importlib.util
from pathlib import Path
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
    assert len(wheels) == 18
    assert not any("pytest" in name or "ruff" in name for name in wheels)
