import io
import statistics
import sys
import time
import warnings
from pathlib import Path

from markitdown import MarkItDown, StreamInfo

import blood_docx

warnings.filterwarnings("ignore")


def attempt(convert):
    started = time.perf_counter()
    try:
        return convert(), time.perf_counter() - started, None
    except Exception as error:
        return None, time.perf_counter() - started, type(error).__name__


def main(listing, start, step, odd_file):
    theirs = MarkItDown()
    counts, odd, pairs = {}, [], []
    for path in Path(listing).read_text().splitlines()[start::step]:
        raw = Path(path).read_bytes()
        a, mine, mine_failed = attempt(lambda raw=raw: blood_docx.convert_to_markdown(raw).value)
        b, other, other_failed = attempt(
            lambda raw=raw: (
                theirs.convert_stream(io.BytesIO(raw), stream_info=StreamInfo(extension=".docx")).text_content
            )
        )
        if mine_failed and other_failed:
            kind = "both refuse"
        elif other_failed:
            kind = "only ours"
        elif mine_failed:
            kind = "only markitdown"
        else:
            kind = "same" if a == b else "different"
            pairs.append((mine, other))
        counts[kind] = counts.get(kind, 0) + 1
        if kind not in ("same", "both refuse"):
            odd.append(f"{kind}: {path}")
    Path(odd_file).write_text("\n".join(odd) + "\n")
    print(
        counts,
        f"ours {sum(a for a, _ in pairs):.2f} s, markitdown {sum(b for _, b in pairs):.2f} s,",
        f"median {statistics.median(b / a for a, b in pairs):.0f}x",
    )


main(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4])
