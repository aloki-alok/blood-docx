---
title: Benchmarks: blood-docx, markitdown, mammoth, Kreuzberg
description: How fast blood-docx converts Word files next to markitdown, mammoth and Kreuzberg, how we measured it, and where another tool wins.
---
# Benchmarks

All numbers come from one Apple M5 laptop. The scripts are in the [repository](https://github.com/aloki-alok/blood-docx), so you can run them on your own files.

## Word to Markdown, in Python

Python 3.13. Each tool runs alone in its own process, and the number is the middle of 15 to 200 runs.

| File | blood-docx | Kreuzberg (Rust) | markitdown |
|---|---|---|---|
| Small, 7 KB | 0.14 ms | 0.98 ms | 30 ms |
| Medium, 30 KB | 3.9 ms | 7.0 ms | 882 ms |
| With pictures, 181 KB | 0.96 ms | 2.3 ms | 154 ms |

Over 1,787 files, the middle result against markitdown is 66x to 79x, and it moves with how busy the laptop is. Kreuzberg's Markdown is a little different from ours, so that race is not for identical output. Both other tools read many more formats.

On the medium file the process uses 43 MB of memory, and with markitdown 450 MB.

## Word to HTML, in Node.js

| File | blood-docx | mammoth |
|---|---|---|
| Small, 7 KB | 0.54 ms | 6.2 ms |
| Medium, 30 KB | 6.2 ms | 142 ms |
| With pictures, 116 KB | 1.7 ms | 32 ms |
| All 1,789 files | 0.46 s | 7.00 s |

![Time to convert 1,789 Word files: blood-docx 0.46 seconds, mammoth 7.00 seconds](../speed.svg)

The middle result is 14x and the lowest is 3.5x. The first call in a new process, loading included, is 3x to 17x faster. In Chromium, WebKit and Firefox it's 6x to 15x.

## Is it fast because of Blood?

Mostly it's the design. It reads the file once and writes the result as it goes, where mammoth builds several trees in memory. We wrote the same design in Rust to check. On 7 files Rust takes 0.97 of Blood's time, which is a tie: Rust is up to 14% faster on long text, Blood is up to 16% faster on files with pictures, and Rust uses less memory.

Compiled code without a garbage collector gives the rest. So "faster than mammoth" holds, and "Blood is faster than Rust" doesn't.

## Where another tool wins

- **Download size in the browser.** We need 172 KB gzipped, and mammoth 100 KB.
- **Other file types.** We read .docx only.
- **Python on Windows.** It runs WebAssembly there. The middle result is still about 10 times faster than mammoth, but on some files the first call is slower.
