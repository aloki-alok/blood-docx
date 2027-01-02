"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { convertToMarkdown, convertToHtml, extractRawText } = require("..");
const { zip, NAMESPACES } = require("./docx.js");
const { xlsx, P, shape, paragraph, row, inline, number, relations } = require("./office.js");

const markdown = async (buffer) => (await convertToMarkdown({ buffer })).value;
const one = (rows, options) => xlsx([{ name: "S", rows }], options);

test("each sheet is a heading and a table whose first row is the header", async () => {
  const file = xlsx([
    { name: "First", rows: row(inline("a"), inline("b")) + row(number(1), number(2)) },
    { name: "Second", rows: row(inline("c")) },
  ]);
  assert.equal(await markdown(file), "## First\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n## Second\n| c |\n| --- |");
  assert.equal((await convertToHtml({ buffer: file })).value,
    "<h2>First</h2><table><thead><tr><th>a</th><th>b</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table><h2>Second</h2><table><thead><tr><th>c</th></tr></thead></table>");
  assert.equal((await extractRawText({ buffer: file })).value, "First\n\na\tb\n1\t2\n\nSecond\n\nc");
});

test("shared strings, rich text and inline rich text read in full", async () => {
  const shared = ["plain", '<r><t>bo</t></r><r><t xml:space="preserve">ld </t></r><rPh sb="0" eb="1"><t>phonetic</t></rPh>'];
  const rich = '<c t="inlineStr"><is><r><t>in</t></r><r><t>line</t></r></is></c>';
  const file = one(row('<c t="s"><v>0</v></c>', '<c t="s"><v>1</v></c>', rich), { shared });
  assert.equal(await markdown(file), "## S\n| plain | bold  | inline |\n| --- | --- | --- |");
});

test("a pipe, a line break and an encoded control character stay inside their cell", async () => {
  const file = one(row(inline("a|b"), inline("one\ntwo"), inline("x_x000D_\ny"), inline("*_")));
  assert.equal(await markdown(file), "## S\n| a\\|b | one two | x y | \\*\\_ |\n| --- | --- | --- | --- |");
  assert.match((await convertToHtml({ buffer: file })).value, /<th>one<br \/>two<\/th>/);
});

