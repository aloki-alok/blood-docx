import io
import os
import re
from collections.abc import Callable
from contextlib import AbstractContextManager, closing
from dataclasses import dataclass
from functools import partial
from pathlib import Path
from typing import BinaryIO
from urllib.parse import urlparse
from urllib.request import urlopen

from . import images
from ._engine import Parts, load
from ._wire import ConversionError, Message, Picture, Request, unpack

__all__ = [
    "ConversionError",
    "Message",
    "Result",
    "convert_to_html",
    "convert_to_markdown",
    "extract_raw_text",
    "images",
    "read_embedded_style_map",
]

Source = bytes | bytearray | memoryview | str | os.PathLike[str] | BinaryIO
_UNKNOWN_STYLE = re.compile(r"^(Unrecognised \w+ style: )'(.*)'( \(Style ID: )", re.DOTALL)
_NAMELESS = {"undefined": "None"}
_LINKED_REFUSAL = "could not read external image "


@dataclass(frozen=True)
class Result:
    value: str
    messages: list[Message]


class _UnreadablePicture(ValueError):
    pass


def _read(source: Source) -> bytes:
    if isinstance(source, bytes):
        return source
    if isinstance(source, bytearray | memoryview):
        return bytes(source)
    if isinstance(source, str | os.PathLike):
        return Path(source).read_bytes()
    if source.seekable():
        source.seek(0)
    return source.read()


def _folder(source: Source) -> Path | None:
    if isinstance(source, str | os.PathLike):
        return Path(source).parent
    name = getattr(source, "name", None)
    return Path(name).parent if isinstance(name, str) else None


def _open_linked(uri: str, folder: Path | None) -> AbstractContextManager[BinaryIO]:
    try:
        if urlparse(uri).scheme:
            return closing(urlopen(uri))
        if folder is None:
            raise _UnreadablePicture(f"could not find external image '{uri}', fileobj has no name")
        return (folder / uri).open("rb")
    except OSError as error:
        raise _UnreadablePicture(
            f"could not open external image: '{uri}' (document directory: '{folder}')\n{error}"
        ) from error


def _opener(
    picture: Picture, parts: Parts, folder: Path | None, allow_linked: bool
) -> Callable[[], AbstractContextManager[BinaryIO]]:
    def open_picture() -> AbstractContextManager[BinaryIO]:
        if not picture.linked:
            content = parts.read(picture.path)
            if content is None:
                raise _UnreadablePicture(f"could not find image '{picture.path}' in this document")
            return io.BytesIO(content)
        if not allow_linked:
            raise _UnreadablePicture(
                f"could not open external image '{picture.path}', external file access is disabled"
            )
        return _open_linked(picture.path, folder)

    return open_picture


def _draw(
    convert_image: images.ImageConverter, image: images.Image, messages: list[Message], seen: set[Message]
) -> str:
    try:
        return convert_image(image)
    except _UnreadablePicture as error:
        warning = Message("warning", str(error))
        if warning not in seen:
            seen.add(warning)
            messages.append(warning)
        return ""


def _in_mammoth_words(message: Message) -> Message:
    text = _UNKNOWN_STYLE.sub(lambda found: found[1] + _NAMELESS.get(found[2], found[2]) + found[3], message.message)
    if not text.startswith(_LINKED_REFUSAL):
        return Message(message.type, text)
    return Message("warning", text.replace("could not read", "could not open", 1))


def convert_to_html(
    fileobj: Source,
    *,
    style_map: str | None = None,
    include_default_style_map: bool = True,
    include_embedded_style_map: bool = True,
    ignore_empty_paragraphs: bool = True,
    id_prefix: str | None = None,
    convert_image: images.ImageConverter | None = None,
    external_file_access: bool = False,
) -> Result:
    docx = _read(fileobj)
    hand_over = convert_image is not None or external_file_access
    request = Request(
        style_map=style_map or "",
        id_prefix=id_prefix or "",
        default_styles=include_default_style_map,
        embedded_styles=include_embedded_style_map,
        keep_empty=not ignore_empty_paragraphs,
        hand_over_pictures=hand_over,
    )
    engine = load()
    done = unpack(engine.convert(docx, request.pack()))
    messages = [_in_mammoth_words(message) for message in done.messages]
    if not hand_over or not done.pictures:
        return Result(done.html, messages)
    draw = partial(_draw, convert_image or images.data_uri, messages=messages, seen=set(messages))
    with engine.parts(docx) as parts:
        drawn = [
            draw(
                images.Image(
                    p.alt_text or None, p.content_type, _opener(p, parts, _folder(fileobj), external_file_access)
                )
            )
            for p in done.pictures
        ]
    dropped = [index for index, html in enumerate(drawn) if not html]
    html = unpack(engine.convert(docx, request.pack(dropped))).html if dropped else done.html
    return Result(re.sub("\0([0-9]+)\0", lambda found: drawn[int(found[1])], html), messages)


def convert_to_markdown(
    fileobj: Source,
    *,
    style_map: str | None = None,
    include_default_style_map: bool = True,
    include_embedded_style_map: bool = True,
) -> Result:
    request = Request(
        style_map=style_map or "",
        default_styles=include_default_style_map,
        embedded_styles=include_embedded_style_map,
        quote_text=False,
        markdown=True,
    )
    done = unpack(load().convert(_read(fileobj), request.pack()))
    return Result(done.html, [_in_mammoth_words(message) for message in done.messages])


def extract_raw_text(fileobj: Source) -> Result:
    done = unpack(
        load().convert(_read(fileobj), Request(default_styles=False, embedded_styles=False, raw_text=True).pack())
    )
    return Result(done.html, done.messages)


def read_embedded_style_map(fileobj: Source) -> str | None:
    with load().parts(_read(fileobj)) as parts:
        content = parts.read("mammoth/style-map")
    return None if content is None else content.decode("utf-8", "replace")
