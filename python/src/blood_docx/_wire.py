import struct
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, NamedTuple


class ConversionError(ValueError):
    pass


NOT_A_ZIP = "This file is not a readable zip archive"


class Message(NamedTuple):
    type: Literal["warning", "error"]
    message: str


@dataclass(frozen=True)
class Picture:
    linked: bool
    path: str
    content_type: str
    alt_text: str


@dataclass(frozen=True)
class Converted:
    html: str
    messages: list[Message]
    pictures: list[Picture]


@dataclass(frozen=True)
class Request:
    style_map: str = ""
    id_prefix: str = ""
    default_styles: bool = True
    embedded_styles: bool = True
    keep_empty: bool = False
    raw_text: bool = False
    hand_over_pictures: bool = False
    quote_text: bool = True
    markdown: bool = False

    def pack(self, dropped: Sequence[int] = ()) -> bytes:
        switches = (
            self.default_styles,
            self.embedded_styles,
            self.keep_empty,
            self.raw_text,
            self.hand_over_pictures,
            self.quote_text,
            self.markdown,
        )
        flags = sum(1 << bit for bit, on in enumerate(switches) if on)
        prefix, rules = self.id_prefix.encode(), self.style_map.encode()
        return b"".join(
            [
                struct.pack("<BI", flags, len(prefix)),
                prefix,
                struct.pack("<I", len(rules)),
                rules,
                struct.pack(f"<{len(dropped)}I", *dropped),
            ]
        )


class _Reader:
    def __init__(self, packed: bytes | bytearray) -> None:
        self._packed = memoryview(packed)
        self._at = 0

    def byte(self) -> int:
        self._at += 1
        return self._packed[self._at - 1]

    def count(self) -> int:
        self._at += 4
        return int.from_bytes(self._packed[self._at - 4 : self._at], "little")

    def text(self) -> str:
        size = self.count()
        self._at += size
        return str(self._packed[self._at - size : self._at], "utf-8")


def unpack(packed: bytes | bytearray) -> Converted:
    read = _Reader(packed)
    refused = read.byte() == 1
    html = read.text()
    messages = [Message("error" if read.byte() else "warning", read.text()) for _ in range(read.count())]
    pictures = [
        Picture(linked=read.byte() == 1, path=read.text(), content_type=read.text(), alt_text=read.text())
        for _ in range(read.count())
    ]
    if refused:
        raise ConversionError(messages[0].message)
    return Converted(html, messages, pictures)
