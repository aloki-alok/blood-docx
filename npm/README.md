# blood-docx

Turns Word files (.docx) into clean Markdown or HTML, in Node.js and the browser. No dependencies.

```sh
npx blood-docx report.docx > report.md
```

```js
import { convertToMarkdown, convertToHtml } from "blood-docx";

const { value, messages } = await convertToMarkdown({ path: "report.docx" });
```

In the browser, pass `{ arrayBuffer }` instead of `{ path }`. It needs Chrome 103, Firefox 113, Safari 16.4 or newer.

- The Markdown has markitdown's layout. Equations come out as LaTeX.
- The HTML is the same as mammoth's, about 15 times faster. If you use mammoth, change the `require` line: `convertToHtml`, `extractRawText`, `readEmbeddedStyleMap`, `images` and the options work the same way.
- `transformDocument`, `prettyPrint` and `embedStyleMap` are not supported.
- It's 192 KB gzipped, against 100 KB for mammoth.
- The HTML is not sanitized. If strangers upload the files, run it through DOMPurify or similar.

The [documentation](https://github.com/aloki-alok/blood-docx#readme) has the comparison with mammoth and markitdown, the limits and the speed on real files. You can [try it in your browser](https://aloki-alok.github.io/blood-docx/).
