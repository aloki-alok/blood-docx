import io
import json
import resource
import statistics
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
ROUNDS = 15
SLOW_ROUNDS = 5
BUDGET_SECONDS = 2.5


def load(tool):
    if tool == "ours, HTML":
        import blood_docx

        return lambda raw: blood_docx.convert_to_html(raw).value
    if tool == "mammoth, HTML":
        import mammoth

        return lambda raw: mammoth.convert_to_html(io.BytesIO(raw)).value
    if tool == "ours, Markdown":
        import blood_docx

        return lambda raw: blood_docx.convert_to_markdown(raw).value
    if tool == "markitdown":
        from markitdown import MarkItDown, StreamInfo

        converter = MarkItDown()
        return lambda raw: converter.convert_stream(io.BytesIO(raw), stream_info=StreamInfo(extension=".docx")).markdown
    from kreuzberg import ExtractionConfig, extract_bytes_sync

    try:
        config = ExtractionConfig(output_format="markdown", use_cache=False)
    except TypeError:
        config = ExtractionConfig(use_cache=False)
    return lambda raw: extract_bytes_sync(raw, WORD, config=config).content


def run(tool, path):
    raw = Path(path).read_bytes()
    started = time.perf_counter()
    convert = load(tool)
    convert(raw)
    first = time.perf_counter() - started
    times, ends = [], time.perf_counter() + BUDGET_SECONDS
    rounds = SLOW_ROUNDS if first > 1 else ROUNDS
    while len(times) < rounds or (time.perf_counter() < ends and len(times) < 200):
        started = time.perf_counter()
        text = convert(raw)
        times.append((time.perf_counter() - started) * 1000)
    jobs = max(4, min(400, int(400 / statistics.median(times))))
    started = time.perf_counter()
    for _ in range(jobs):
        convert(raw)
    alone = time.perf_counter() - started
    with ThreadPoolExecutor(4) as pool:
        started = time.perf_counter()
        list(pool.map(convert, [raw] * jobs))
        together = time.perf_counter() - started
    parts = statistics.quantiles(times, n=10)
    print(
        json.dumps(
            {
                "tool": tool,
                "file": Path(path).name,
                "median": statistics.median(times),
                "low": parts[0],
                "high": parts[-1],
                "runs": len(times),
                "first": first * 1000,
                "threads": alone / together,
                "memory": resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6,
                "size": len(text),
            }
        )
    )


def main(paths):
    tools = ["ours, HTML", "mammoth, HTML", "ours, Markdown", "markitdown", "kreuzberg"]
    for path in paths:
        for tool in tools:
            done = subprocess.run([sys.executable, __file__, "--one", tool, path], capture_output=True, text=True)
            if done.returncode:
                print(f"{Path(path).name:14} {tool:15} failed: {done.stderr.strip().splitlines()[-1][:120]}")
                continue
            r = json.loads(done.stdout.strip().splitlines()[-1])
            print(
                f"{r['file']:14} {tool:15} {r['median']:9.2f} ms ({r['low']:.2f} to {r['high']:.2f}, {r['runs']} runs)"
                f"  first call {r['first']:7.0f} ms  4 threads {r['threads']:.1f}x  {r['memory']:5.0f} MB  {r['size']:,} characters"
            )


if sys.argv[1] == "--one":
    run(*sys.argv[2:])
else:
    main(sys.argv[1:])
