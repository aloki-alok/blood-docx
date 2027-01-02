# blood-docx

Turns Word (.docx), Excel (.xlsx, .xlsm) and PowerPoint (.pptx) files into clean Markdown or HTML, in Node.js and the browser. No dependencies.

```sh
npx blood-docx report.docx > report.md
```

```js
import { convertToMarkdown, convertToHtml } from "blood-docx";

const { value, messages } = await convertToMarkdown({ path: "report.docx" });
```

In the browser, pass `{ arrayBuffer }` instead of `{ path }`. It needs Chrome 103, Firefox 113, Safari 16.4 or newer.

- The Markdown has markitdown's layout. Word equations come out as LaTeX.
- For Word files, the HTML is the same as mammoth's, about 13 times faster. If you use mammoth, change the `require` line: `convertToHtml`, `extractRawText`, `readEmbeddedStyleMap`, `images` and the options work the same way.
- `transformDocument`, `prettyPrint` and `embedStyleMap` are not supported.
- Numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135.
- It also reads the macro and template versions, such as .docm, .xltx and .ppsx, and never runs the macros.
- It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. It leaves out comments, page headers and footers, and the charts, pictures and text boxes in Excel files.
- It's 215 KB gzipped, against 100 KB for mammoth.
- The HTML is not sanitized. If strangers upload the files, run it through DOMPurify or similar.

The [documentation](https://github.com/aloki-alok/blood-docx#readme) has the comparison with mammoth and markitdown, the limits and the speed on real files. You can [try it in your browser](https://aloki-alok.github.io/blood-docx/).
