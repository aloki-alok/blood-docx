# Notes for agents

blood-docx turns Word, Excel and PowerPoint files into Markdown, HTML and plain text. The engine is written in Blood, in `src/`. `npm/` runs it as WebAssembly and `python/` runs it as a native library. `bench/` compares speed and output with other tools, `tests/` tries to break it, and `site/` is the website.

| Work | File |
|---|---|
| Zip and XML parts | `src/parts.blood`, `src/tree.blood`, `src/reader.blood` |
| Telling Excel and PowerPoint from Word | `src/office.blood` |
| Excel sheets | `src/sheets.blood` |
| Excel number and date formats | `src/numbers.blood` |
| PowerPoint slides | `src/slides.blood` |
| Charts and diagrams on slides | `src/charts.blood` |
| Markdown, HTML and text for Excel and PowerPoint | `src/writer.blood` |
| Word rules and styles | `src/body.blood`, `src/rules.blood`, `src/symbols.blood` |
| HTML writer | `src/html.blood`, `src/convert.blood` |
| Markdown writer | `src/markdown.blood` |
| Equations to LaTeX | `src/math.blood` |
| Functions that other languages call | `src/wasm.blood` |

1. Build with `tools/build.sh`. It needs the Blood version in `package.blood`, Node.js and uv. The linker, binaryen and zopfli have fixed versions in `tools/`.
2. Test with `blood test` and `node --test npm/test/*.test.js`.
3. Build a Python wheel with `tools/wheel.sh`, install it, then run `python -m pytest python/tests`.

- The HTML must match mammoth for JavaScript. The Markdown follows markitdown's layout, and never drops text to match it.
- Every loop over a document must stay linear. `tests/hostile.cjs` and `tests/hostile-office.cjs` hold the files that try to break this.
- If one part of a release fails, re-run only the failed jobs, so every registry gets the files from the same build. A full re-run stops when the version is already published.
- Write no comments in code. Put the reason in a name, a test or the commit message.
