import os
from contextlib import AbstractContextManager
from functools import lru_cache
from pathlib import Path
from typing import Protocol

from ._native import NativeEngine

try:
    from ._wasm import WasmEngine
except ModuleNotFoundError:
    WasmEngine = None

_HERE = Path(__file__).parent


class Parts(Protocol):
    def read(self, name: str) -> bytes | None: ...


class Engine(Protocol):
    def convert(self, docx: bytes, request: bytes) -> bytes | bytearray: ...
    def parts(self, docx: bytes) -> AbstractContextManager[Parts]: ...


@lru_cache(maxsize=1)
def _load(process: int) -> Engine:
    for name in ("engine.dylib", "engine.so", "engine.dll"):
        if (_HERE / name).exists():
            return NativeEngine(_HERE / name)
    if WasmEngine is None:
        raise ImportError("This system needs the WebAssembly engine: pip install 'blood-docx[wasm]'")
    return WasmEngine(_HERE / "engine.wasm")


def load() -> Engine:
    return _load(os.getpid())
