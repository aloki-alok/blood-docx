import json
import statistics
import subprocess
import sys
import time
from pathlib import Path

OPENXML = "application/vnd.openxmlformats-officedocument."
KINDS = {
    ".docx": OPENXML + "wordprocessingml.document",
    ".xlsx": OPENXML + "spreadsheetml.sheet",
    ".xlsm": "application/vnd.ms-excel.sheet.macroEnabled.12",
    ".pptx": OPENXML + "presentationml.presentation",
    ".pptm": "application/vnd.ms-powerpoint.presentation.macroEnabled.12",
}
TOOLS = ["blood-docx", "xberg", "markitdown"]


def converter(tool):
    if tool == "blood-docx":
        import blood_docx

        return lambda raw, suffix: blood_docx.convert_to_markdown(raw).value
    if tool == "xberg":
        import asyncio

        import xberg

        loop = asyncio.new_event_loop()
        config = xberg.ExtractionConfig(output_format="markdown", use_cache=False)

        def convert(raw, suffix):
            given = xberg.ExtractInput(kind="bytes", bytes=raw, mime_type=KINDS[suffix], filename="a" + suffix)
            return loop.run_until_complete(xberg.extract(given, config)).results[0].content

        return convert
    import io
    import warnings

    from markitdown import MarkItDown, StreamInfo

    warnings.filterwarnings("ignore")
    everything = MarkItDown()
    return lambda raw, suffix: (
        everything.convert_stream(io.BytesIO(raw), stream_info=StreamInfo(extension=suffix)).text_content
    )


def time_every_file(tool, listing):
    convert = converter(tool)
    times = {}
    for path in Path(listing).read_text().splitlines():
        raw = Path(path).read_bytes()
        started = time.perf_counter()
        try:
            convert(raw, Path(path).suffix.lower())
        except Exception as error:
            print(f"{tool} refused {path}: {type(error).__name__}", file=sys.stderr)
            continue
        times[path] = time.perf_counter() - started
    return times


def main(listing):
    times = {}
    for tool in TOOLS:
        done = subprocess.run(
            [sys.executable, __file__, "--one", tool, listing], capture_output=True, text=True, check=True
        )
        times[tool] = json.loads(done.stdout.splitlines()[-1])
    shared = set.intersection(*(set(t) for t in times.values()))
    print(f"{len(shared)} files that all three read")
    ours = times["blood-docx"]
    for tool, theirs in times.items():
        ratios = [theirs[path] / ours[path] for path in shared]
        wins = sum(ratio > 1 for ratio in ratios)
        print(
            f"{tool:11} {sum(theirs[path] for path in shared):6.2f} s in total,"
            f" {statistics.median(ratios):5.1f}x our time on the middle file, slower on {wins}"
        )


if sys.argv[1] == "--one":
    print(json.dumps(time_every_file(sys.argv[2], sys.argv[3])))
else:
    main(sys.argv[1])
