---
title: A faster mammoth: Word to HTML with the same output
description: blood-docx gives the same HTML as mammoth on 1,805 of 1,834 Word files, about 15 times faster in Node.js. What to change, and what is missing.
---
# A faster mammoth, with the same HTML

For Word files, blood-docx gives the same HTML as [mammoth](https://github.com/mwilliamson/mammoth.js), about 15 times faster in Node.js. It also reads .xlsx, .xlsm and .pptx, which mammoth does not. Change the `require` line:

```js
const mammoth = require("blood-docx");

mammoth.convertToHtml({ path: "report.docx" }).then(({ value }) => console.log(value));
```

These work the same way: `convertToHtml`, `extractRawText`, `readEmbeddedStyleMap`, `images`, and the options `styleMap`, `includeDefaultStyleMap`, `includeEmbeddedStyleMap`, `ignoreEmptyParagraphs`, `idPrefix`, `convertImage` and `externalFileAccess`.

In Python, `blood_docx.convert_to_html` replaces `mammoth.convert_to_html`. The names `extract_raw_text`, `read_embedded_style_map` and `images.img_element` match too.

## How close is it?

We ran both npm packages on 1,834 Word files and compared the HTML and every warning.

| Result | Files |
|---|---|
| Same HTML and same warnings | 1,805 |
| Both refuse the file | 24 |
| Only blood-docx reads it | 3 |
| Only mammoth reads it | 1 |
| Different HTML | 1 |

- The one different file stores its file names in a rare zip field that we ignore.
- We also made 9,000 random documents, and 8,953 gave the same HTML. The other 47 mix things Word rarely writes.
- mammoth's own test file for its public functions has 51 tests, and 44 pass. The other 7 test the missing functions and the wording of one warning.
- mammoth for Python differs from mammoth for JavaScript on a few files, and we follow JavaScript. Against the Python one, 1,776 of 1,817 files give the same HTML.

Times per file and memory are in the [benchmarks](../benchmarks/).

## What is different

- The options `transformDocument` and `prettyPrint` fail with an error.
- `embedStyleMap` and `transforms` do not exist. In Python, `transform_document` and `embed_style_map` are missing.
- `convertImage` must return HTML text, so wrap it in `images.imgElement` as mammoth's docs do.
- `convertToMarkdown` is ours. It gives a different layout from mammoth's, the one markitdown uses.
- The warning for a broken style map line is worded differently.
- A file with control characters in its text is refused here, and mammoth reads it.

## When mammoth is the better pick

- **A small file in the browser.** mammoth is 100 KB gzipped and blood-docx is 196 KB, so mammoth loads sooner.
- **A long track record.** mammoth has more than ten years of use behind it. This project is new.
