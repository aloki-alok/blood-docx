---
title: Benchmarks: blood-docx, markitdown, Xberg and mammoth
description: How fast blood-docx converts Word files next to markitdown, Xberg and mammoth, how I measured it, and where another tool wins.
---
# Benchmarks

Converting {{files}} Word files to Markdown takes blood-docx {{ours}} seconds, Xberg {{xberg}} seconds and markitdown {{markitdown}} seconds.

![Time to convert {{files}} Word files to Markdown: blood-docx {{ours}} seconds, Xberg {{xberg}} seconds, markitdown {{markitdown}} seconds](../markdown-speed.svg)

## Word to Markdown, in Python

| Tool | All files | On the middle file |
|---|---|---|
| blood-docx | {{ours}} s | |
| [Xberg](https://github.com/xberg-io/xberg), written in Rust | {{xberg}} s, {{xberg-times}} times as long | {{xberg-middle}} times as long |
| [markitdown](https://github.com/microsoft/markitdown), by Microsoft | {{markitdown}} s, {{markitdown-times}} times as long | {{markitdown-middle}} times as long |

The gap to markitdown is wider in total because it slows down most on long files with tables. On an Apple M5 laptop the middle file took markitdown 66 to 79 times as long.

- **Files:** the test suites of mammoth, LibreOffice, Apache POI and pandoc. Only the {{files}} files that all three read count.
- **Machine:** {{machine-detail}}.
- **Method:** each tool runs in its own process and converts every file once. I add up the time per file, without the start of the process. I ran the race five times and show the middle value. Across the five, blood-docx took 0.51 to 0.55 s, Xberg 1.80 to 1.88 s and markitdown 82 to 93 s.
- **Versions:** {{versions}}.
- **Run it yourself:** `python bench/speed-all-files.py files.txt` in the [repository](https://github.com/aloki-alok/blood-docx). The text file holds one .docx path per line.

Xberg's Markdown is a little different from blood-docx's, so that race is not for identical output.

On an Apple M5 laptop, with a 30 KB document full of tables, the blood-docx process uses 43 MB of memory and markitdown uses 450 MB.

## Excel and PowerPoint, in Python

The times above are for Word files. I have not published times for Excel or PowerPoint yet.

| | Excel | PowerPoint |
|---|---|---|
| Files in the race | {{excel-files}} | {{powerpoint-files}} |
| blood-docx | {{excel-ours}} | {{powerpoint-ours}} |
| Xberg | {{excel-xberg}} | {{powerpoint-xberg}} |
| markitdown | {{excel-markitdown}} | {{powerpoint-markitdown}} |

## Word to HTML, in Node.js

These times come from an Apple M5 laptop.

![Time to convert 1,789 Word files to HTML: blood-docx 0.46 seconds, mammoth 7.00 seconds](../speed.svg)

| File | blood-docx | mammoth |
|---|---|---|
| Small, 7 KB | 0.54 ms | 6.2 ms |
| Medium, 30 KB | 6.2 ms | 142 ms |
| With pictures, 116 KB | 1.7 ms | 32 ms |
| All 1,789 files | 0.46 s | 7.00 s |

- Across those files the middle result is 14 times faster. The lowest is 3.5 times, and mammoth never wins.
- The first call in a new process, loading included, is 3 to 17 times faster.
- In Chromium, WebKit and Firefox it is 11 to 15 times faster after the first call, on three files.
- On a 355 KB file the process peaks at 103 MB of memory, and with mammoth at 889 MB.

## Is it fast because of Blood?

Mostly it is the design. blood-docx reads the file once and writes the result as it goes. mammoth builds several trees in memory.

I wrote [the same design in Rust](https://github.com/aloki-alok/blood-docx/tree/v0.1.0/rival-rust) to check. On 7 files Rust takes 0.97 of Blood's time, which is a tie.

| | Who wins |
|---|---|
| Long text | Rust, by up to 14% |
| Files with pictures | Blood, by up to 16% |
| Memory | Rust uses less |

So Blood is not faster than Rust. Xberg is a different program, so its race says nothing about the two languages.

## Where another tool wins

- **File types.** blood-docx reads Word, Excel (.xlsx, .xlsm) and PowerPoint (.pptx). It does not read PDF, .xls, .ppt, .xlsb or encrypted files. markitdown and Xberg also read PDF and more.
- **Download size in the browser.** A bundled page downloads 196 KB gzipped, down from 449 KB in 0.1.0. mammoth is 100 KB.
- **Python on Windows.** blood-docx runs WebAssembly there. The middle result is still about 10 times faster than mammoth, but on some files the first call is slower.
