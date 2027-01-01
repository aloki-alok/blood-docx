---
title: Convert Word equations to LaTeX
description: blood-docx turns the equations in a Word file into LaTeX inside the Markdown. All 154 equations from 46 test files are valid in KaTeX.
---
# Convert Word equations to LaTeX

Word keeps an equation in its own format, called OMML. Most converters skip it or break it. blood-docx writes it as LaTeX, in place, inside the Markdown:

```sh
uvx blood-docx homework.docx
```

An equation in a line of text gets one dollar sign on each side. An equation on its own line gets two:

```
The area is $\pi r^{2}$, and the sum is

$$\sum_{i=1}^{n} x_{i}$$
```

KaTeX, MathJax, Jupyter, Obsidian and GitHub all read this, and so do language models.

## How we checked it

46 files in the LibreOffice, Apache POI and pandoc test suites hold equations. We converted all of them and gave every equation to KaTeX, which refuses LaTeX that is not valid.

| | blood-docx | markitdown 0.1.10 |
|---|---|---|
| Equations KaTeX accepts | 154 | 106 |
| Equations KaTeX refuses | 0 | 2 |
| Files where no equation came out | 1 | 8 |

The one file without equations has broken XML, and we refuse it. In 21 of markitdown's equations the underscore is escaped, so `x_{i}` turns into `x\_{i}`. KaTeX accepts that, but it shows an underscore instead of a subscript.

## What it covers

Fractions, roots, powers and indices, sums and integrals with limits, brackets of any kind, matrices, aligned equation lists, accents, bars and braces, functions such as sin and log, Greek letters, and bold, script, fraktur and blackboard letters.

When an accent has no LaTeX command, its Unicode number is written above the letter, so nothing disappears without a trace.

## Good to know

- Equations come out in Markdown only. In HTML they are left out with a warning, as mammoth does.
- Equations made with the old Equation Editor or MathType are pictures inside the file. They come out as pictures.
