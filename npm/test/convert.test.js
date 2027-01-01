"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { convertToHtml, convertToMarkdown, extractRawText, readEmbeddedStyleMap, images } = require("..");
const { docx, NAMESPACES } = require("./docx.js");

const run = (text, props = "") => `<w:r><w:rPr>${props}</w:rPr><w:t>${text}</w:t></w:r>`;
const paragraph = (inner, props = "") => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`;
const html = async (body, options, parts) => (await convertToHtml({ buffer: docx(body, parts) }, options)).value;
const relationships = (inner) => ({ "word/_rels/document.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>` });
const PICTURE = '<w:drawing><wp:inline><wp:docPr descr="A cat"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="p"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>';
const PICTURE_PARTS = {
  ...relationships('<Relationship Id="p" Type="image" Target="media/cat.png"/>'),
  "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>',
  "word/media/cat.png": "cat",
};

test("neighbouring bold runs share one tag", async () => {
  assert.equal(await html(paragraph(run("one ", "<w:b/>") + run("two", "<w:b/><w:i/>"))), "<p><strong>one <em>two</em></strong></p>");
});

test("heading styles become headings and unknown styles are reported", async () => {
  const body = paragraph(run("Title"), '<w:pStyle w:val="Heading2"/>') + paragraph(run("text"), '<w:pStyle w:val="Odd"/>');
  const { value, messages } = await convertToHtml({ buffer: docx(body, { "word/styles.xml": `<w:styles ${NAMESPACES}><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style><w:style w:type="paragraph" w:styleId="Odd"><w:name w:val="Odd one"/></w:style></w:styles>` }) });
  assert.equal(value, "<h2>Title</h2><p>text</p>");
  assert.deepEqual(messages, [{ type: "warning", message: "Unrecognised paragraph style: 'Odd one' (Style ID: Odd)" }]);
});

