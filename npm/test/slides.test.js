"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { convertToMarkdown, convertToHtml, extractRawText } = require("..");
const { pptx, paragraph, shape, frame, table, P } = require("./office.js");

const markdown = async (buffer) => (await convertToMarkdown({ buffer })).value;
const level = (n) => `<a:pPr lvl="${n}"/>`;

test("a slide is its number, its title as a heading, and its bullets nested", async () => {
  const file = pptx([shape(paragraph("one") + paragraph("two", level(1)) + paragraph("three"), "") + shape(paragraph("The title"), "title")]);
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n# The title\n* one\n  + two\n* three");
  assert.equal((await convertToHtml({ buffer: file })).value,
    "<!-- Slide number: 1 --><h1>The title</h1><ul><li>one<ul><li>two</li></ul></li><li>three</li></ul>");
  assert.equal((await extractRawText({ buffer: file })).value, "The title\n\none\n\ntwo\n\nthree");
});

test("slides follow the order in the presentation, not their file names", async () => {
  const file = pptx([
    { shapes: shape(paragraph("second"), "title"), at: 2 },
    { shapes: shape(paragraph("first"), "title"), at: 1, hidden: true },
    { shapes: "", at: 3 },
    { shapes: "", at: 4 },
  ]);
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n# first\n\n<!-- Slide number: 2 -->\n# second\n\n<!-- Slide number: 3 -->\n\n<!-- Slide number: 4 -->");
});

test("a text box is plain paragraphs unless it asks for bullets", async () => {
  const numbered = '<a:pPr><a:buAutoNum type="arabicPeriod"/></a:pPr>';
  const file = pptx([shape(paragraph("plain") + '<a:p><a:r><a:t>a</a:t></a:r><a:br/><a:r><a:t>b_c</a:t></a:r></a:p>' + paragraph("x", numbered) + paragraph("y", numbered)) + shape(paragraph("sub"), "subTitle") + shape(paragraph("none", "<a:pPr><a:buNone/></a:pPr>"), "body")]);
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\nplain\n\na  \nb\\_c\n\n1. x\n2. y\n\nsub\n\nnone");
});

