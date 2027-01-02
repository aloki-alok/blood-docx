![blood-docx: Word, Excel and PowerPoint to Markdown and HTML](docs/banner.svg)

# blood-docx

Turns Word (.docx), Excel (.xlsx, .xlsm) and PowerPoint (.pptx) files into clean Markdown or HTML, for Python, Node.js, the browser and the command line. Written in [Blood](https://blood-lang.org).

[Try it in your browser](https://aloki-alok.github.io/blood-docx/) (your file never leaves it), or run it on a file:

```sh
uvx blood-docx report.docx
npx blood-docx report.docx
```

- **Markdown for agents.** The layout of [markitdown](https://github.com/microsoft/markitdown). On Word files it is about 83 times faster, keeps the spaces between words that markitdown drops, and turns equations into LaTeX.
- **HTML for pages.** For Word files, the same HTML as [mammoth](https://github.com/mwilliamson/mammoth.js), about 13 times faster in Node.js and 37 times in Python.
- **Numbers as stored.** Numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135.
- **Safe with files from strangers.** Zip bombs and broken files are refused with an error, and I damaged thousands of files at random without a crash.

## Install

```sh
pip install blood-docx
npm install blood-docx
```

Programs for macOS and Linux are on the [releases page](https://github.com/aloki-alok/blood-docx/releases).

## Which files it reads

| File | Extensions | Left out of the result |
|---|---|---|
| Word | .docx, .docm, .dotx, .dotm | Headers, footers, and comments unless a style map adds them to the HTML |
| Excel | .xlsx, .xlsm, .xltx, .xltm | Charts, pictures, text boxes, comments, headers and footers |
| PowerPoint | .pptx, .pptm, .potx, .ppsx, .ppsm | Comments, and the picture data |

It reads the text of a file with macros and never runs them. The packages and the command line go by what is inside the file, not by its name.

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

Coming from mammoth? Change the `require` line. The function names and most options are the same, in Python too. [What differs](https://aloki-alok.github.io/blood-docx/mammoth-alternative/) is a short list.

**The HTML is not sanitized**, and mammoth's isn't either. Text and attributes are escaped, but a link in the document can still point at `javascript:`. If strangers upload the files, run the HTML through a sanitizer such as DOMPurify.

## How fast is it?

![Time to convert 1,785 Word files to Markdown: blood-docx 0.58 s, Xberg 1.80 s, markitdown 81.9 s](docs/markdown-speed.svg)

| Word to Markdown, in Python | 1,785 files | On the middle file |
|---|---|---|
| blood-docx | 0.58 s | |
| [Xberg](https://github.com/xberg-io/xberg), written in Rust | 1.80 s | 3.1 times as long |
| [markitdown](https://github.com/microsoft/markitdown), by Microsoft | 81.9 s | 83 times as long |

The middle of at least five runs on an Intel Core i5-11400H with Linux. On the same computer, 900 Excel files take blood-docx 0.77 s, Xberg 4.39 s and markitdown 128 s. 755 PowerPoint files take 0.16 s, 0.68 s and 8.7 s.

![Time to convert 1,789 Word files to HTML: blood-docx 0.61 s, mammoth 8.45 s](docs/speed.svg)

**Is it fast because of Blood?** Mostly it's the design: it reads the file once and writes the result as it goes. I wrote [the same design in Rust](https://github.com/aloki-alok/blood-docx/tree/v0.1.0/rival-rust) to check, and it's a tie.

The [benchmarks page](https://aloki-alok.github.io/blood-docx/benchmarks/) has the method, the memory use and where another tool wins.

## Is the output the same?

These comparisons use Word files.

| Compared with | Files | Same output | Both refuse | Differs |
|---|---|---|---|---|
| mammoth for Node.js, HTML and messages | 1,834 | 1,805 | 24 | 5 |
| markitdown, Markdown | 1,817 | 1,728 | 23 | 66 |

Most of the 66 are equations, or spaces that markitdown drops. The [mammoth](https://aloki-alok.github.io/blood-docx/mammoth-alternative/) and [markitdown](https://aloki-alok.github.io/blood-docx/word-to-markdown/) pages list every difference.

## Limits

- It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. markitdown and Xberg also read PDF and more.
- It gives no warning when it leaves out a header, or an Excel chart, picture or comment.
- A bundled web page downloads 215 KB gzipped, against 100 KB for mammoth. It needs Chrome 103, Firefox 113, Safari 16.4 or newer.
- A fraction format prints a fraction only when it is exact. A format that would show nothing gives the stored number. A zero in a format such as `$#` comes out as `$0`.
- Cells past Excel's last column or row are left out, and so are bubble sizes in PowerPoint charts. The [docs](https://aloki-alok.github.io/blood-docx/docs/) list every number case.
- It refuses a file if one part is over 256 MB unpacked, or all parts together are over 2 GB (1 GB for Excel and PowerPoint). It also refuses XML that nests too deep.
- An Excel or PowerPoint file is refused if a sheet has more than 4,000,000 filled cells, or if its output passes 256 MB.
- Python runs native code on macOS 15 or later, and on Linux with glibc 2.28 or later. Windows runs WebAssembly. Elsewhere, install `blood-docx[wasm]`.

The [docs](https://aloki-alok.github.io/blood-docx/docs/) have every function and option.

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
| Broken and hostile Word files | `node tests/hostile.cjs <mammoth folder> <list of files> 5` |
| Broken and hostile Excel and PowerPoint files | `node tests/hostile-office.cjs <mammoth folder> <list of files> 5` |

A list is a text file with one .docx path per line. You need Blood 0.0.30, Node.js and uv. `tools/build.sh` fetches the linker and the other build tools at fixed versions.

## Help out

Want to read Excel charts, or warn people about what was left out? Pick an [open issue](https://github.com/aloki-alok/blood-docx/issues). [CONTRIBUTING.md](CONTRIBUTING.md) shows how to build it and where each part lives. A file that comes out wrong is just as useful: [send it in](https://github.com/aloki-alok/blood-docx/issues/new/choose).

## Thanks

The conversion rules, the built-in style map and the warning texts follow mammoth by Michael Williamson, and the Markdown layout follows Microsoft's markitdown.

## Licence

MIT. The code it builds on is listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). This project is not affiliated with Anomaly, who make Blood, or with Microsoft.
