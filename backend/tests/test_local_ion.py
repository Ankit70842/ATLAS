import os

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import local_ion as storage
from app.api import local_ion as api

HEADERS = {
    "Origin": "http://127.0.0.1:8002",
    "Sec-Fetch-Site": "same-origin",
    "X-ATLAS-Local-Config": "1",
}
TOKEN = "fixture-public-read-only-token"


@pytest.fixture
def store(tmp_path, monkeypatch):
    def codec(data, *, decrypt=False):
        return (
            data.removeprefix(b"fixture:")[::-1]
            if decrypt
            else b"fixture:" + data[::-1]
        )

    monkeypatch.setattr(storage, "protect", codec)
    return storage.IonStore(tmp_path / "user/ion.dpapi", tmp_path / "development.txt")


def test_import_migrates_only_after_verified_save_and_survives_restart(store):
    store.import_file.write_text(TOKEN)
    secret, revision = store.load()
    assert secret.get_secret_value() == TOKEN and revision
    assert not store.import_file.exists()
    assert TOKEN.encode() not in store.path.read_bytes()
    restarted = storage.IonStore(store.path, store.import_file)
    assert restarted.load()[0].get_secret_value() == TOKEN
    assert TOKEN not in repr(secret)


def test_remove_is_persistent_and_suppresses_development_reimport(store):
    store.save(TOKEN)
    store.save(None)
    store.import_file.write_text(TOKEN)
    restarted = storage.IonStore(store.path, store.import_file)
    assert restarted.load()[0].get_secret_value() == ""
    assert restarted.load()[1] == ""
    assert TOKEN.encode() not in store.path.read_bytes()


def test_corruption_fails_closed_instead_of_importing_plaintext(store):
    store.save(TOKEN)
    store.path.write_bytes(b"corrupt")
    store.import_file.write_text(TOKEN)
    with pytest.raises(storage.CredentialError, match="cannot be read"):
        store.load()
    assert store.import_file.exists()


def test_failed_migration_keeps_original_file(store, monkeypatch):
    store.import_file.write_text(TOKEN)

    def fail(*a, **k):
        raise storage.CredentialError("Storage unavailable")

    monkeypatch.setattr(storage, "protect", fail)
    with pytest.raises(storage.CredentialError):
        store.load()
    assert store.import_file.read_text() == TOKEN


def test_failed_atomic_replacement_preserves_previous_setting(store, monkeypatch):
    store.save(TOKEN)
    old = store.path.read_bytes()

    def fail(*a):
        raise OSError("fixture")

    monkeypatch.setattr(storage.os, "replace", fail)
    with pytest.raises(storage.CredentialError):
        store.save("replacement-fixture")
    assert store.path.read_bytes() == old
    assert list(store.path.parent.glob("*.tmp")) == []


@pytest.mark.skipif(os.name != "nt", reason="Windows DPAPI required")
def test_real_current_user_dpapi_roundtrip_and_tamper_rejection(tmp_path):
    store = storage.IonStore(tmp_path / "real-dpapi.bin")
    store.save(TOKEN)
    encrypted = store.path.read_bytes()
    assert TOKEN.encode() not in encrypted
    assert storage.IonStore(store.path).load()[0].get_secret_value() == TOKEN
    store.path.write_bytes(encrypted[:-10] + b"bad-values")
    with pytest.raises(storage.CredentialError):
        store.load()


@pytest.fixture
def client(store, monkeypatch):
    monkeypatch.setattr(api, "default_store", lambda: store)
    app = FastAPI()
    app.include_router(api.router)
    with TestClient(app, base_url="http://127.0.0.1:8002") as client:
        yield client


def test_configuration_write_status_replace_remove_never_return_token(client, store):
    base = "/api/v1/local/ion"
    first = client.put(base + "/credential", headers=HEADERS, json={"token": TOKEN})
    assert first.status_code == 200 and first.json()["configured"] is True
    assert TOKEN not in first.text and first.headers["cache-control"] == "no-store"
    status = client.post(base + "/status", headers=HEADERS)
    assert status.json() == first.json() and TOKEN not in status.text
    second = client.put(
        base + "/credential", headers=HEADERS, json={"token": "replacement-fixture"}
    )
    assert second.json()["revision"] != first.json()["revision"]
    assert store.load()[0].get_secret_value() == "replacement-fixture"
    assert (
        client.delete(base + "/credential", headers=HEADERS).json()["configured"]
        is False
    )
    assert not store.load()[0].get_secret_value()
    assert client.get(base + "/credential", headers=HEADERS).status_code == 405
    assert not client.get("/openapi.json").json()["paths"]


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {**HEADERS, "Origin": "https://evil.example"},
        {**HEADERS, "Sec-Fetch-Site": "cross-site"},
        {**HEADERS, "X-ATLAS-Local-Config": ""},
        {**HEADERS, "Host": "evil.example", "Origin": "http://evil.example"},
    ],
)
def test_nonlocal_or_cross_site_config_requests_are_rejected(client, headers):
    assert client.post("/api/v1/local/ion/status", headers=headers).status_code == 403
    assert (
        client.put(
            "/api/v1/local/ion/credential", headers=headers, json={"token": TOKEN}
        ).status_code
        == 403
    )