test("a deeper list item nests inside the item above it", async () => {
  const item = (text, level) => paragraph(run(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr>`);
  const levels = [0, 1].map((n) => `<w:lvl w:ilvl="${n}"><w:numFmt w:val="${n ? "decimal" : "bullet"}"/></w:lvl>`).join("");
  const parts = { "word/numbering.xml": `<w:numbering ${NAMESPACES}><w:abstractNum w:abstractNumId="7">${levels}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="7"/></w:num></w:numbering>` };
  assert.equal(await html(item("a", 0) + item("b", 1) + item("c", 0), {}, parts), "<ul><li>a<ol><li>b</li></ol></li><li>c</li></ul>");
});

test("vertically merged cells become a rowspan", async () => {
  const cell = (text, merge) => `<w:tc><w:tcPr>${merge}</w:tcPr>${paragraph(run(text))}</w:tc>`;
  const table = `<w:tbl><w:tr>${cell("a", '<w:vMerge w:val="restart"/>')}${cell("b", "")}</w:tr><w:tr>${cell("", "<w:vMerge/>")}${cell("c", "")}</w:tr></w:tbl>`;
  assert.equal(await html(table), '<table><tr><td rowspan="2"><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td></tr></table>');
});

test("text and link targets are escaped", async () => {
  const link = `<w:hyperlink w:anchor="&quot;&gt;&lt;b&gt;">${run("&lt;script&gt;")}</w:hyperlink>`;
  assert.equal(await html(paragraph(link)), '<p><a href="#&quot;&gt;&lt;b&gt;">&lt;script&gt;</a></p>');
});

test("pictures are inlined, or handed to convertImage", async () => {
  const body = paragraph(`<w:r>${PICTURE}</w:r>`);
  assert.equal(await html(body, {}, PICTURE_PARTS), '<p><img alt="A cat" src="data:image/png;base64,Y2F0" /></p>');
  const convertImage = images.imgElement(async (image) => ({ src: `/${image.contentType}/${await image.read("utf8")}` }));
  assert.equal(await html(body, { convertImage }, PICTURE_PARTS), '<p><img alt="A cat" src="/image/png/cat" /></p>');
});

test("a failed convertImage is reported and the text survives", async () => {
  const convertImage = () => Promise.reject(new Error("disk full"));
  const { value, messages } = await convertToHtml({ buffer: docx(paragraph(run("kept")) + paragraph(`<w:r>${PICTURE}</w:r>`), PICTURE_PARTS) }, { convertImage });
  assert.equal(value, "<p>kept</p>");
  assert.equal(messages[0].message, "disk full");
});

test("a custom style map wins over the built-in one", async () => {
  assert.equal(await html(paragraph(run("x", "<w:b/>")), { styleMap: ["b => em.loud"] }), '<p><em class="loud">x</em></p>');
});

test("raw text keeps paragraphs apart", async () => {
  assert.equal((await extractRawText({ buffer: docx(paragraph(run("a")) + paragraph(run("b"))) })).value, "a\n\nb\n\n");
});

test("options we do not support are refused, not ignored", async () => {
  await assert.rejects(convertToHtml({ buffer: docx("") }, { transformDocument: (d) => d }), /transformDocument option is not supported/);
});

test("a refused file does not break the next one", async () => {
  await assert.rejects(convertToHtml({ buffer: Buffer.from("not a zip") }));
  await assert.rejects(html("<w:p><w:r>"), /./);
  await assert.rejects(html("<w:smartTag>".repeat(5000) + "</w:smartTag>".repeat(5000)), /nested too deeply/);
  assert.equal(await html(paragraph(run("fine"))), "<p>fine</p>");
});

test("many conversions at once do not mix", async () => {
  const words = Array.from({ length: 50 }, (_, i) => `word ${i}`);
  assert.deepEqual(await Promise.all(words.map((w) => html(paragraph(run(w))))), words.map((w) => `<p>${w}</p>`));
});

test("returning nothing from convertImage drops the picture and its empty paragraph", async () => {
  assert.equal(await html(paragraph(`<w:r>${PICTURE}</w:r>`), { convertImage: async () => [] }, PICTURE_PARTS), "");
});

test("quotes in alt text are escaped for convertImage too", async () => {
  const body = paragraph(`<w:r>${PICTURE.replace("A cat", "&quot;cat&quot;")}</w:r>`);
  assert.equal(await html(body, { convertImage: images.imgElement(async () => ({ src: "s" })) }, PICTURE_PARTS), '<p><img alt="&quot;cat&quot;" src="s" /></p>');
});

test("idPrefix goes on ids and on links to them", async () => {
  const body = paragraph(`<w:bookmarkStart w:name="top"/><w:hyperlink w:anchor="top">${run("up")}</w:hyperlink>`);
  assert.equal(await html(body, { idPrefix: "doc-" }), '<p><a id="doc-top"></a><a href="#doc-top">up</a></p>');
});

test("empty paragraphs are kept only on request", async () => {
  assert.equal(await html(paragraph("")), "");
  assert.equal(await html(paragraph(""), { ignoreEmptyParagraphs: false }), "<p></p>");
});

test("built-in and embedded style maps can be switched off", async () => {
  const body = paragraph(run("x", "<w:b/>"));
  const parts = { "mammoth/style-map": "b => em" };
  assert.equal(await html(body, {}, parts), "<p><em>x</em></p>");
  assert.equal(await html(body, { includeEmbeddedStyleMap: false }, parts), "<p><strong>x</strong></p>");
  const heading = paragraph(run("x"), '<w:pStyle w:val="Heading1"/>');
  assert.equal(await html(heading, { includeDefaultStyleMap: false }), "<p>x</p>");
  assert.equal(await readEmbeddedStyleMap({ buffer: docx(body, parts) }), "b => em");
  assert.equal(await readEmbeddedStyleMap({ buffer: docx(body) }), null);
});

test("a linked picture is read from disk only with externalFileAccess", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "blood-docx-"));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  fs.writeFileSync(path.join(folder, "my cat.png"), "cat");
  const file = path.join(folder, "in.docx");
  fs.writeFileSync(file, docx(paragraph(`<w:r>${PICTURE.replace("r:embed", "r:link")}</w:r>`), { ...PICTURE_PARTS, ...relationships('<Relationship Id="p" Type="image" Target="my%20cat.png" TargetMode="External"/>') }));
  const open = await convertToHtml({ path: file }, { externalFileAccess: true });
  assert.equal(open.value, '<p><img alt="A cat" src="data:image/png;base64,Y2F0" /></p>');
  const closed = await convertToHtml({ path: file });
  assert.equal(closed.value, "");
  assert.equal(closed.messages[0].message, "could not read external image 'my%20cat.png', external file access is disabled");
});

test("an arrayBuffer and a view into a larger buffer both work", async () => {
  const file = docx(paragraph(run("x")));
  const padded = Buffer.concat([Buffer.alloc(7), file, Buffer.alloc(9)]);
  assert.equal((await convertToHtml({ arrayBuffer: Uint8Array.from(file).buffer })).value, "<p>x</p>");
  assert.equal((await convertToHtml({ buffer: padded.subarray(7, 7 + file.length) })).value, "<p>x</p>");
});

test("stray bytes around the file are ignored", async () => {
  const file = Buffer.concat([Buffer.from("junk\n"), docx(paragraph(run("x"))), Buffer.from("\r\n")]);
  assert.equal((await convertToHtml({ buffer: file })).value, "<p>x</p>");
});

test("absurd numbers in a table do not stop the conversion", async () => {
  const cell = `<w:tc><w:tcPr><w:gridSpan w:val="18446744073709551615"/></w:tcPr>${paragraph(run("x"))}</w:tc>`;
  assert.equal(await html(`<w:tbl><w:tr>${cell}${cell}</w:tr></w:tbl>`), "<table><tr><td><p>x</p></td><td><p>x</p></td></tr></table>");
});

test("first calls made together share one engine", async (t) => {
  const instantiate = t.mock.method(WebAssembly, "instantiate");
  delete require.cache[require.resolve("..")];
  const fresh = require("..");
  const file = docx(paragraph(run("x")));
  await Promise.all(Array.from({ length: 20 }, () => fresh.convertToHtml({ buffer: file })));
  assert.equal(instantiate.mock.callCount(), 1);
});

test("a crash inside the engine moves every waiting call to a new one", async (t) => {
  const instantiate = WebAssembly.instantiate;
  let built = 0;
  t.mock.method(WebAssembly, "instantiate", async (...args) => {
    const { exports } = await instantiate(...args);
    const first = built++ === 0;
    const docx_convert = () => { throw new WebAssembly.RuntimeError("unreachable"); };
    return { exports: first ? { ...exports, docx_convert } : exports };
  });
  delete require.cache[require.resolve("..")];
  const fresh = require("..");
  const file = docx(paragraph(run("x")));
  const results = await Promise.allSettled([1, 2, 3].map(() => fresh.convertToHtml({ buffer: file })));
  assert.deepEqual(results.map((r) => r.value?.value ?? r.reason.message), ["This document could not be converted", "<p>x</p>", "<p>x</p>"]);
});

test("done() still works, as mammoth's old examples use it", async () => {
  const value = await new Promise((resolve) => convertToHtml({ buffer: docx(paragraph(run("x"))) }, null).then((r) => r.value).done(resolve));
  assert.equal(value, "<p>x</p>");
});

test("named imports work from an ES module", async () => {
  const { convertToHtml: imported, images: helpers } = await import("../index.js");
  assert.equal((await imported({ buffer: docx(paragraph(run("x"))) })).value, "<p>x</p>");
  assert.equal(typeof helpers.imgElement, "function");
});

const markdown = async (body, parts) => (await convertToMarkdown({ buffer: docx(body, parts) })).value;
const mathRun = (text) => `<m:r><m:t>${text}</m:t></m:r>`;

test("Markdown keeps headings, bold text, nested lists and tables", async () => {
  const item = (text, level) => paragraph(run(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="1"/></w:numPr>`);
  const levels = [0, 1].map((n) => `<w:lvl w:ilvl="${n}"><w:numFmt w:val="${n ? "bullet" : "decimal"}"/></w:lvl>`).join("");
  const parts = {
    "word/styles.xml": `<w:styles ${NAMESPACES}><w:style w:type="paragraph" w:styleId="H"><w:name w:val="heading 2"/></w:style></w:styles>`,
    "word/numbering.xml": `<w:numbering ${NAMESPACES}><w:abstractNum w:abstractNumId="7">${levels}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="7"/></w:num></w:numbering>`,
  };
  const cell = (text) => `<w:tc>${paragraph(run(text))}</w:tc>`;
  const body = paragraph(run("Title"), '<w:pStyle w:val="H"/>') + paragraph(run("a*b ") + run(" bold ", "<w:b/>")) + item("one", 0) + item("in", 1) + item("two", 0)
    + `<w:tbl><w:tr>${cell("x")}${cell("y")}</w:tr></w:tbl>`;
  assert.equal(await markdown(body, parts), "## Title\n\na\\*b  **bold**\n\n1. one\n   * in\n2. two\n\n|  |  |\n| --- | --- |\n| x | y |");
});

test("Markdown writes equations as LaTeX that is not escaped", async () => {
  const power = `<m:sSup><m:e><m:sSub><m:e>${mathRun("x")}</m:e><m:sub>${mathRun("i")}</m:sub></m:sSub></m:e><m:sup>${mathRun("2")}</m:sup></m:sSup>`;
  const sum = `<m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${mathRun("i=1")}</m:sub><m:sup>${mathRun("n")}</m:sup><m:e>${power}</m:e></m:nary>`;
  assert.equal(await markdown(paragraph(`<m:oMath>${sum}</m:oMath><m:oMath>${mathRun("α≤1")}</m:oMath>`)), "$\\sum_{i=1}^{n} {x_{i}}^{2}$ $\\alpha \\le 1$");
  assert.equal(await markdown(paragraph(`<m:oMathPara><m:oMath>${mathRun("y")}</m:oMath></m:oMathPara>`)), "$$y$$");
});

test("equations stay out of the HTML and are reported, as before", async () => {
  const { value, messages } = await convertToHtml({ buffer: docx(paragraph(run("a") + `<m:oMath>${mathRun("x")}</m:oMath>`)) });
  assert.equal(value, "<p>a</p>");
  assert.deepEqual(messages, [{ type: "warning", message: "An unrecognised element was ignored: {http://schemas.openxmlformats.org/officeDocument/2006/math}oMath" }]);
});

test("Markdown links drop scripts and encode spaces", async () => {
  const link = (target) => markdown(`<w:p><w:hyperlink r:id="l">${run("go")}</w:hyperlink></w:p>`, relationships(`<Relationship Id="l" Type="hyperlink" Target="${target}" TargetMode="External"/>`));
  assert.equal(await link("https://a.example/x y?q=1#z"), "[go](https://a.example/x%20y?q=1#z)");
  assert.equal(await link("javascript:alert(1)"), "go");
});

test("equations keep every part, whatever wraps it", async () => {
  const math = (inner) => markdown(paragraph(`<m:oMath>${inner}</m:oMath>`));
  const fence = (props, ...parts) => `<m:d><m:dPr>${props}</m:dPr>${parts.map((p) => `<m:e>${p}</m:e>`).join("")}</m:d>`;
  const styled = (text, style) => `<m:r><m:rPr>${style}</m:rPr><m:t>${text}</m:t></m:r>`;
  const wrapped = `<w:sdt><w:sdtContent>${mathRun("n")}</w:sdtContent></w:sdt>`;
  assert.equal(await math(`<m:f><m:num>${wrapped}</m:num><m:den>${mathRun("2")}</m:den></m:f>`), "$\\frac{n}{2}$");
  assert.equal(await math(`<w:hyperlink w:anchor="q">${mathRun("a")}</w:hyperlink><w:fldSimple>${mathRun("b")}</w:fldSimple>`), "$ab$");
  assert.equal(await math(`<m:r><w:sym w:font="Symbol" w:char="F061"/></m:r>${mathRun("z")}`), "$\\alpha z$");
  assert.equal(await markdown(paragraph(`<m:oMathPara><w:ins><m:oMath>${mathRun("E=mc")}</m:oMath></w:ins></m:oMathPara>`)), "$$E=mc$$");
  assert.equal(await math(fence('<m:sepChr m:val="%"/>', mathRun("a"), mathRun("b"))), "$\\left( a \\% b \\right)$");
  assert.equal(await math(styled("R", '<m:scr m:val="double-struck"/>') + styled("v", '<m:sty m:val="b"/>')), "$\\mathbb{R}\\mathbf{v}$");
  assert.equal(await math(`<m:eqArr><m:e>${mathRun("a&amp;=b")}</m:e><m:e>${fence("", mathRun("c&amp;d"))}</m:e></m:eqArr>`), "$\\begin{aligned}a&=b \\\\ \\left( c\\&d \\right)\\end{aligned}$");
  assert.equal(await math(`<m:acc><m:accPr><m:chr m:val="\u20d1"/></m:accPr><m:e>${mathRun("x")}</m:e></m:acc>`), "$\\overset{\\rightharpoonup}{x}$");
  const power = (e, n) => `<m:sSup><m:e>${e}</m:e><m:sup>${mathRun(n)}</m:sup></m:sSup>`;
  assert.equal(await math(`<m:func><m:fName>${power(power(mathRun("f"), "2"), "3")}</m:fName><m:e>${mathRun("x")}</m:e></m:func>`), "${f^{2}}^{3} x$");
});

test("a file that is not a zip is refused when reading its style map", async () => {
  await assert.rejects(readEmbeddedStyleMap({ buffer: Buffer.from("nope") }), /not a readable zip/);
});

test("equations keep their meaning in unusual shapes", async () => {
  const math = (inner) => markdown(paragraph(`<m:oMath>${inner}</m:oMath>`));
  const accent = (sign) => `<m:acc><m:accPr><m:chr m:val="${sign}"/></m:accPr><m:e>${mathRun("x")}</m:e></m:acc>`;
  const bars = `<m:d><m:dPr><m:begChr m:val="|"/><m:endChr m:val="|"/></m:dPr><m:e>${mathRun("x")}</m:e></m:d>`;
  const choice = (inner) => `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice Requires="m">${inner}</mc:Choice><mc:Fallback>${inner}</mc:Fallback></mc:AlternateContent>`;
  assert.equal(await math(mathRun("2\u20623")), "$2\\cdot 3$");
  assert.equal(await math(`<m:rad><m:deg>${mathRun("[n]")}</m:deg><m:e>${mathRun("x")}</m:e></m:rad>`), "$\\sqrt[{[n]}]{x}$");
  assert.equal(await math(`<m:func><m:fName>${mathRun("sin")}</m:fName><m:e>${mathRun("\u03b1")}</m:e></m:func>${mathRun("x")}`), "$\\sin \\alpha x$");
  assert.equal(await math(bars + mathRun("y")), "$\\left\\vert x \\right\\vert y$");
  assert.equal(await math(choice(mathRun("a")) + mathRun("+b")), "$a+b$");
  assert.equal(await markdown(paragraph(`<m:oMathPara>${choice(`<m:oMath>${mathRun("a")}</m:oMath>`)}</m:oMathPara>`)), "$$a$$");
  assert.equal(await math(accent("\u030b")), "$\\overset{\\text{U+030B}}{x}$");
  assert.equal(await math(`<m:f><m:num><m:r><m:t>a</m:t><w:br/></m:r></m:num><m:den>${mathRun("b")}</m:den></m:f>`), "$\\frac{a\\;}{b}$");
});

test("a formatted space or line break still separates words", async () => {
  const run = (inner, style = "") => `<w:r><w:rPr>${style}</w:rPr>${inner}</w:r>`;
  const text = (value) => `<w:t xml:space="preserve">${value}</w:t>`;
  assert.equal(await markdown(paragraph(run(text("New")) + run(text(" "), "<w:b/>") + run(text("York")))), "New York");
  assert.equal(await markdown(paragraph(run(text("New"), "<w:b/>") + run(text(" "), "<w:i/>") + run(text("York"), "<w:b/>"))), "**New** **York**");
  assert.equal(await markdown(paragraph(run(text("Dear Sam") + "<w:br/>", "<w:b/>") + run(text("Hello")))), "**Dear Sam**\nHello");
});

test("accents and alignment survive bold equations", async () => {
  const bold = (text) => `<m:r><m:rPr><m:sty m:val="b"/></m:rPr><m:t>${text}</m:t></m:r>`;
  const math = (inner) => markdown(paragraph(`<m:oMath>${inner}</m:oMath>`));
  assert.equal(await math(bold("x\u0302")), "$\\mathbf{\\hat{x}}$");
  assert.equal(await math(mathRun("a\u03b1\u0302b")), "$a\\hat{\\alpha}b$");
  assert.equal(await math(mathRun("a=\u0338b")), "$a\\not = b$");
  assert.equal(await math(`<m:eqArr><m:e>${bold("a&amp;=b")}</m:e></m:eqArr>`), "$\\begin{aligned}\\mathbf{a}&\\boldsymbol{=}\\mathbf{b}\\end{aligned}$");
});

test("line breaks at the edge of bold text are all kept", async () => {
  const bold = (inner) => `<w:r><w:rPr><w:b/></w:rPr>${inner}</w:r>`;
  const plain = (text) => `<w:r><w:t>${text}</w:t></w:r>`;
  assert.equal(await markdown(paragraph(plain("A") + bold('<w:t>x</w:t><w:br/><w:t xml:space="preserve">\u00a0</w:t>') + plain("B"))), "A**x**\nB");
  assert.equal(await markdown(paragraph(bold("<w:t>x</w:t><w:br/><w:br/>") + plain("B"))), "**x**\n\nB");
});
