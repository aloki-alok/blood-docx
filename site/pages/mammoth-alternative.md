---
title: A faster mammoth: Word to HTML with the same output
description: blood-docx gives the same HTML as mammoth on 1,805 of 1,834 Word files, about 15 times faster in Node.js. What to change, and what is missing.
---
# A faster mammoth, with the same HTML

If you use [mammoth](https://github.com/mwilliamson/mammoth.js) in Node.js, change one line:

```js
const mammoth = require("blood-docx");

mammoth.convertToHtml({ path: "report.docx" }).then(({ value }) => console.log(value));
```

Style maps, image converters, warnings and options work the same way. In Python, `blood_docx.convert_to_html` replaces `mammoth.convert_to_html`.

## How close is it?

We ran both npm packages on 1,834 Word files and compared the HTML and every warning.

| Result | Files |
|---|---|
| Same HTML and same warnings | 1,805 |
| Both refuse the file | 24 |
| Only blood-docx reads it | 3 |
| Only mammoth reads it | 1 |
| Different HTML | 1 |

We also made 9,000 random documents, and 8,953 gave the same HTML. mammoth's own test file for its public functions has 51 tests, and 44 pass.

## How much faster?

| File, in Node.js | blood-docx | mammoth |
|---|---|---|
| Small, 7 KB | 0.54 ms | 6.2 ms |
| Medium, 30 KB | 6.2 ms | 142 ms |
| With pictures, 116 KB | 1.7 ms | 32 ms |

Over 1,789 files, mammoth never wins. On a 355 KB file the process peaks at 103 MB, and with mammoth at 889 MB.

## What is missing

- `transformDocument`, `prettyPrint`, `embedStyleMap` and `transforms`. The first two fail with an error, so you'll notice.
- mammoth's own `convertToMarkdown`. Ours gives a different layout, the one markitdown uses.
- A file with control characters in its text is refused here, and mammoth reads it.

## When mammoth is the better pick

It's 100 KB gzipped in the browser, and blood-docx is 172 KB. If your page converts one small file, mammoth loads sooner. It also has more than ten years of use behind it, and this project is new.
