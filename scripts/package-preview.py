"""Build an allowlisted, deterministic ZIP; never copy the repository wholesale."""

import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
NAME = "ATLAS-v0.2.0-Windows-Local-Preview"
REQUIRED_RELEASE_FILES = (
    "RELEASE-SOURCE-STATE.json",
    "docs/STEP23-REVIEW.md",
    "backend/app/api/global_layers.py",
    "backend/app/global_layers/service.py",
    "backend/app/global_layers/catalog.json",
    "docs/GLOBAL-LAYERS.md",
    "Setup ATLAS.cmd",
    "Start ATLAS.cmd",
    "backend/requirements-preview.txt",
    "backend/app/__init__.py",
    "backend/app/launch.py",
    "backend/app/main.py",
    "backend/app/preview.py",
    "backend/app/dev.py",
    "backend/app/local_ion.py",
    "backend/app/local_access.py",
    "backend/app/api/local_ion.py",
    "backend/app/intelligence/satellite-demo.json",
    "backend/app/api/library.py",
    "backend/app/library/__init__.py",
    "backend/app/library/models.py",
    "backend/app/library/store.py",
    "backend/app/intelligence/aircraft_regions.py",
    "backend/app/intelligence/aircraft_quota.py",
    "backend/app/intelligence/adsblol.py",
    "frontend/dist/index.html",
    "frontend/dist/imagery/blue-marble.png",
    "frontend/dist/cesium/LICENSE.md",
    "frontend/dist/cesium/ThirdParty.json",
)


def validate_release(files: dict[str, bytes]) -> None:
    missing = [name for name in REQUIRED_RELEASE_FILES if name not in files]
    if missing:
        raise ValueError(f"Release is missing required files: {', '.join(missing)}")
    for prefix in (
        "frontend/dist/assets/",
        "frontend/dist/cesium/Workers/",
        "frontend/dist/cesium/Assets/Textures/NaturalEarthII/",
        "wheelhouse/",
    ):
        if not any(name.startswith(prefix) for name in files):
            raise ValueError(f"Release is missing {prefix}")


