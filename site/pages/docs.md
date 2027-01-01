---
title: blood-docx docs: Python, Node.js, browser and command line
description: How to install blood-docx and convert Word files to Markdown, HTML or plain text, with every function, option and limit.
---
# Convert a Word file

Pick where you work. Each one reads a .docx file and gives you Markdown, HTML or plain text.

## On the command line

```sh
uvx blood-docx report.docx
npx blood-docx report.docx
```

| Option | What you get |
|---|---|
| `--markdown` | Markdown. This is the default |
| `--html` | HTML |
| `--text` | Plain text |
| `-o report.md` | The result in a file instead of on the screen |
| `-` in place of the file name | The Word file is read from standard input |

Warnings go to standard error, so a pipe gets only the text.

## In Python

```sh
pip install blood-docx
```

```python
import blood_docx

result = blood_docx.convert_to_markdown("report.docx")
print(result.value)
for message in result.messages:
    print(message.type, message.message)
```

You can pass a path, bytes or an open file.

| Function | Returns |
|---|---|
| `convert_to_markdown(file)` | Markdown |
| `convert_to_html(file)` | HTML |
| `extract_raw_text(file)` | Plain text |
| `read_embedded_style_map(file)` | The style map stored in the file, or `None` |

A file that isn't a valid Word file raises `blood_docx.ConversionError`. A path that doesn't exist raises `FileNotFoundError`.

## In Node.js

```sh
npm install blood-docx
```

```js
import { convertToMarkdown } from "blood-docx";

const { value, messages } = await convertToMarkdown({ path: "report.docx" });
```

`{ buffer }` works too, and so does `require("blood-docx")`. The functions are `convertToMarkdown`, `convertToHtml`, `extractRawText` and `readEmbeddedStyleMap`.

## In the browser

Use the same npm package with your bundler, and pass the file's bytes:

```js
const { value } = await convertToMarkdown({ arrayBuffer: await file.arrayBuffer() });
```

The download is 192 KB gzipped. It needs Chrome 103, Firefox 113, Safari 16.4 or newer.

## Change how styles are mapped

A style map says which HTML a Word style becomes. The rules are the same as mammoth's:

```js
await convertToHtml({ path: "report.docx" }, {
  styleMap: ["p[style-name='Warning'] => div.warning > p:fresh", "b => em"],
});
```

In Python, pass `style_map` as text with one rule per line.

## Handle pictures yourself

Pictures go into the HTML as data URIs. To store them somewhere else, pass a converter. `save` is your own function: it stores the bytes and returns the address.

```js
import { convertToHtml, images } from "blood-docx";

await convertToHtml({ path: "report.docx" }, {
  convertImage: images.imgElement(async (image) => ({ src: await save(await image.readAsBuffer()) })),
});
```

In Markdown, a picture becomes a short link without its data.

## Limits

A file is refused with an error when:

- one part is over 256 MB unpacked, or all parts together are over 2 GB
- XML tags nest more than 256 deep, or text boxes nest more than 50 deep
- the XML is broken, or the text holds control characters

**The HTML is not sanitized.** A link in a document can point at `javascript:`. If strangers upload the files, run the HTML through a sanitizer such as DOMPurify, and turn embedded style maps off with `includeEmbeddedStyleMap: false`.

## Where it runs

| System | Engine |
|---|---|
| Python on macOS 15 or later | Native code |
| Python on Linux with glibc 2.28 or later | Native code |
| Python on Windows | WebAssembly |
| Node.js 20 or later, and browsers | WebAssembly |

On other systems, such as Alpine Linux or macOS 14, install `blood-docx[wasm]`. To run it there without installing, use `uvx --from "blood-docx[wasm]" blood-docx report.docx`. If a Python process forks during a conversion, the fork waits until the conversion ends. The WebAssembly engine in Python does not support forks.
