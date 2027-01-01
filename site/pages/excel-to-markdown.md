---
title: Convert Excel to Markdown for LLMs and agents
description: One small Excel sheet and the Markdown that blood-docx writes for it, with its dates, percentages, merged cells, formulas and hidden sheets.
---
# Convert Excel to Markdown

blood-docx turns each sheet of an .xlsx or .xlsm file into a heading and a table. No copy of Excel is needed.

```sh
uvx blood-docx march-order.xlsx > march-order.md
```

## The sheet

This is [march-order.xlsx](../march-order.xlsx). The table shows what was typed in each cell. A second sheet is hidden.

{{sheet-seen}}

## The Markdown

```
{{sheet-markdown}}
```

## What happened to each part

- **Number formats.** A date comes out as year-month-day, so 1 Mar 2027 becomes 2027-03-01. The money and percent signs stay.
- **The first row.** It becomes the header of the table.
- **Merged cells.** The text sits in the first cell, and the other cells are empty.
- **Formulas.** You get the value that the file saved, as in the total of reams. The price total was never saved, so the formula itself comes out.
- **Hidden sheets.** They come out too. Delete them first if the reader should not see them.

## What it does not read

It does not read .xls, .xlsb or encrypted files. Charts, pictures, text boxes and comments in a workbook are left out.

The [docs](../docs/) show how to call it from Python and Node.js.
