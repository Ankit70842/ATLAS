import pytest

from app.library import store


@pytest.fixture(autouse=True)
def isolated_library(tmp_path, monkeypatch):
    instance = store.LibraryStore(tmp_path / "library.sqlite3")
    monkeypatch.setattr(store, "library", lambda: instance)
    monkeypatch.setattr(
        "app.intelligence.satellites.CACHE_PATH", tmp_path / "satellites.json"
    )
    return instance
