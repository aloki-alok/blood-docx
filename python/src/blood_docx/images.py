import base64
from collections.abc import Callable
from contextlib import AbstractContextManager
from dataclasses import dataclass
from html import escape
from typing import BinaryIO


@dataclass(frozen=True)
class Image:
    alt_text: str | None
    content_type: str
    open: Callable[[], AbstractContextManager[BinaryIO]]


ImageConverter = Callable[[Image], str]


def _attribute(value: str) -> str:
    return escape(value, quote=False).replace('"', "&quot;")


def img_element(attributes_of: Callable[[Image], dict[str, str]]) -> ImageConverter:
    def convert(image: Image) -> str:
        alt = {"alt": image.alt_text} if image.alt_text else {}
        attributes = {**alt, **attributes_of(image)}
        written = "".join(f' {name}="{_attribute(value)}"' for name, value in attributes.items())
        return f"<img{written} />"

    return convert


inline = img_element


def _encoded(image: Image) -> dict[str, str]:
    with image.open() as content:
        encoded = base64.b64encode(content.read()).decode("ascii")
    return {"src": f"data:{image.content_type};base64,{encoded}"}


data_uri = img_element(_encoded)
