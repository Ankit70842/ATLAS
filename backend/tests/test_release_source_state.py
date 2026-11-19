import hashlib
import importlib.util
import json
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "scripts/package-preview.py"
spec = importlib.util.spec_from_file_location("source_package", SCRIPT)
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


def test_source_state_reconciles_actual_inputs_without_bundling_private_data():
    root = SCRIPT.parents[1]
    state = json.loads(package.release_source_state(root))
    assert len(state["git_head"]) == 40
    assert state["initial_audit_head"].startswith("9ca4bf0")
    for name, digest in state["source_inputs"].items():
        assert hashlib.sha256((root / name).read_bytes()).hexdigest() == digest
        assert not any(
            part in name
            for part in (".env", ".sqlite", ".dpapi", ".tools/", "node_modules/")
        )
    assert any(
        r["path"] == "frontend/src/features/library/LibraryPanel.tsx"
        for r in state["preserved_preexisting_work"]
    )
    assert len(state["preserved_preexisting_work"]) == 37
