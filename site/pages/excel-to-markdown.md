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

- **Number formats.** Numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135. The currency sign, thousands commas and percent sign stay.
- **Dates.** A date comes out as year-month-day, so 1 Mar 2027 becomes 2027-03-01.
- **The first row.** It becomes the header of the table.
- **Merged cells.** The text sits in the first cell, and the other cells are empty.
- **Formulas.** You get the value that the file saved, as in the total of reams. The price total was never saved, so the formula itself comes out.
- **Hidden sheets.** They come out too. Delete them first if the reader should not see them.

## Limits

It does not read .xls, .xlsb or encrypted files. Charts, pictures, text boxes and comments in a workbook are left out.

A few cells come out differently from the way Excel shows them:

- A fraction format prints a fraction only when the fraction is exact. Otherwise you get the stored number.
- If a format would show nothing, such as `;;;`, you get the stored number.
- A format that shows words or a dash, such as a dash for zero, comes out as those words.
- A zero in a format with only `#` digits, such as `$#`, comes out as `$0`.
- A fraction format with a percent sign or scaling commas gives the stored number. So does a format with more than 8 of those signs.
- A shared formula cell with no saved value stays empty, and you get a warning.
- Cells past column XFD or row 1,048,576 are left out.
- Bubble sizes in bubble charts are left out.

The [docs](../docs/) show how to call it from Python and Node.js.
