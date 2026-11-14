import pytest

from app.dev import parse_args


def test_default_port(monkeypatch):
    monkeypatch.delenv("ATLAS_BACKEND_PORT", raising=False)
    assert parse_args([]).port == 8001


def test_environment_and_cli_override(monkeypatch):
    monkeypatch.setenv("ATLAS_BACKEND_PORT", "8101")
    assert parse_args([]).port == 8101
    assert parse_args(["--port", "8201"]).port == 8201


@pytest.mark.parametrize("value", ["", "abc", "0", "-1", "65536", "8001.5"])
def test_invalid_environment_port_fails_clearly(monkeypatch, capsys, value):
    monkeypatch.setenv("ATLAS_BACKEND_PORT", value)
    with pytest.raises(SystemExit) as error:
        parse_args([])
    assert error.value.code == 2
    assert "port must be an integer from 1 to 65535" in capsys.readouterr().err


def test_cli_can_override_invalid_environment(monkeypatch):
    monkeypatch.setenv("ATLAS_BACKEND_PORT", "invalid")
    assert parse_args(["--port", "8101"]).port == 8101


def test_invalid_cli_port(monkeypatch):
    monkeypatch.delenv("ATLAS_BACKEND_PORT", raising=False)
    with pytest.raises(SystemExit) as error:
        parse_args(["--port", "65536"])
    assert error.value.code == 2
