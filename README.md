![blood-docx: Word files to HTML and Markdown](docs/banner.svg)

# blood-docx

Turns Word files (.docx) into clean Markdown or HTML, for Python, Node.js, the browser and the command line. Written in [Blood](https://blood-lang.org).

[Try it in your browser](https://aloki-alok.github.io/blood-docx/) (your file never leaves it), or run it on a file:

```sh
uvx blood-docx report.docx
npx blood-docx report.docx
```

- **Markdown for agents.** The same layout as [markitdown](https://github.com/microsoft/markitdown), about 65 times faster. It keeps the spaces between words that markitdown drops, and turns equations into LaTeX.
- **HTML for pages.** The same HTML as [mammoth](https://github.com/mwilliamson/mammoth.js), about 15 times faster in Node.js and 24 times in Python.
- **Safe with files from strangers.** Zip bombs and broken files are refused with an error, and we damaged thousands of files at random without a crash.

## Install

```sh
pip install blood-docx
npm install blood-docx
```

Programs for macOS and Linux are on the [releases page](https://github.com/aloki-alok/blood-docx/releases).

## Use it

```python
import blood_docx

result = blood_docx.convert_to_markdown("report.docx")
print(result.value)
```

```js
import { convertToMarkdown, convertToHtml } from "blood-docx";

const { value, messages } = await convertToMarkdown({ path: "report.docx" });
```

On the command line, add `--html` or `--text` for HTML or plain text, and `-o report.md` to write a file.

`value` is the text. `messages` lists what it couldn't map, such as a style it doesn't know.

If you use mammoth for Node.js today, change the `require` line. These work the same way: `convertToHtml`, `extractRawText`, `readEmbeddedStyleMap`, `images`, and the options `styleMap`, `includeDefaultStyleMap`, `includeEmbeddedStyleMap`, `ignoreEmptyParagraphs`, `idPrefix`, `convertImage` and `externalFileAccess`.

These are not supported: `transformDocument`, `prettyPrint`, `embedStyleMap` and `transforms`. The two options fail with an error, so nothing changes without you knowing.

Three small things differ. The warning for a broken style map line is worded differently. A file with control characters in its text is refused, and mammoth reads it. `convertImage` must return HTML text, so wrap it in `images.imgElement` as mammoth's docs do.

In Python the names are the same as in mammoth for Python: `convert_to_html`, `extract_raw_text`, `read_embedded_style_map` and `images.img_element`. `transform_document` and `embed_style_map` are not supported.

`convert_to_markdown` is ours, not mammoth's. mammoth has a Markdown mode too, and its output looks different.

**The HTML is not sanitized**, and mammoth's isn't either. Text and attributes are escaped, but a link in the document can still point at `javascript:`. If strangers upload the files, run the HTML through a sanitizer such as DOMPurify.

## How close is it to mammoth?

mammoth's own test file for its public functions has 51 tests. 44 pass here. The other 7 test the missing functions and the wording of one warning.

We compared both packages on 1,834 Word files: mammoth's own 17 test files, and the test files of LibreOffice, Apache POI and pandoc.

| Result | Files |
|---|---|
| Same HTML and same messages | 1,805 |
| Both refuse the file | 24 |
| Only blood-docx reads it | 3 |
| Only mammoth reads it | 1 |
| Different HTML | 1 |

The one that differs stores its file names in a rare zip field that we ignore.

Those files come from test suites, so we also made 9,000 random documents that mix tables, lists, links, notes and text boxes: 8,953 gave the same HTML. The other 47 mix things Word rarely writes, such as a link left open inside a text box.

mammoth also exists for Python, and the two versions disagree on a few files. Ours follows the JavaScript one. Against mammoth for Python, 1,776 of 1,817 files give the same HTML.

## How close is the Markdown to markitdown?

| Result | Files |
|---|---|
| Same Markdown | 1,728 |
| Both refuse the file | 23 |
| Only blood-docx reads it | 5 |
| Only markitdown reads it | 2 |
| Different Markdown | 59 |

The 59 differ for three reasons:

- **18 files have a space or line break inside bold or italic.** markitdown drops it and joins the words: `ALLPRODUCTION EMPLOYEES`, `from 20to 27 September`. We keep it. All of these are real files from the LibreOffice and Apache POI test sets.
- **38 files have equations.** markitdown escapes the underscore in a subscript, so `\sum_{i}` comes out as `\sum\_{i}`, and it drops every equation in 8 of 46 files. We write 154 equations from those files, and KaTeX reads all of them.
- **3 files are rare cases:** double strikeout, a deleted paragraph mark in a footnote, and a picture with a Unicode path.

Like markitdown, we leave `$`, `|` and `<` in normal text as they are, and a picture becomes a short link without its data.

## How fast is the Markdown?

Python 3.13 on an Apple M5. The middle result of 15 to 200 runs, each tool alone in its own process:

| File | blood-docx | [Kreuzberg](https://github.com/kreuzberg-dev/kreuzberg) (Rust) | markitdown |
|---|---|---|---|
| Small, 7 KB | 0.14 ms | 0.98 ms | 30 ms |
| Medium, 30 KB | 3.9 ms | 7.0 ms | 882 ms |
| With pictures, 181 KB | 0.96 ms | 2.3 ms | 154 ms |

The medium file is one long document full of tables, which is why markitdown is so slow on it. Over all 1,787 files that both read, the middle result is 66x to 79x, depending on how busy the machine is. Kreuzberg's Markdown is a little different from ours, so that race is not for identical output. markitdown and Kreuzberg read many other formats, such as PDF. We read Word, Excel (.xlsx) and PowerPoint (.pptx). These timings are for Word files.

Python threads run side by side, because the engine works outside the interpreter lock: 4 threads give about 3.5 times the work on the medium file.

## How fast is the HTML?

![Time to convert 1,789 Word files: blood-docx 0.46 s, mammoth 7.00 s](docs/speed.svg)

These are for Node.js:

| File | blood-docx | mammoth | Faster |
|---|---|---|---|
| Small, 7 KB | 0.54 ms | 6.2 ms | 11x |
| Medium, 30 KB | 6.2 ms | 142 ms | 23x |
| With pictures, 116 KB | 1.7 ms | 32 ms | 18x |

Across all 1,789 files that both packages read, the median is 14x, the worst is 3.5x, and mammoth never wins. The first call in a new process, loading included, is 3x to 17x faster. On a 355 KB file the process peaks at 103 MB, and mammoth's at 889 MB.

**In the browser it's a bigger download:** 192 KB gzipped, against 100 KB for mammoth. After the first call it's 11x to 15x faster there, on three files in Chromium, WebKit and Firefox. If your users convert one small file, mammoth is the better pick.

**Is it fast because of Blood?** Mostly it's the design: it reads the file once and writes the HTML as it goes. We wrote [the same design in Rust](https://github.com/aloki-alok/blood-docx/tree/v0.1.0/rival-rust) to check. On 7 files Rust takes 0.97 of Blood's time on average, which is a tie. Rust is up to 14% faster on long text, Blood is up to 16% faster on files with pictures, and Rust uses less memory.

## Bad files

Zip bombs, entity bombs, cut files and 100,000 nested tables are refused with an error. We also damaged 7,481 copies of those files at random: none crashed it, and none took over 5 seconds.

A file is refused if one part is over 256 MB unpacked, all parts together are over 2 GB (1 GB for Excel and PowerPoint), text boxes nest more than 50 deep, or XML tags nest more than 256 deep. The deepest of our real files goes 30 deep. An Excel or PowerPoint file is also refused if a sheet has more than 4,000,000 filled cells, or if its output passes 256 MB. A Word file can carry its own style map, so pass `includeEmbeddedStyleMap: false` for files from strangers.

## Where it runs

| | Engine |
|---|---|
| Python on macOS 15 or later, and on Linux with glibc 2.28 or later | Native code |
| Python on Windows | WebAssembly, through wasmtime. About 10 times faster than mammoth on most files, but the first call can be slower |
| Node.js 20 or later, and browsers | WebAssembly |

On older macOS, musl Linux and other systems, install `blood-docx[wasm]`. If a Python process forks during a conversion, the fork waits until the conversion ends. The WebAssembly engine in Python does not support forks.

## Run the checks yourself

```sh
tools/build.sh
node --test npm/test/*.test.js
tools/wheel.sh macos-arm64 macosx_15_0_arm64 dylib
```

| Check | Command |
|---|---|
| Same HTML as mammoth | `node bench/compare-html.cjs <mammoth folder> default <folder of .docx files>` |
| Same Markdown as markitdown | `python bench/compare-markdown.py <list of files> 0 1 <file for the odd ones>` |
| HTML speed on many files | `node bench/speed-html.cjs <mammoth folder> <list of files>` |
| Markdown speed on many files | `python bench/speed-all-files.py <list of files>` |
| Markdown speed and memory on one file | `python bench/speed-one-file.py <.docx files>` |
| Random documents | `node tests/fuzz.cjs <mammoth folder> 1 3000` |
| Broken and hostile files | `node tests/hostile.cjs <mammoth folder> <list of files> 5` |

A list is a text file with one .docx path per line. You need Blood 0.0.30, Node.js and uv. `tools/build.sh` fetches the linker and the other build tools at fixed versions.

## Thanks

The conversion rules, the built-in style map and the warning texts follow mammoth by Michael Williamson, and the Markdown layout follows Microsoft's markitdown.

## Licence

MIT. The code we build on is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This project is not affiliated with Anomaly, who make Blood, or with Microsoft.
