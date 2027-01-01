import threading
from collections.abc import Callable, Generator
from contextlib import contextmanager
from pathlib import Path

import wasmtime

from ._wire import NOT_A_ZIP, ConversionError

_MEMORY_TO_DROP = 256 * 1024 * 1024


class _Instance:
    def __init__(self, engine: wasmtime.Engine, module: wasmtime.Module) -> None:
        self._store = wasmtime.Store(engine)
        self._exports = wasmtime.Instance(self._store, module, []).exports(self._store)
        self.usable = True

    def _memory(self) -> wasmtime.Memory:
        memory = self._exports["memory"]
        assert isinstance(memory, wasmtime.Memory)
        return memory

    def call(self, name: str, *arguments: int) -> int:
        function = self._exports[name]
        assert isinstance(function, wasmtime.Func)
        try:
            return function(self._store, *arguments) or 0
        except (wasmtime.Trap, wasmtime.WasmtimeError) as error:
            self.usable = False
            raise ConversionError("This document could not be converted") from error

    def with_bytes(self, content: bytes, work: Callable[[int, int], int]) -> int:
        if not content:
            return work(0, 0)
        at = self.call("blood_alloc", len(content), 16) & 0xFFFFFFFF
        if at == 0:
            self.usable = False
            raise ConversionError("Out of memory while converting this document")
        self._memory().write(self._store, content, at)
        result = work(at, len(content))
        self.call("blood_free", at, len(content))
        return result

    def take(self, handle: int) -> bytearray:
        size = self.call("docx_size", handle)
        at = self.call("blood_alloc", max(size, 1), 16) & 0xFFFFFFFF
        if at == 0:
            self.usable = False
            raise ConversionError("Out of memory while converting this document")
        self.call("docx_read", handle, at, size)
        out = self._memory().read(self._store, at, at + size)
        self.call("blood_free", at, max(size, 1))
        self.call("docx_free", handle)
        if self._memory().data_len(self._store) > _MEMORY_TO_DROP:
            self.usable = False
        return out


class WasmEngine:
    def __init__(self, file: Path) -> None:
        self._engine = wasmtime.Engine()
        self._module = wasmtime.Module.from_file(self._engine, str(file))
        self._threads = threading.local()

    def _instance(self) -> _Instance:
        current: _Instance | None = getattr(self._threads, "instance", None)
        if current is None or not current.usable:
            current = _Instance(self._engine, self._module)
            self._threads.instance = current
        return current

    def convert(self, docx: bytes, request: bytes) -> bytearray:
        e = self._instance()
        return e.take(
            e.with_bytes(
                docx,
                lambda at, size: e.with_bytes(request, lambda to, length: e.call("docx_convert", at, size, to, length)),
            )
        )

    @contextmanager
    def parts(self, docx: bytes) -> Generator["WasmParts"]:
        own = _Instance(self._engine, self._module)
        opened = own.with_bytes(docx, lambda at, size: own.call("docx_open", at, size))
        if opened == 0:
            raise ConversionError(NOT_A_ZIP)
        yield WasmParts(own, opened)


class WasmParts:
    def __init__(self, instance: _Instance, opened: int) -> None:
        self._instance = instance
        self._opened = opened

    def read(self, name: str) -> bytes | None:
        e = self._instance
        found = e.take(e.with_bytes(name.encode(), lambda at, size: e.call("docx_part", self._opened, at, size)))
        return bytes(found[1:]) if found[0] == 1 else None