test("booleans, errors and the saved value of a formula", async () => {
  const cells = ['<c t="b"><v>1</v></c>', '<c t="b"><v>0</v></c>', '<c t="e"><v>#DIV/0!</v></c>', '<c><f>1+1</f><v>2</v></c>', '<c t="str"><f>A1</f><v>word</v></c>', "<c><f>SUM(A1:A2)</f><v></v></c>"];
  assert.match(await markdown(one(row(...cells))), /\| TRUE \| FALSE \| #DIV\/0! \| 2 \| word \| =SUM\(A1:A2\) \|/);
});

const shows = async (cases, options = {}) => {
  const formats = cases.map(([code], i) => [200 + i, code]).filter(([, code]) => typeof code === "string");
  const styles = [0, ...cases.map(([code], i) => (typeof code === "string" ? 200 + i : code))];
  const cells = cases.map(([, value], i) => number(value, i + 1));
  const got = (await extractRawText({ buffer: one(cells.map((c) => row(c)).join(""), { formats, styles, ...options }) })).value.split("\n").slice(2);
  assert.deepEqual(got, cases.map(([, , shown]) => shown));
};

test("long numbers and fractions show without float noise", () => shows([
  [0, "0.30000000000000004", "0.3"],
  [0, "12345678901234567890", "12345678901234600000"],
  [0, "1E+22", "1E+22"],
  [0, "1.5E-10", "1.5E-10"],
  [0, "-42", "-42"],
  [0, "2.5000000000000001E-2", "0.025"],
]));

test("percentages, currency, leading zeros and thousands show as Excel shows them", () => shows([
  [9, "0.125", "12.5%"],
  [10, "0.125", "12.50%"],
  ['"$"#,##0.00', "1234.5", "$1,234.50"],
  ["[$€-407]#,##0.00;-[$€-407]#,##0.00", "-1234567.891", "-€1,234,567.891"],
  ["00000", "123", "00123"],
  [3, "1234567", "1,234,567"],
  [37, "-5", "(5)"],
  [44, "0", "$-"],
  [44, "12", "$12.00"],
  ['#,##0.0,,"M"', "12345678", "12.345678M"],
  [11, "12345", "1.2345E+04"],
  ["000-00-0000", "123456789", "123-45-6789"],
  ['0.00" kg";[Red]"minus "0.00" kg"', "-2", "minus 2.00 kg"],
  ["#.##", "3.1", "3.1"],
  ["# ?/?", "0.5", "1/2"],
  [";;;", "7", "7"],
  ["@", "7", "7"],
]));

test("dates and times read as ISO dates in the 1900 system", () => shows([
  [14, "45000", "2023-03-15"],
  [22, "45000.5", "2023-03-15 12:00:00"],
  ["dd/mm/yyyy", "1", "1900-01-01"],
  ["d-mmm-yy", "59", "1900-02-28"],
  ["d-mmm-yy", "60", "1900-02-29"],
  ["d-mmm-yy", "61", "1900-03-01"],
  [20, "0.5", "12:00:00"],
  ["h:mm AM/PM", "0.999999999", "00:00:00"],
  [46, "1.5", "36:00:00"],
  ['[$-409]mmmm\\ d\\,\\ yyyy;@', "2958465", "9999-12-31"],
  [14, "-1", "-1"],
  [14, "1e9", "1000000000"],
  ['0 "days"', "3", "3 days"],
]));

test("a workbook that counts from 1904 reads its dates from 1904", () => shows([
  [14, "1", "1904-01-02"],
  [14, "43538", "2023-03-15"],
], { from1904: true }));

test("a merged range keeps its value once and the columns stay aligned", async () => {
  const file = xlsx([{ name: "S", rows: row(inline("wide", "A1")) + row(inline("a", "A2"), inline("b", "B2")), after: '<mergeCells><mergeCell ref="A1:B1"/></mergeCells>' }]);
  assert.equal(await markdown(file), "## S\n| wide |  |\n| --- | --- |\n| a | b |");
});

test("hidden sheets are kept, an empty sheet is only its heading", async () => {
  const file = xlsx([{ name: "Empty" }, { name: "Hidden", state: "hidden", rows: row(inline("secret")) }]);
  assert.equal(await markdown(file), "## Empty\n\n## Hidden\n| secret |\n| --- |");
});

test("a sheet starts at its first value and keeps the gaps inside", async () => {
  const file = one(row(inline("x", "C3")) + '<row r="5"><c r="E5"><v>7</v></c><c r="F5" s="0"/></row>');
  assert.equal(await markdown(file), "## S\n| x |  |  |\n| --- | --- | --- |\n|  |  |  |\n|  |  | 7 |");
});

test("a cell at the far corner does not build the empty grid between", async () => {
  const file = one(row(inline("first", "A1")) + '<row r="1048576"><c r="XFD1048576"><v>9</v></c></row>');
  assert.equal(await markdown(file), "## S\n| Cell | Value |\n| --- | --- |\n| A1 | first |\n| XFD1048576 | 9 |");
});

test("a jump over many empty rows is visible in the addresses", async () => {
  const file = one(row(inline("a", "A1"), inline("b", "B1")) + '<row r="500000"><c r="A500000" t="inlineStr"><is><t>far</t></is></c></row>');
  assert.equal(await markdown(file), "## S\n| Cell | Value |\n| --- | --- |\n| A1 | a |\n| B1 | b |\n| A500000 | far |");
});

test("cells on a long diagonal become an address list, not a square of blanks", async () => {
  const rows = Array.from({ length: 2000 }, (_, i) => `<row r="${i + 1}">${number(i, 0, `${String.fromCharCode(65 + (i / 676 | 0), 65 + (i / 26 | 0) % 26, 65 + i % 26)}${i + 1}`)}</row>`).join("");
  const value = await markdown(one(rows));
  assert.ok(value.startsWith("## S\n| Cell | Value |\n| --- | --- |\n| AAA1 | 0 |\n| AAB2 | 1 |"), value.slice(0, 80));
  assert.equal(value.split("\n").length, 2003);
});

test("cells written out of order or twice are read in sheet order, last one kept", async () => {
  const file = one('<row r="2"><c r="B2"><v>4</v></c><c r="A2"><v>3</v></c></row><row r="1"><c r="A1"><v>1</v></c><c r="B1"><v>9</v></c><c r="B1"><v>2</v></c></row>');
  assert.equal(await markdown(file), "## S\n| 1 | 2 |\n| --- | --- |\n| 3 | 4 |");
});

test("the type comes from the content, not from the main part's name", async () => {
  const types = (kind) => `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/odd/place/book.dat" ContentType="application/vnd.openxmlformats-officedocument.${kind}.main+xml"/></Types>`;
  const file = zip({
    "[Content_Types].xml": types("spreadsheetml.sheet"),
    "_rels/.rels": relations([["a", "officeDocument", "odd/place/book.dat"]]),
    "odd/place/book.dat": '<workbook xmlns:r="urn:r"><sheets><sheet name="S" r:id="one"/></sheets></workbook>',
    "odd/place/_rels/book.dat.rels": relations([["one", "worksheet", "first.dat"]]),
    "odd/place/first.dat": `<worksheet><sheetData>${row(inline("x"))}</sheetData></worksheet>`,
  });
  assert.equal(await markdown(file), "## S\n| x |\n| --- |");
});

const MAIN_TYPES = {
  docm: "vnd.ms-word.document.macroEnabled",
  dotx: "vnd.openxmlformats-officedocument.wordprocessingml.template",
  dotm: "vnd.ms-word.template.macroEnabledTemplate",
  xlsm: "vnd.ms-excel.sheet.macroEnabled",
  xltx: "vnd.openxmlformats-officedocument.spreadsheetml.template",
  xltm: "vnd.ms-excel.template.macroEnabled",
  pptm: "vnd.ms-powerpoint.presentation.macroEnabled",
  potx: "vnd.openxmlformats-officedocument.presentationml.template",
  ppsx: "vnd.openxmlformats-officedocument.presentationml.slideshow",
  ppsm: "vnd.ms-powerpoint.slideshow.macroEnabled",
};
const BODIES = {
  Word: [`<w:document ${NAMESPACES}><w:body><w:p><w:r><w:t>hello</w:t></w:r></w:p></w:body></w:document>`, "hello"],
  Excel: ['<workbook xmlns:r="urn:r"><sheets><sheet name="S" r:id="one"/></sheets></workbook>', "## S\n| hello |\n| --- |"],
  PowerPoint: [`<p:presentation ${P}><p:sldIdLst><p:sldId id="256" r:id="one"/></p:sldIdLst></p:presentation>`, "<!-- Slide number: 1 -->\n# hello"],
};
const INSIDE = {
  Word: {},
  Excel: { "odd/_rels/main.dat.rels": relations([["one", "worksheet", "first.dat"]]), "odd/first.dat": `<worksheet><sheetData>${row(inline("hello"))}</sheetData></worksheet>` },
  PowerPoint: { "odd/_rels/main.dat.rels": relations([["one", "slide", "first.dat"]]), "odd/first.dat": `<p:sld ${P}><p:cSld><p:spTree>${shape(paragraph("hello"), "title")}</p:spTree></p:cSld></p:sld>` },
};

for (const [extension, type] of Object.entries(MAIN_TYPES)) {
  const app = extension.startsWith("d") ? "Word" : extension.startsWith("x") ? "Excel" : "PowerPoint";
  test(`a .${extension} file is read as ${app}, wherever its main part is`, async () => {
    const [main, expected] = BODIES[app];
    const file = zip({
      "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/odd/main.dat" ContentType="application/${type}.main+xml"/></Types>`,
      "_rels/.rels": relations([["a", "officeDocument", "odd/main.dat"]]),
      "odd/main.dat": main,
      ...INSIDE[app],
    });
    assert.equal(await markdown(file), expected);
  });
}

test("a zip that is none of the three says which files are read", async () => {
  await assert.rejects(convertToMarkdown({ buffer: zip({ "notes.txt": "hello" }) }), /\.docx, \.xlsx or \.pptx/);
});

test("a row number past the last row of a sheet is dropped, not counted on from", async () => {
  const file = one('<row r="18446744073709551615"><c><v>1</v></c></row><row><c><v>2</v></c></row><row r="1"><c><v>3</v></c></row>');
  assert.equal(await markdown(file), "## S\n| 3 |\n| --- |");
});

test("a macro sheet's cells are read like any other sheet's", async () => {
  const parts = { "xl/worksheets/sheet1.xml": '<xm:macrosheet xmlns:xm="urn:x"><sheetData><row><c t="str"><v>HALT()</v></c></row></sheetData></xm:macrosheet>' };
  assert.equal(await markdown(xlsx([{ name: "Macro" }], { parts })), "## Macro\n| HALT() |\n| --- |");
});

test("a condition in a number format picks its section", () => shows([
  ['[>=1000000]0.0,,"M";[>=1000]0.0,"K";0', "500", "500"],
  ['[>=1000000]0.0,,"M";[>=1000]0.0,"K";0', "2500", "2.5K"],
  ['[>=1000000]0.0,,"M";[>=1000]0.0,"K";0', "3400000", "3.4M"],
  ['[>=1000000]0.0,,"M";[>=1000]0.0,"K";0', "-7", "-7"],
  ['[>100]"big";"small"', "5", "small"],
  ['[>100]"big";"small"', "101", "big"],
  ['[<=9999999]###-####;(###) ###-####', "5551234", "555-1234"],
  ['[<=9999999]###-####;(###) ###-####', "5551234567", "(555) 123-4567"],
  ['[Red][<0]"loss "0;[Blue]0', "-5", "loss 5"],
  ['[<100]0;0.0', "-5", "-5"],
  ['[=1]"one";[=2]"two";General', "2", "two"],
  ['[<>0]0.0;"nil"', "0", "nil"],
]));

test("no number format drops a leading digit or a sign", () => shows([
  [".00", "12.5", "12.50"],
  [".00", "-12.5", "-12.50"],
  [".00", "0.5", ".50"],
  [".00E+0", "1234", "1.234E+3"],
  ["@@@", "5", "5"],
  ["0;@@@", "-5", "-5"],
  ["GeneralGeneral", "5", "5"],
  ["0;@", "-5", "-5"],
  ["@", "-5", "-5"],
  ["0;[Red]0", "-1234", "-1234"],
  ["0.00;[Red]0.00", "-7.25", "-7.25"],
  ["[Magenta]0.00", "5", "5.00"],
  ["0.00;[Magenta](0.00)", "-5", "(5.00)"],
  ["[MM]:ss", "0.5", "12:00:00"],
  ["General;General", "-4", "-4"],
  ["0%;0%", "-0.25", "-25%"],
  ["#,##0.00 ;\\(#,##0.00\\)", "-1234.5", "(1,234.50)"],
  ['0.00" DR";0.00" CR"', "-2", "2.00 CR"],
]));

test("a stored time keeps its milliseconds", () => shows([
  ["mm:ss.00", "0.00072", "00:01:02.208"],
  ["h:mm:ss", "0.5000057870370", "12:00:00.500"],
  [22, "45000.25000001157", "2023-03-15 06:00:00.001"],
  [46, "1.000000011574", "24:00:00.001"],
  ["h:mm:ss", "0.999999999", "00:00:00"],
  ["h:mm:ss", "0.50000000001", "12:00:00"],
]));

test("a number too large to be real is kept as it was stored", () => shows([
  ["0", "1e4000", "1e4000"],
  ["0", "1e-4000", "1e-4000"],
]));

test("a sheet with no part is named in the messages", async () => {
  const rels = relations([["rId1", "worksheet", "worksheets/sheet1.xml"], ["rId2", "worksheet", "worksheets/gone.xml"]]);
  const file = xlsx([{ name: "kept", rows: row(inline("a")) }, { name: "lost", rows: row(inline("b")) }], { parts: { "xl/_rels/workbook.xml.rels": rels } });
  const { value, messages } = await convertToMarkdown({ buffer: file });
  assert.match(value, /## lost/);
  assert.deepEqual(messages, [{ type: "warning", message: 'Sheet "lost" has no content in the file' }]);
});

test("a shared formula with no saved value is reported", async () => {
  const cell = (r, inside) => `<c r="${r}">${inside}</c>`;
  const rows = row(cell("A1", '<f t="shared" ref="A1:C1" si="0">1+1</f>'), cell("B1", '<f t="shared" si="0"/>'), cell("C1", '<f t="shared" si="0"/><v></v>'));
  const { value, messages } = await convertToMarkdown({ buffer: await xlsx([{ name: "s", rows }]) });
  assert.match(value, /=1\+1/);
  assert.deepEqual(messages, [{ type: "warning", message: 'Sheet "s": 2 cells hold a shared formula with no saved value and show nothing' }]);
});

test("a format never drops a digit the cell stores", () => shows([
  ['"₹"#,##0', "134.9", "₹134.9"],
  ["0%", "0.0725", "7.25%"],
  ["0.00", "12.5", "12.50"],
  ['0.0,"K"', "2543", "2.543K"],
  ["0.0E+00", "123456", "1.23456E+05"],
  ["##0.0E+0", "1234567", "1.234567E+6"],
  ["0E+0", "-1234", "-1.234E+3"],
  ["#,##0;(#,##0)", "-1234567.5", "(1,234,567.5)"],
  ['0 "kg";0 "kg"', "-2.75", "-2.75 kg"],
  ["000-00-0000", "123456789.5", "123-45-6789.5"],
  ["#,##0", "0.5", "0.5"],
  ["0.", "2.25", "2.25"],
  ["0", "0.0000001", "0.0000001"],
  ["0.00", "-0.001", "-0.001"],
  ["$#", "0", "$0"],
]));

test("a stored number has 15 significant digits, and a long id stays whole", () => shows([
  ["0.00", "0.30000000000000004", "0.30"],
  ["#,##0.0", "1.1500000000000001", "1.15"],
  ["0%", "0.57000000000000006", "57%"],
  ["0", "1234567890123456789", "1234567890123456789"],
  [0, "1.1500000000000001", "1.15"],
]));

test("a section that would show nothing shows the stored number", () => shows([
  [";;;", "5", "5"],
  [";;;", "-5", "-5"],
  [";;;", "0", "0"],
  ["0;;", "-5.5", "-5.5"],
  ["0;;", "0", "0"],
  ['#,##0;;"-"', "-5", "-5"],
  ['#,##0;;"-"', "0", "-"],
  ["0;[Red]", "-5", "-5"],
  ['[<0]"";0%', "-1E-8", "-0.00000001"],
  ['0;" "', "-3", "-3"],
]));

test("a fraction is printed only when it is exact", () => shows([
  ["# ?/?", "1.5", "1 1/2"],
  ["# ?/?", "-1.5", "-1 1/2"],
  ["# ?/?", "0.333", "0.333"],
  ["# ??/??", "2.04", "2 1/25"],
  ["# ?/?", "3", "3"],
  ["# ?/?", "0", "0"],
  ["?/?", "1.5", "3/2"],
  ["# ?/8", "0.375", "3/8"],
  ["# ?/8", "0.3", "0.3"],
  ['# ?/? "in"', "2.25", "2 1/4 in"],
  ['# ?/? "in"', "2.3", "2.3 in"],
  ['#" "??/??', "0.333333333333333", "0.333333333333333"],
]));

test("a section with no number in it gets no minus", () => shows([
  ['"Yes";"Yes";"No"', "-1", "Yes"],
  ['"on";"on"', "-1", "on"],
  ['[>100]"big";"small"', "-5", "small"],
  ['0 "DR";0 "DR"', "-2", "-2 DR"],
  ['General" kg";General" kg"', "-2", "-2 kg"],
  ['"#";"#"', "-2", "#"],
]));
