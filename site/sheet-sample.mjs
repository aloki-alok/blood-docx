import { createRequire } from "node:module";
const { xlsx, row, inline, number } = createRequire(import.meta.url)("../npm/test/office.js");

const dollars = 1, day = 2, percent = 3;
const formula = (at, text, saved, style = 0) => `<c r="${at}" s="${style}"><f>${text}</f>${saved === undefined ? "" : `<v>${saved}</v>`}</c>`;
const line = (at, item, date, reams, price, discount) =>
  row(inline(item, `A${at}`), number(date, day, `B${at}`), number(reams, 0, `C${at}`), number(price, dollars, `D${at}`), number(discount, percent, `E${at}`));

export const sheetFile = () => xlsx(
  [
    {
      name: "Orders",
      rows: [
        row(inline("Harbour Street print shop", "A1")),
        row(...["Item", "Ordered", "Reams", "Price", "Discount"].map((name, i) => inline(name, `${"ABCDE"[i]}2`))),
        line(3, "Cotton paper, A3", 46447, 12, 48, 0.05),
        line(4, "Cotton paper, A4", 46454, 30, 31, 0.1),
        row(inline("Total", "A5"), formula("C5", "SUM(C3:C4)", 42), formula("D5", "SUM(D3:D4)", undefined, dollars)),
      ].join(""),
      after: '<mergeCells count="1"><mergeCell ref="A1:E1"/></mergeCells>',
    },
    { name: "Old prices", state: "hidden", rows: row(inline("Item"), inline("Price")) + row(inline("Cotton paper, A3"), number(45, dollars)) },
  ],
  { formats: [[164, '"$"#,##0'], [165, "d mmm yyyy"], [166, "0%"]], styles: [0, 164, 165, 166] },
);

export const sheetAsSeen = `| | A | B | C | D | E |
|---|---|---|---|---|---|
| 1 | Harbour Street print shop (A1 to E1, merged) | | | | |
| 2 | Item | Ordered | Reams | Price | Discount |
| 3 | Cotton paper, A3 | 1 Mar 2027 | 12 | $48 | 5% |
| 4 | Cotton paper, A4 | 8 Mar 2027 | 30 | $31 | 10% |
| 5 | Total | | =SUM(C3:C4) | =SUM(D3:D4) | |`;
