---
title: blood-docx docs: Python, Node.js, browser and command line
description: How to install blood-docx and convert Word, Excel and PowerPoint files to Markdown, HTML or text, with every function, option and limit.
---
# Convert a Word, Excel or PowerPoint file

blood-docx reads .docx, .xlsx and .pptx files and gives you Markdown, HTML or plain text. It reads the macro and template versions too: .docm, .dotx, .dotm, .xlsm, .xltx, .xltm, .pptm, .potx, .ppsx and .ppsm. It never runs the macros. It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. To try it on a file, run one of these:

```sh
uvx blood-docx report.docx
npx blood-docx report.docx
```

| You work in | Install |
|---|---|
| The terminal | Nothing, use `uvx` or `npx` |
| Python | `pip install blood-docx` |
| Node.js or a browser | `npm install blood-docx` |

## Command line

| Option | What you get |
|---|---|
| `--markdown` | Markdown. This is the default |
| `--html` | HTML |
| `--text` | Plain text |
| `-o report.md` | The result in a file instead of on the screen |
| `-` in place of the file name | The file is read from standard input |

Warnings go to standard error, so a pipe gets only the text.

## Python

```python
import blood_docx

result = blood_docx.convert_to_markdown("report.docx")
print(result.value)
for message in result.messages:
    print(message.type, message.message)
```

You can pass a path, bytes or an open file. `messages` lists what could not be mapped, such as an unknown style.

Each function takes the file:

- `convert_to_markdown` returns Markdown.
- `convert_to_html` returns HTML.
- `extract_raw_text` returns plain text.
- `read_embedded_style_map` returns the style map stored in the file, or `None`.

A file it cannot read raises `blood_docx.ConversionError`. A path that does not exist raises `FileNotFoundError`.

## Node.js

```js
import { convertToMarkdown } from "blood-docx";

const { value, messages } = await convertToMarkdown({ path: "report.docx" });
console.log(value);
```

`{ buffer }` works too, and so does `require("blood-docx")`. The functions are `convertToMarkdown`, `convertToHtml`, `extractRawText` and `readEmbeddedStyleMap`.

## Browser

Use the same npm package with your bundler, and pass the file's bytes. Here `file` is a `File` from a file input:

```js
import { convertToMarkdown } from "blood-docx";

const { value } = await convertToMarkdown({ arrayBuffer: await file.arrayBuffer() });
```

The download is 215 KB gzipped. It needs Chrome 103, Firefox 113, Safari 16.4 or newer.

## What comes out of each file

| File | What you get | What is left out |
|---|---|---|
| Word | Headings, lists, tables, links, notes, pictures and equations | Headers, footers, and comments unless a style map adds them to the HTML |
| Excel | A heading and a table for each sheet, hidden sheets too | Charts, pictures, text boxes, comments, headers and footers |
| PowerPoint | Each slide in order, with titles, lists, tables, chart data and speaker notes | Comments, and the picture data |

Numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135. The same rule holds for chart numbers on slides.

The [Excel to Markdown](../excel-to-markdown/) page shows a sheet and its output.

### Number limits

- A fraction format prints a fraction only when the fraction is exact. Otherwise you get the stored number.
- If a format would show nothing, such as `;;;`, you get the stored number.
- A format that shows words or a dash, such as a dash for zero, comes out as those words.
- A zero in a format with only `#` digits, such as `$#`, comes out as `$0`.
- A length of time always comes out as hours, minutes and seconds. In the format `[mm]:ss`, a day and a half is `36:00:00`, where Excel shows `2160:00`.
- A fraction format with a percent sign or scaling commas gives the stored number. So does a format with more than 8 of those signs.
- A shared formula cell with no saved value stays empty, and you get a warning.
- Cells past column XFD or row 1,048,576 are left out.
- Bubble sizes in PowerPoint charts are left out.

## Change how styles are mapped

Style maps are for Word files. A style map says which HTML a Word style becomes. The rules are the same as mammoth's.

```js
import { convertToHtml } from "blood-docx";

const { value } = await convertToHtml({ path: "report.docx" }, {
  styleMap: ["p[style-name='Warning'] => div.warning > p:fresh", "b => em"],
});
```

In Python, pass the rules as text, one per line:

```python
import blood_docx

rules = "p[style-name='Warning'] => div.warning > p:fresh\nb => em"
result = blood_docx.convert_to_html("report.docx", style_map=rules)
```

## Handle pictures yourself

This is for Word files. In HTML, pictures go in as data URIs. To store them somewhere else, pass a converter. `save` is your own function: it stores the bytes and returns the address.

```js
import { convertToHtml, images } from "blood-docx";

const { value } = await convertToHtml({ path: "report.docx" }, {
  convertImage: images.imgElement(async (image) => ({ src: await save(await image.readAsBuffer()) })),
});
```

In Markdown, a picture becomes a short link without its data.

## Files from strangers

**The HTML is not sanitized.** A link in a document can point at `javascript:`. If strangers upload the files:

1. Run the HTML through a sanitizer such as DOMPurify.
2. Turn off style maps stored in the file, with `includeEmbeddedStyleMap: false` in JavaScript or `include_embedded_style_map=False` in Python.

A file is refused with an error when:

- one part is over 256 MB unpacked, or all parts together are over 2 GB (1 GB for Excel and PowerPoint)
- a sheet has more than 4,000,000 filled cells, or the output of an Excel or PowerPoint file passes 256 MB
- XML tags nest more than 256 deep, or text boxes nest more than 50 deep
- the XML is broken, or the text holds control characters

## Where it runs

- **Native code:** Python on macOS 15 or later, and on Linux with glibc 2.28 or later.
- **WebAssembly:** Python on Windows, Node.js 20 or later, and browsers.

On other systems, such as Alpine Linux or macOS 14, install `blood-docx[wasm]`. To run it there without installing, use `uvx --from "blood-docx[wasm]" blood-docx report.docx`.

If a Python process forks during a conversion, the fork waits until the conversion ends. The WebAssembly engine in Python does not support forks.