test("tables, grouped shapes and fields are read, and links keep safe addresses", async () => {
  const linked = '<a:p><a:r><a:rPr><a:hlinkClick r:id="l"/></a:rPr><a:t>site</a:t></a:r><a:r><a:t> and </a:t></a:r><a:r><a:rPr><a:hlinkClick r:id="j"/></a:rPr><a:t>not this</a:t></a:r><a:fld id="f" type="slidenum"><a:t> 7</a:t></a:fld></a:p>';
  const split = '<a:p><a:r><a:rPr><a:hlinkClick r:id="l"/></a:rPr><a:t>one </a:t></a:r><a:r><a:rPr><a:hlinkClick r:id="l"/></a:rPr><a:t>link</a:t></a:r><a:r><a:rPr><a:hlinkClick r:id="h"/></a:rPr><a:t>[1]</a:t></a:r></a:p>';
  const joined = pptx([{ shapes: shape(split), links: [["l", "hyperlink", "https://example.com/b", "External"], ["h", "hyperlink", "#note", "External"]] }]);
  assert.equal(await markdown(joined), "<!-- Slide number: 1 -->\n[one link](https://example.com/b)[1]");
  const file = pptx([{
    shapes: table([["h1", "h2"], ["a|b", ""]]) + `<p:grpSp><p:nvGrpSpPr/><p:grpSp>${shape(paragraph("deep"))}</p:grpSp>${shape(linked)}</p:grpSp>`,
    links: [["l", "hyperlink", "https://example.com/a", "External"], ["j", "hyperlink", "javascript:alert(1)", "External"]],
  }]);
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n| h1 | h2 |\n| --- | --- |\n| a\\|b |  |\n\ndeep\n\n[site](https://example.com/a) and not this 7");
  assert.doesNotMatch((await convertToHtml({ buffer: file })).value, /javascript/);
});

test("speaker notes follow the slide under their own heading", async () => {
  const file = pptx([{ shapes: shape(paragraph("t"), "title"), notes: paragraph("say this") + paragraph("and this") }, { shapes: "", notes: "<a:p/>" }]);
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n# t\n\n### Notes:\nsay this\n\nand this\n\n<!-- Slide number: 2 -->");
});

test("a picture is a short link, with its alt text when it has one", async () => {
  const picture = (descr) => `<p:pic><p:nvPicPr><p:cNvPr id="3" name="Picture 2" descr="${descr}"/></p:nvPicPr><p:blipFill/><p:spPr/></p:pic>`;
  assert.equal(await markdown(pptx([picture("a [red]\ncat") + picture("")])), "<!-- Slide number: 1 -->\n![a  red  cat](Picture2.jpg)\n\n![](Picture2.jpg)");
});

const points = (values) => values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join("");
const chart = `<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:chart><c:title><c:tx><c:rich><a:p><a:r><a:t>Sales</a:t></a:r></a:p></c:rich></c:tx></c:title><c:plotArea><c:barChart><c:ser><c:tx><c:strRef><c:f>S!B1</c:f><c:strCache>${points(["2026"])}</c:strCache></c:strRef></c:tx><c:cat><c:strRef><c:f>S!A2:A3</c:f><c:strCache>${points(["East", "West"])}</c:strCache></c:strRef></c:cat><c:val><c:numRef><c:f>S!B2:B3</c:f><c:numCache><c:formatCode>0%</c:formatCode>${points(["0.5", "0.25"])}</c:numCache></c:numRef></c:val></c:ser></c:barChart><c:valAx><c:title><c:tx><c:rich><a:p><a:r><a:t>axis</a:t></a:r></a:p></c:rich></c:tx></c:title></c:valAx></c:plotArea></c:chart></c:chartSpace>`;

test("a chart shows its title and saved data as a table", async () => {
  const file = pptx([{
    shapes: frame('<c:chart xmlns:c="urn:c" r:id="c"/>'),
    links: [["c", "chart", "../charts/chart1.xml"]],
  }], { parts: { "ppt/charts/chart1.xml": chart } });
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n### Chart: Sales\n| Category | 2026 |\n| --- | --- |\n| East | 50% |\n| West | 25% |");
});

test("a chart that counts from 1904 reads its dates from 1904", async () => {
  const dated = `<c:chartSpace xmlns:c="urn:c"><c:date1904 val="1"/><c:chart><c:plotArea><c:lineChart><c:ser><c:cat><c:numRef><c:numCache><c:formatCode>m/d/yyyy</c:formatCode>${points(["43538"])}</c:numCache></c:numRef></c:cat><c:val><c:numLit>${points(["1"])}</c:numLit></c:val></c:ser></c:lineChart></c:plotArea></c:chart></c:chartSpace>`;
  const file = pptx([{ shapes: frame('<c:chart xmlns:c="urn:c" r:id="c"/>'), links: [["c", "chart", "../charts/chart1.xml"]] }], { parts: { "ppt/charts/chart1.xml": dated } });
  assert.match(await markdown(file), /\| 2023-03-15 \| 1 \|/);
});

test("the words inside a diagram are read", async () => {
  const data = `<dgm:dataModel xmlns:dgm="urn:d" xmlns:a="urn:a"><dgm:ptLst><dgm:pt type="doc"><dgm:t><a:p/></dgm:t></dgm:pt><dgm:pt><dgm:t><a:bodyPr/><a:p><a:r><a:t>plan</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt type="pres"><dgm:t><a:p><a:r><a:t>layout</a:t></a:r></a:p></dgm:t></dgm:pt><dgm:pt><dgm:t><a:p><a:r><a:t>ship</a:t></a:r></a:p></dgm:t></dgm:pt></dgm:ptLst></dgm:dataModel>`;
  const file = pptx([{ shapes: frame('<dgm:relIds xmlns:dgm="urn:d" r:dm="d"/>'), links: [["d", "diagramData", "../diagrams/data1.xml"]] }], { parts: { "ppt/diagrams/data1.xml": data } });
  assert.equal(await markdown(file), "<!-- Slide number: 1 -->\n* plan\n* ship");
});

test("an alternate shape is read once", async () => {
  const both = `<mc:AlternateContent><mc:Choice Requires="x">${shape(paragraph("new"))}</mc:Choice><mc:Fallback>${shape(paragraph("old"))}</mc:Fallback></mc:AlternateContent>`;
  assert.equal(await markdown(pptx([both])), "<!-- Slide number: 1 -->\nnew");
});

test("a chart, a diagram and notes used by two slides are read on both", async () => {
  const data = `<dgm:dataModel xmlns:dgm="urn:d" xmlns:a="urn:a"><dgm:ptLst><dgm:pt><dgm:t><a:p><a:r><a:t>plan</a:t></a:r></a:p></dgm:t></dgm:pt></dgm:ptLst></dgm:dataModel>`;
  const both = {
    shapes: frame('<c:chart xmlns:c="urn:c" r:id="c"/>') + frame('<dgm:relIds xmlns:dgm="urn:d" r:dm="d"/>') + frame('<c:chart xmlns:c="urn:c" r:id="c"/>'),
    links: [["c", "chart", "../charts/chart1.xml"], ["d", "diagramData", "../diagrams/data1.xml"], ["n", "notesSlide", "../notesSlides/shared.xml"]],
  };
  const notes = `<p:notes ${P}><p:cSld><p:spTree>${shape(paragraph("say hello"), "body")}</p:spTree></p:cSld></p:notes>`;
  const file = pptx([both, both], { parts: { "ppt/charts/chart1.xml": chart, "ppt/diagrams/data1.xml": data, "ppt/notesSlides/shared.xml": notes } });
  const slide = (await markdown(file)).split(/<!-- Slide number: \d -->\n/).slice(1).map((s) => s.trim());
  assert.equal(slide.length, 2);
  assert.equal(slide[1], slide[0]);
  assert.equal(slide[0].match(/### Chart: Sales/g).length, 1);
  assert.match(slide[0], /\* plan/);
  assert.match(slide[0], /say hello/);
});

const series = (name, tags, x, y) => `<c:ser><c:tx><c:v>${name}</c:v></c:tx>${x ? `<c:${tags[0]}><c:numLit>${points(x)}</c:numLit></c:${tags[0]}>` : ""}<c:${tags[1]}><c:numLit>${points(y)}</c:numLit></c:${tags[1]}></c:ser>`;
const charted = (kind, ...all) => markdown(pptx([{ shapes: frame('<c:chart xmlns:c="urn:c" r:id="c"/>'), links: [["c", "chart", "../charts/chart1.xml"]] }], {
  parts: { "ppt/charts/chart1.xml": `<c:chartSpace xmlns:c="urn:c"><c:chart><c:plotArea><c:${kind}>${all.join("")}</c:${kind}></c:plotArea></c:chart></c:chartSpace>` },
}));
const expected = (...rows) => ["<!-- Slide number: 1 -->", "### Chart", ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n").replace(/(### Chart\n[^\n]*)/, (head) => `${head}\n|${" --- |".repeat(rows[0].length)}`);
const XY = ["xVal", "yVal"], CATEGORIES = ["cat", "val"];

for (const kind of ["scatterChart", "bubbleChart"]) {
  test(`every x in a ${kind} stays with its own y`, async () => {
    const value = await charted(kind, series("A", XY, [1, 2], [10, 20]), series("B", XY, [100, 200], [7, 8]));
    assert.equal(value, expected(["Category", "Series", "Value"], ["1", "A", "10"], ["2", "A", "20"], ["100", "B", "7"], ["200", "B", "8"]));
  });
}

test("a scatter series with no x of its own does not borrow another's", async () => {
  const value = await charted("scatterChart", series("A", XY, [1, 2], [10, 20]), series("B", XY, null, [7, 8]));
  assert.equal(value, expected(["Category", "Series", "Value"], ["1", "A", "10"], ["2", "A", "20"], ["", "B", "7"], ["", "B", "8"]));
});

test("an x with no y is still shown when the series differ", async () => {
  const value = await charted("scatterChart", series("A", XY, [1, 2], [10]), series("B", XY, [100], [7]));
  assert.equal(value, expected(["Category", "Series", "Value"], ["1", "A", "10"], ["2", "A", ""], ["100", "B", "7"]));
});

test("bar series with different categories each keep their own", async () => {
  const value = await charted("barChart", series("A", CATEGORIES, ["East"], [1]), series("B", CATEGORIES, ["North"], [2]));
  assert.equal(value, expected(["Category", "Series", "Value"], ["East", "A", "1"], ["North", "B", "2"]));
});

test("series that share their categories stay side by side", async () => {
  const shared = expected(["Category", "A", "B"], ["1", "10", "7"], ["2", "20", "8"]);
  assert.equal(await charted("scatterChart", series("A", XY, [1, 2], [10, 20]), series("B", XY, [1, 2], [7, 8])), shared);
  assert.equal(await charted("barChart", series("A", CATEGORIES, [1, 2], [10, 20]), series("B", CATEGORIES, null, [7, 8])), shared);
});
