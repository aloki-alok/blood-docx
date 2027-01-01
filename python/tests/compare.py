import io
import sys
import time
from collections import Counter
from pathlib import Path

import mammoth

import blood_docx

ours_time = theirs_time = 0.0
counts: Counter[str] = Counter()
ratios, odd = [], []
for line in Path(sys.argv[1]).read_text().splitlines()[int(sys.argv[2]) :: int(sys.argv[3])]:
    raw = Path(line).read_bytes()
    start = time.perf_counter()
    try:
        ours = blood_docx.convert_to_html(raw)
    except blood_docx.ConversionError:
        ours = None
    middle = time.perf_counter()
    try:
        theirs = mammoth.convert_to_html(io.BytesIO(raw))
    except Exception as error:
        theirs = None
        reason = type(error).__name__
    end = time.perf_counter()
    if ours is None or theirs is None:
        kind = "both refuse" if ours is theirs else "only mammoth" if ours is None else f"only ours ({reason})"
    elif ours.value != theirs.value:
        kind = "different"
    else:
        kind = (
            "same"
            if [tuple(m) for m in ours.messages] == [tuple(m) for m in theirs.messages]
            else "same HTML, other messages"
        )
        ours_time += middle - start
        theirs_time += end - middle
        ratios.append((end - middle) / (middle - start))
    counts[kind] += 1
    if kind not in ("same", "both refuse"):
        odd.append(f"{kind}: {Path(line).name}")
ratios.sort()
print(
    dict(counts),
    f"ours {ours_time:.2f} s, mammoth {theirs_time:.2f} s, median {ratios[len(ratios) // 2]:.0f}x, least {ratios[0]:.1f}x",
)
Path(sys.argv[4]).write_text("\n".join(odd))
