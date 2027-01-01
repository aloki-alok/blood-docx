import argparse
import sys
from pathlib import Path

from . import ConversionError, convert_to_html, convert_to_markdown, extract_raw_text

_WRITERS = {"markdown": convert_to_markdown, "html": convert_to_html, "text": extract_raw_text}


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="blood-docx", description="Turn a Word, Excel or PowerPoint file into Markdown, HTML or plain text."
    )
    kinds = parser.add_mutually_exclusive_group()
    for kind in _WRITERS:
        kinds.add_argument(f"--{kind}", dest="kind", action="store_const", const=kind, default="markdown")
    parser.add_argument("-o", dest="output", type=Path, help="write to this file instead of the screen")
    parser.add_argument("file", help="a .docx, .xlsx or .pptx file, or - to read from standard input")
    options = parser.parse_args()
    try:
        result = _WRITERS[options.kind](sys.stdin.buffer if options.file == "-" else options.file)
        for message in result.messages:
            print(f"{message.type}: {message.message}", file=sys.stderr)
        text = result.value.encode()
        if options.output:
            options.output.write_bytes(text)
        else:
            sys.stdout.buffer.write(text)
            sys.stdout.buffer.flush()
    except (ConversionError, ImportError, OSError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
