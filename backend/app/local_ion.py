"""Per-user Windows protected storage; no plaintext credentials are persisted."""

import ctypes
import json
import os
import tempfile
import threading
import uuid
from pathlib import Path

from pydantic import SecretStr

_storage_lock = threading.RLock()


class CredentialError(Exception):
    """Deliberately contains no credential, provider body or filesystem details."""


def protect(data: bytes, *, decrypt: bool = False) -> bytes:
    if os.name != "nt":
        raise CredentialError("Windows protected storage is required.")

    class Blob(ctypes.Structure):
        _fields_ = [("size", ctypes.c_ulong), ("data", ctypes.c_void_p)]

    crypt = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    function = crypt.CryptUnprotectData if decrypt else crypt.CryptProtectData
    function.argtypes = [
        ctypes.POINTER(Blob),
        ctypes.c_void_p if decrypt else ctypes.c_wchar_p,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.c_ulong,
        ctypes.POINTER(Blob),
    ]
    function.restype = ctypes.c_int
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    buffer = ctypes.create_string_buffer(data)
    source, output = Blob(len(data), ctypes.addressof(buffer)), Blob()
    try:
        # UI_FORBIDDEN only; never LOCAL_MACHINE (which allows other users).
        if not function(
            ctypes.byref(source),
            None if decrypt else "ATLAS Cesium ion",
            None,
            None,
            None,
            1,
            ctypes.byref(output),
        ):
            raise CredentialError("Windows protected storage is unavailable.")
        return ctypes.string_at(output.data, output.size)
    finally:
        ctypes.memset(ctypes.addressof(buffer), 0, ctypes.sizeof(buffer))
        if output.data:
            kernel.LocalFree(output.data)


def validate_token(value: object) -> str:
    if (
        not isinstance(value, str)
        or not 1 <= len(value.strip()) <= 4096
        or any(ord(c) < 33 or ord(c) > 126 for c in value.strip())
    ):
        raise CredentialError("Enter a valid public read-only ion token.")
    return value.strip()


class IonStore:
    def __init__(self, path: Path, import_file: Path | None = None):
        self.path = path
        self.import_file = import_file
        self.lock = _storage_lock

    def load(self) -> tuple[SecretStr, str]:
        with self.lock:
            if not self.path.exists():
                self._import()
            if not self.path.exists():
                return SecretStr(""), ""
            try:
                if self.path.stat().st_size > 32768:
                    raise ValueError
                value = json.loads(protect(self.path.read_bytes(), decrypt=True))
                if value["version"] != 1 or not isinstance(value["revision"], str):
                    raise ValueError
                token = value["token"]
                if token is not None:
                    token = validate_token(token)
                return SecretStr(token or ""), value["revision"] if token else ""
            except (OSError, ValueError, KeyError, TypeError) as error:
                raise CredentialError(
                    "Saved ion configuration cannot be read."
                ) from error

    def save(self, token: str | None) -> str:
        with self.lock:
            if token is not None:
                token = validate_token(token)
            revision = uuid.uuid4().hex
            payload = json.dumps(
                {"version": 1, "token": token, "revision": revision}
            ).encode()
            encrypted = protect(payload)
            temporary = None
            try:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(
                    dir=self.path.parent, prefix="ion-", suffix=".tmp", delete=False
                ) as stream:
                    temporary = Path(stream.name)
                    stream.write(encrypted)
                    stream.flush()
                    os.fsync(stream.fileno())
                os.replace(temporary, self.path)
            except OSError as error:
                raise CredentialError(
                    "Saved ion configuration could not be updated."
                ) from error
            finally:
                if temporary:
                    temporary.unlink(missing_ok=True)
            # An encrypted null is a removal marker: never silently re-import.
            return revision if token else ""

    def _import(self) -> None:
        source = self.import_file
        if source is None or not source.is_file() or source.is_symlink():
            return
        try:
            if source.stat().st_size > 4096:
                raise CredentialError("Development token file is invalid.")
            original = source.read_bytes()
            token = validate_token(original.decode("utf-8-sig"))
            self.save(token)
            saved, _ = self.load()
            if saved.get_secret_value() != token:
                raise CredentialError(
                    "Protected token migration could not be verified."
                )
            # Delete only the exact plaintext successfully imported and read back.
            if source.read_bytes() == original:
                source.unlink()
        except (OSError, UnicodeError) as error:
            raise CredentialError(
                "Development token migration needs local attention."
            ) from error


def default_store() -> IonStore:
    base = os.environ.get("LOCALAPPDATA")
    if not base or os.name != "nt":
        raise CredentialError("Windows per-user protected storage is unavailable.")
    source = (
        Path(__file__).resolve().parents[2] / ".tools/step19-ion-token.txt"
        if os.environ.get("ATLAS_LOCAL_DEVELOPMENT") == "true"
        else None
    )
    return IonStore(Path(base) / "ATLAS/credentials/cesium-ion.dpapi", source)
