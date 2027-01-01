import ctypes
import os
import threading
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from ._wire import NOT_A_ZIP, ConversionError

_SIZE = ctypes.c_size_t
_HANDLE = ctypes.c_uint64
_BYTES = ctypes.c_char_p
_SIGNATURES = {
    "docx_convert": ([_BYTES, _SIZE, _BYTES, _SIZE], _HANDLE),
    "docx_open": ([_BYTES, _SIZE], _HANDLE),
    "docx_part": ([_HANDLE, _BYTES, _SIZE], _HANDLE),
    "docx_size": ([_HANDLE], _HANDLE),
    "docx_read": ([_HANDLE, ctypes.c_void_p, _SIZE], None),
    "docx_free": ([_HANDLE], None),
    "docx_close": ([_HANDLE], None),
    "blood_thread_enter": ([], ctypes.c_int32),
    "blood_last_trap_code": ([], ctypes.c_int32),
}


class _ForkGate:
    def __init__(self) -> None:
        self._changed = threading.Condition(threading.RLock())
        self._here = threading.local()
        self._running = 0
        self._forking: int | None = None
        if hasattr(os, "register_at_fork"):
            os.register_at_fork(before=self._close, after_in_parent=self._open, after_in_child=self._open)

    def _running_here(self) -> int:
        return getattr(self._here, "running", 0)

    def _wait_for_other_forks(self) -> None:
        while self._forking not in (None, threading.get_ident()):
            self._changed.wait()

    def _close(self) -> None:
        self._changed.acquire()
        self._wait_for_other_forks()
        self._forking = threading.get_ident()
        while self._running > self._running_here():
            self._changed.wait()

    def _open(self) -> None:
        self._forking = None
        self._changed.notify_all()
        self._changed.release()

    def __enter__(self) -> None:
        with self._changed:
            self._wait_for_other_forks()
            self._here.running = self._running_here() + 1
            self._running += 1

    def __exit__(self, *_: object) -> None:
        with self._changed:
            self._running -= 1
            self._here.running = self._running_here() - 1
            self._changed.notify_all()


_no_fork = _ForkGate()


class NativeEngine:
    def __init__(self, library: Path) -> None:
        self._library = ctypes.CDLL(str(library))
        self._threads = threading.local()
        for name, (arguments, result) in _SIGNATURES.items():
            function = getattr(self._library, name)
            function.argtypes, function.restype = arguments, result

    def _join_thread(self) -> None:
        if not getattr(self._threads, "joined", False):
            self._library.blood_thread_enter()
            self._threads.joined = True

    def _take(self, handle: int) -> bytearray:
        if handle == 0:
            code = self._library.blood_last_trap_code()
            raise ConversionError(f"This document could not be converted (engine code {code})")
        try:
            out = bytearray(self._library.docx_size(handle))
            if out:
                self._library.docx_read(handle, (ctypes.c_char * len(out)).from_buffer(out), len(out))
            return out
        finally:
            self._library.docx_free(handle)

    def convert(self, docx: bytes, request: bytes) -> bytearray:
        with _no_fork:
            self._join_thread()
            return self._take(self._library.docx_convert(docx, len(docx), request, len(request)))

    @contextmanager
    def parts(self, docx: bytes) -> Generator["NativeParts"]:
        with _no_fork:
            self._join_thread()
            opened = self._library.docx_open(docx, len(docx))
        if opened == 0:
            raise ConversionError(NOT_A_ZIP)
        try:
            yield NativeParts(self, opened)
        finally:
            with _no_fork:
                self._library.docx_close(opened)

    def read_part(self, opened: int, name: bytes) -> bytearray:
        with _no_fork:
            return self._take(self._library.docx_part(opened, name, len(name)))


class NativeParts:
    def __init__(self, engine: NativeEngine, opened: int) -> None:
        self._engine = engine
        self._opened = opened

    def read(self, name: str) -> bytes | None:
        found = self._engine.read_part(self._opened, name.encode())
        return bytes(found[1:]) if found[0] == 1 else None
