---
title: Convert Word to Markdown for LLMs and agents
description: How blood-docx compares with Microsoft's markitdown on 1,817 Word files: the same Markdown on 1,728, about 65 times faster, with the lost spaces and equations fixed.
---
# Convert Word to Markdown for LLMs and agents

An agent reads a Word file best as Markdown: headings, lists, tables and links stay, and Word's fonts and colours go.

```sh
uvx blood-docx report.docx > report.md
```

The layout is the same as Microsoft's [markitdown](https://github.com/microsoft/markitdown), so you can swap one for the other and keep your prompts. We ran both on 1,817 Word files from the test suites of mammoth, LibreOffice, Apache POI and pandoc.

| Result | Files |
|---|---|
| Same Markdown | 1,728 |
| Different Markdown | 59 |
| Both refuse the file | 23 |
| Only blood-docx reads it | 5 |
| Only markitdown reads it | 2 |

## Words stay apart

Word often stores the space between two words as bold or italic. markitdown 0.1.10 drops that space, and the two words become one. It happened in 18 of the 1,817 files:

| In the Word file | markitdown | blood-docx |
|---|---|---|
| ALL PRODUCTION EMPLOYEES | ALLPRODUCTION EMPLOYEES | ALL PRODUCTION EMPLOYEES |
| from 20 to 27 September | from 20to 27 September | from 20 to 27 September |
| Axis 2.0, JAX-WS | Axis 2.0,JAX-WS | Axis 2.0, JAX-WS |

A search for "production" misses the first one, and a model has to guess at the second.

## Equations stay correct

38 of the 59 files differ because of equations. markitdown escapes the underscore of a subscript, which breaks the LaTeX, and writes no equation at all in 8 of 46 files. See [Word equations to LaTeX](../word-equations-to-latex/).

The last 3 files are rare cases: double strikeout, a deleted paragraph mark in a footnote, and a picture with an unusual file name.

## It's about 65 times faster

That's the middle result over the 1,787 files that both read, in Python on an Apple M5. A 30 KB document full of tables takes 3.9 ms, and 882 ms in markitdown. The [benchmarks](../benchmarks/) have the details.

## When markitdown is the better pick

It also reads PDF, PowerPoint, Excel, web pages and more. blood-docx reads .docx files only. If you have many kinds of files, keep markitdown and send just the Word files here.

## What neither of them does

`$`, `|` and `<` in normal text are not escaped. A picture becomes a short link without its data, so a model doesn't see it.
