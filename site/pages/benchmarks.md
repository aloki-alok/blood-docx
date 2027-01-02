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

The gap to markitdown is wider in total because it slows down most on long files with tables.

- **Files:** the test suites of mammoth, LibreOffice, Apache POI and pandoc. Only the {{files}} files that all three read count.
- **Machine:** {{machine-detail}}.
- **Method:** each tool runs in its own process and converts every file once. I add up the time per file, without the start of the process. In five rounds, blood-docx ran 15 times, Xberg 10 times and markitdown 5 times, and I show the middle value. blood-docx took 0.55 to 0.63 s, Xberg 1.73 to 1.92 s and markitdown 81 to 83 s.
- **Versions:** {{versions}}.
- **Run it yourself:** `python bench/speed-all-files.py files.txt` in the [repository](https://github.com/aloki-alok/blood-docx). The text file holds one .docx path per line.

Xberg's Markdown is a little different from blood-docx's, so that race is not for identical output.

On an Apple M5 laptop, with a 30 KB document full of tables, the blood-docx process uses 41 MB of memory and markitdown uses 405 MB.

## The race in the launch video

On an Apple M5 laptop, markitdown took 8.8 seconds to turn 350 Word files into Markdown, and blood-docx took 0.28 seconds. The video shows this run, so its numbers differ from the Linux ones above.

- **Files:** the first 350 by name from the same test suites, out of the files that both tools read. I left out every file that took markitdown more than 5 seconds, which helps markitdown.
- **Method:** three rounds, one tool at a time. blood-docx took 0.25 to 0.28 seconds and markitdown 8.7 to 8.8 seconds, and the video shows the round where blood-docx was slowest. Here the time includes the start of the process and writing every file. blood-docx ran in Node.js and markitdown in Python.
- **Versions:** blood-docx 0.2.0 and markitdown 0.1.10.

## Excel and PowerPoint, in Python

I timed these the same way on the same Linux computer, in five rounds, with the Excel and PowerPoint files from the test suites of LibreOffice, Apache POI and python-pptx. Only files that all three read count.

| | Excel | PowerPoint |
|---|---|---|
| Files in the race | {{excel-files}} | {{powerpoint-files}} |
| blood-docx | {{excel-ours}} | {{powerpoint-ours}} |
| Xberg | {{excel-xberg}} | {{powerpoint-xberg}} |
| markitdown | {{excel-markitdown}} | {{powerpoint-markitdown}} |

The tools don't write the same text. Xberg stops at 100,000 cells in a sheet, which cut 3 of the files, and it leaves out speaker notes. blood-docx writes both in full.

## Word to HTML, in Node.js

These times come from an Apple M5 laptop.

![Time to convert 1,789 Word files to HTML: blood-docx 0.61 seconds, mammoth 8.45 seconds](../speed.svg)

| File | blood-docx | mammoth |
|---|---|---|
| Small, 7 KB | 0.41 ms | 4.0 ms |
| Medium, 30 KB | 7.1 ms | 146 ms |
| With pictures, 116 KB | 2.2 ms | 31 ms |
| All 1,789 files | 0.61 s | 8.45 s |

- Across those files the middle result is 13 times faster. The lowest is 4.9 times, and mammoth never wins.
- The first call in a new process, loading included, is 2.5 to 16 times faster.
- In Chromium, WebKit and Firefox it is 5 to 10 times faster after the first call, on four files.
- On a 355 KB file the process peaks at 97 MB of memory, and with mammoth at 893 MB.

## Is it fast because of Blood?

Mostly it is the design. blood-docx reads the file once and writes the result as it goes. mammoth builds several trees in memory.

I wrote [the same design in Rust](https://github.com/aloki-alok/blood-docx/tree/v0.1.0/rival-rust) to check. Against version 0.1.0, on 7 files, Rust takes 0.97 of Blood's time, which is a tie.

| | Who wins |
|---|---|
| Long text | Rust, by up to 14% |
| Files with pictures | Blood, by up to 16% |
| Memory | Rust uses less |

So Blood is not faster than Rust. Xberg is a different program, so its race says nothing about the two languages.

## Where another tool wins

- **File types.** blood-docx reads Word, Excel (.xlsx, .xlsm) and PowerPoint (.pptx). It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. markitdown and Xberg also read PDF and more.
- **Download size in the browser.** A bundled page downloads 215 KB gzipped, down from 449 KB in 0.1.0. mammoth is 100 KB.
- **Python on Windows.** blood-docx runs WebAssembly there. I timed that engine on Linux: the middle result is about 11 times faster than mammoth, against 37 times for native code. The first call in a process can be slower than mammoth.
