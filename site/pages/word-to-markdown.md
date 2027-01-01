---
title: Convert Word to Markdown for LLMs and agents
description: blood-docx gives the same Markdown as Microsoft's markitdown on 1,728 of 1,817 Word files, about {{markitdown-middle}} times faster, and keeps spaces and equations that markitdown loses.
---
# Convert Word to Markdown for LLMs and agents

blood-docx turns a Word file into the same Markdown layout as Microsoft's [markitdown](https://github.com/microsoft/markitdown), about {{markitdown-middle}} times faster. Headings, lists, tables and links stay. Fonts and colours go.

```sh
uvx blood-docx report.docx > report.md
```

## Words stay apart

Word often stores the space between two words as bold or italic. markitdown 0.1.10 drops that space, and the two words become one.

| In the Word file | markitdown | blood-docx |
|---|---|---|
| ALL PRODUCTION EMPLOYEES | ALLPRODUCTION EMPLOYEES | ALL PRODUCTION EMPLOYEES |
| from 20 to 27 September | from 20to 27 September | from 20 to 27 September |
| Axis 2.0, JAX-WS | Axis 2.0,JAX-WS | Axis 2.0, JAX-WS |

A search for "production" misses the first one, and a model has to guess at the second.

## How close is it to markitdown?

We ran both on 1,817 Word files from the test suites of mammoth, LibreOffice, Apache POI and pandoc.

| Result | Files |
|---|---|
| Same Markdown | 1,728 |
| Different Markdown | 59 |
| Both refuse the file | 23 |
| Only blood-docx reads it | 5 |
| Only markitdown reads it | 2 |

The 59 differ for these reasons:

- **38 have equations.** markitdown escapes the underscore of a subscript, which breaks the LaTeX. It writes no equation at all in 8 of 46 files. See [Word equations to LaTeX](../word-equations-to-latex/).
- **18 have a space or line break inside bold or italic,** as in the table above.
- **3 are rare cases:** double strikeout, a deleted paragraph mark in a footnote, and a picture with an unusual file name.

Speed and method are in the [benchmarks](../benchmarks/).

## When markitdown is the better pick

It also reads PDF, old .xls files, web pages and more. blood-docx reads Word, [Excel](../excel-to-markdown/) (.xlsx, .xlsm) and PowerPoint (.pptx). If you have other kinds of files, keep markitdown for those.

## What neither of them does

`$`, `|` and `<` in normal text are not escaped. A picture becomes a short link without its data, so a model does not see it.
