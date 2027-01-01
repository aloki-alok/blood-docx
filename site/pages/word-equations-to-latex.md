---
title: Convert Word equations to LaTeX
description: blood-docx turns the equations in a Word file into LaTeX inside the Markdown. All 154 equations it wrote from 46 test files are valid in KaTeX.
---
# Convert Word equations to LaTeX

blood-docx writes each Word equation as LaTeX, in place, inside the Markdown:

```sh
uvx blood-docx homework.docx
```

An equation in a line of text gets one dollar sign on each side. An equation on its own line gets two:

```
The area is $\pi r^{2}$, and the sum is

$$\sum_{i=1}^{n} x_{i}$$
```

KaTeX, MathJax, Jupyter, Obsidian and GitHub all read this, and so do language models.

## How I checked it

46 files in the LibreOffice, Apache POI and pandoc test suites hold equations. I converted them and gave every equation to KaTeX, which refuses LaTeX that is not valid.

| | blood-docx | markitdown 0.1.10 |
|---|---|---|
| Equations KaTeX accepts | 154 | 106 |
| Equations KaTeX refuses | 0 | 2 |
| Files where no equation came out | 1 | 8 |

- The one file without equations has broken XML, and blood-docx refuses it.
- In 21 of markitdown's equations the underscore is escaped, so `x_{i}` turns into `x\_{i}`. KaTeX accepts that, but shows an underscore instead of a subscript.

## What it covers

- Fractions, roots, powers and indices
- Sums and integrals with limits
- Brackets of any kind, matrices and aligned equation lists
- Accents, bars and braces
- Functions such as sin and log
- Greek, bold, script, fraktur and blackboard letters

An accent with no LaTeX command is written as its Unicode number above the letter, so nothing disappears.

## Limits

- Equations come out in Markdown only. In HTML they are left out with a warning, as mammoth does.
- Equations made with the old Equation Editor or MathType are pictures inside the file. They come out as pictures.