def release_source_state(root: Path) -> bytes:
    """Hash build inputs and disclose preserved pre-existing work, never secrets."""
    inputs = {}
    for folder in ("frontend/src", "frontend/config", "backend/app"):
        for path in sorted((root / folder).rglob("*")):
            if path.is_file() and path.suffix in (
                ".ts",
                ".tsx",
                ".css",
                ".py",
                ".json",
            ):
                inputs[path.relative_to(root).as_posix()] = hashlib.sha256(
                    path.read_bytes()
                ).hexdigest()
    for pattern in (
        "frontend/package*.json",
        "frontend/tsconfig*.json",
        "frontend/vite.config.ts",
        "frontend/index.html",
        "backend/requirements*.txt",
        "scripts/package-preview.py",
        "*ATLAS.cmd",
    ):
        for path in sorted(root.glob(pattern)):
            inputs[path.relative_to(root).as_posix()] = hashlib.sha256(
                path.read_bytes()
            ).hexdigest()
    try:
        head = subprocess.check_output(
            [
                "git",
                "-c",
                "safe.directory=" + root.as_posix(),
                "-C",
                str(root),
                "rev-parse",
                "HEAD",
            ],
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
    except (OSError, subprocess.CalledProcessError) as error:
        raise ValueError("Cannot identify release source Git HEAD") from error
    audit = json.loads((root / "docs/STEP23-AUDIT.json").read_text("utf-8"))
    preserved = []
    for entry in audit["dirty"]:
        path = root / entry["path"]
        current = (
            hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
        )
        preserved.append(
            {
                "path": entry["path"],
                "initial_sha256": entry["sha256"],
                "current_sha256": current,
                "integrated_step23_edits": current != entry["sha256"],
            }
        )
    return json.dumps(
        {
            "git_head": head,
            "source_inputs": inputs,
            "initial_audit_head": audit["head"],
            "preserved_preexisting_work": preserved,
            "policy": "Working-tree release including explicitly audited Step 22 work; not a clean-HEAD-only build. No credentials or local databases are release inputs.",
        },
        indent=2,
    ).encode()


def collect_files(root: Path) -> dict[str, bytes]:
    files: dict[str, bytes] = {}
    for folder in ("frontend/dist", "backend/app", "dist/wheelhouse"):
        for path in sorted((root / folder).rglob("*")):
            if not path.is_file() or "__pycache__" in path.parts:
                continue
            if folder == "backend/app" and path.suffix not in (".py", ".json"):
                continue
            if folder == "dist/wheelhouse" and path.suffix != ".whl":
                continue
            target = path.relative_to(root).as_posix()
            if target.startswith("dist/wheelhouse/"):
                target = target.removeprefix("dist/")
            files[target] = path.read_bytes()
    for name in (
        "Start ATLAS.cmd",
        "Setup ATLAS.cmd",
        "backend/requirements-preview.txt",
        "docs/STEP23-AUDIT.md",
        "docs/STEP23-AUDIT.json",
        "docs/STEP23-SOURCES.md",
        "docs/STEP23-REVIEW.md",
        "docs/STEP23-MEASUREMENTS.json",
        "docs/RELEASE-STEP23.md",
        "docs/GLOBAL-LAYERS.md",
        "docs/GLOBAL-LAYERS-REVIEW.md",
        "docs/GLOBAL-LAYERS-MEASUREMENTS.json",
        "docs/LOCAL-PREVIEW.md",
        "docs/RELEASE-v0.1.0.md",
        "docs/RELEASE-v0.2.0.md",
        "docs/LIVE-DATA.md",
        "docs/screenshots/step16-live-globe.png",
        "docs/screenshots/step16-live-layers.png",
        "docs/NOTICES.md",
        "docs/STEP15-REVIEW.md",
        "docs/STEP17-REVIEW.md",
        "docs/STEP18-REVIEW.md",
        "docs/STEP18-MEASUREMENTS.json",
        "docs/STEP19-REVIEW.md",
        "docs/STEP19-MEASUREMENTS.json",
        "docs/STEP22-REVIEW.md",
        "docs/STEP22-PROVIDERS.md",
        "docs/STEP22-MEASUREMENTS.json",
        "docs/STEP21-DIAGNOSIS.md",
        "docs/STEP21-REVIEW.md",
        "docs/STEP21-MEASUREMENTS.json",
        "docs/STEP20-REVIEW.md",
        "docs/STEP20-MEASUREMENTS.json",
        "docs/SIMPLIFICATION-REVIEW.md",
        "docs/SIMPLIFICATION-MEASUREMENTS.json",
        "docs/ARCHIVED-AIS.md",
        "docs/LOCAL-ION-CONFIG.md",
        "docs/ION-PERSISTENCE-VERIFICATION.json",
        "docs/screenshots/step17-desktop.png",
        "docs/screenshots/step17-layers.png",
        "docs/screenshots/step17-390.png",
        ".env.example",
    ):
        files[name] = (root / name).read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step17-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step18-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step19-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step22-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step21-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step20-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("simplification-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("ion-persistence-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("global-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    for path in sorted((root / "docs/screenshots").glob("step23-*.png")):
        files[path.relative_to(root).as_posix()] = path.read_bytes()
    files["RELEASE-SOURCE-STATE.json"] = release_source_state(root)
    # Include actual dependency license texts, with package metadata identifying them.
    files["README.md"] = files["docs/LOCAL-PREVIEW.md"].replace(
        b"(STEP21-REVIEW.md)", b"(docs/STEP21-REVIEW.md)"
    )
    files["docs/PROJECT-README.md"] = (root / "README.md").read_bytes()
    modules = root / "frontend/node_modules"
    pending = ["cesium", "react", "react-dom"]
    seen = set()
    while pending:
        name = pending.pop()
        if name in seen:
            continue
        seen.add(name)
        package = modules / name
        meta = json.loads((package / "package.json").read_text(encoding="utf-8"))
        pending.extend(meta.get("dependencies", {}))
        files[f"notices/npm/{name}/package.json"] = (
            package / "package.json"
        ).read_bytes()
        for path in package.iterdir():
            if path.is_file() and path.name.lower().startswith(
                ("license", "copying", "notice")
            ):
                files[f"notices/npm/{name}/{path.name}"] = path.read_bytes()
    # Package executable batch files with native Windows line endings regardless
    # of the checkout/editor settings used by the builder.
    for name, data in files.items():
        if name.endswith(".cmd"):
            files[name] = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
    validate_release(files)
    files["MANIFEST.sha256"] = "".join(
        f"{hashlib.sha256(data).hexdigest()}  {name}\n"
        for name, data in sorted(files.items())
    ).encode()
    return files


def write_zip(files: dict[str, bytes], destination: Path) -> None:
    with ZipFile(
        destination, "w", compression=ZIP_DEFLATED, compresslevel=9
    ) as archive:
        for name, data in sorted(files.items()):
            info = ZipInfo(f"{NAME}/{name}", date_time=(2026, 11, 15, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data, compresslevel=9)


def main() -> None:
    if sys.platform != "win32" or sys.version_info[:2] != (3, 12):
        raise SystemExit("Build on Windows x64 CPython 3.12 with Node 22.17+.")
    env = {
        key: value for key, value in os.environ.items() if not key.startswith("VITE_")
    }
    env["ATLAS_RELEASE_BUILD"] = "true"
    subprocess.run(
        ["npm.cmd", "--prefix", "frontend", "run", "build"],
        cwd=ROOT,
        env=env,
        check=True,
    )
    wheels = ROOT / "dist/wheelhouse"
    wheels.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            sys.executable,
            "-m",
            "pip",
            "download",
            "--only-binary=:all:",
            "--dest",
            str(wheels),
            "-r",
            "backend/requirements-preview.txt",
        ],
        cwd=ROOT,
        check=True,
    )
    files = collect_files(ROOT)
    destination = ROOT / "dist" / f"{NAME}.zip"
    write_zip(files, destination)
    digest = hashlib.sha256(destination.read_bytes()).hexdigest()
    destination.with_suffix(".zip.sha256").write_text(f"{digest}  {destination.name}\n")
    print(f"{destination}: {destination.stat().st_size:,} bytes; SHA256 {digest}")


if __name__ == "__main__":
    main()