def test_bad_requests_do_not_echo_input_and_bodies_are_bounded(client):
    r = client.put(
        "/api/v1/local/ion/credential",
        headers=HEADERS,
        json={"token": TOKEN, "extra": True},
    )
    assert r.status_code == 400 and TOKEN not in r.text
    r = client.put("/api/v1/local/ion/credential", headers=HEADERS, content="x" * 8193)
    assert r.status_code == 413


def metadata():
    return {
        "type": "IMAGERY",
        "externalType": "BING",
        "options": {
            "url": "https://dev.virtualearth.net",
            "key": "provider-issued-key",
            "mapStyle": "Aerial",
        },
        "attributions": [{"html": "Provider credit", "collapsible": False}],
    }


def mock_upstream(monkeypatch, handler):
    original = httpx.AsyncClient

    def factory(**kwargs):
        return original(**kwargs, transport=httpx.MockTransport(handler))

    monkeypatch.setattr(api.httpx, "AsyncClient", factory)


def test_metadata_broker_forwards_restricted_origin_keeps_original_token_private(
    client, store, monkeypatch
):
    store.save(TOKEN)

    def handler(request):
        assert str(request.url) == "https://api.cesium.com/v1/assets/2/endpoint"
        assert request.headers["Authorization"] == f"Bearer {TOKEN}"
        assert request.headers["Origin"] == HEADERS["Origin"]
        return httpx.Response(200, json=metadata())

    mock_upstream(monkeypatch, handler)
    r = client.post("/api/v1/local/ion/endpoint/2", headers=HEADERS)
    assert r.status_code == 200 and TOKEN not in r.text
    assert r.json()["options"]["key"] == "provider-issued-key"
    assert r.headers["cache-control"] == "no-store"
    assert (
        client.post("/api/v1/local/ion/endpoint/999", headers=HEADERS).status_code
        == 404
    )


@pytest.mark.parametrize("code", [401, 403, 429, 503])
def test_upstream_failures_never_forward_provider_bodies_or_retry(
    client, store, monkeypatch, code
):
    store.save(TOKEN)
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(code, text=TOKEN)

    mock_upstream(monkeypatch, handler)
    r = client.post("/api/v1/local/ion/endpoint/2", headers=HEADERS)
    assert r.status_code == code and TOKEN not in r.text and len(calls) == 1


def test_original_token_reflected_by_provider_is_never_returned(
    client, store, monkeypatch
):
    store.save(TOKEN)
    data = metadata()
    data["options"]["key"] = TOKEN
    mock_upstream(monkeypatch, lambda r: httpx.Response(200, json=data))
    result = client.post("/api/v1/local/ion/endpoint/2", headers=HEADERS)
    assert result.status_code == 502 and TOKEN not in result.text


def test_terrain_returns_only_provider_scoped_access_and_credit(
    client, store, monkeypatch
):
    store.save(TOKEN)
    data = {
        "type": "TERRAIN",
        "url": "https://assets.ion.cesium.com/terrain/",
        "accessToken": "issued-asset-token",
        "attributions": [{"html": "Terrain credit"}],
    }
    mock_upstream(monkeypatch, lambda r: httpx.Response(200, json=data))
    result = client.post("/api/v1/local/ion/endpoint/1", headers=HEADERS)
    assert result.status_code == 200 and TOKEN not in result.text
    assert result.json()["accessToken"] == "issued-asset-token"


def test_production_preview_preserves_no_store_headers(
    client, store, tmp_path, monkeypatch
):
    from app.preview import configure_preview

    root = tmp_path / "frontend"
    root.mkdir()
    (root / "index.html").write_text("ATLAS")
    (root / "assets").mkdir()
    (root / "cesium").mkdir()
    app = FastAPI()
    app.include_router(api.router)
    configure_preview(app, root)
    with TestClient(app, base_url="http://127.0.0.1:8002") as browser:
        response = browser.post("/api/v1/local/ion/status", headers=HEADERS)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        assert response.headers["pragma"] == "no-cache"


def test_preview_user_port_is_optional_validated_and_separate_from_credentials(
    tmp_path, monkeypatch
):
    from app.launch import preview_default_port

    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert preview_default_port() == "8001"
    folder = tmp_path / "ATLAS"
    folder.mkdir()
    config = folder / "preview.json"
    config.write_text('{"port":8002}')
    assert preview_default_port() == "8002"
    config.write_text('{"port":0}')
    with pytest.raises(ValueError):
        preview_default_port()


def test_concurrent_development_import_is_serialized(store):
    from concurrent.futures import ThreadPoolExecutor

    store.import_file.write_text(TOKEN)

    def read(_):
        other = storage.IonStore(store.path, store.import_file)
        secret, revision = other.load()
        return secret.get_secret_value(), revision

    with ThreadPoolExecutor(max_workers=4) as pool:
        values = list(pool.map(read, range(8)))
    assert all(value[0] == TOKEN for value in values)
    assert len({value[1] for value in values}) == 1
    assert not store.import_file.exists()
