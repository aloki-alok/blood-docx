const path = require("path");
const [, , mammothDir, fromText, countText] = process.argv;
const mammoth = require(path.resolve(mammothDir)), ours = require("../npm");
const JSZip = require(require.resolve("jszip", { paths: [path.resolve(mammothDir)] }));
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:zz="urn:unknown"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

function random(seed) {
  let s = seed * 2654435761 >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function generator(seed) {
  const r = random(seed);
  const chance = (p) => r() < p;
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const some = (max, f) => Array.from({ length: Math.floor(r() * (max + 1)) }, f).join("");
  const words = () => pick(["a", "word", " ", "two words", "", "&amp;", "&lt;b&gt;", "&quot;q&quot;", "é", "日本", "x&#233;", "&#x1F600;", "  lead", "trail  ", "line\nbreak", "tab\there", "'", "cr\r\nlf", "&#10;"]);
  const bool = () => pick(["", "", ' w:val="true"', ' w:val="false"', ' w:val="0"', ' w:val="1"', ' w:val="on"']);
  const text = () => `<w:t${chance(0.3) ? ' xml:space="preserve"' : ""}>${words()}</w:t>`;
  const field = (instr) => `<w:r><w:fldChar w:fldCharType="begin">${chance(0.3) ? `<w:ffData><w:checkBox>${chance(0.5) ? `<w:checked${bool()}/>` : ""}<w:default${bool()}/></w:checkBox></w:ffData>` : ""}</w:fldChar></w:r><w:r><w:instrText>${instr}</w:instrText></w:r>${chance(0.8) ? '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' : ""}${some(3, run)}${chance(0.9) ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ""}`;
  const drawing = () => `<w:drawing><wp:${chance(0.5) ? "inline" : "anchor"}><wp:docPr id="1" name="p"${chance(0.5) ? ` descr="${pick(["alt", " ", "a &amp; b"])}"` : ""}${chance(0.3) ? ' title="ti"' : ""}>${chance(0.3) ? '<a:hlinkClick r:id="link1"/>' : ""}</wp:docPr><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip ${pick(['r:embed="img1"', 'r:embed="img1"', 'r:link="ext1"', ""])}/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:${"inline"}></w:drawing>`.replace(/<wp:anchor>([\s\S]*)<\/wp:inline>/, "<wp:anchor>$1</wp:anchor>");
  const props = () => `<w:rPr>${chance(0.15) ? `<w:rStyle w:val="${pick(["Strong", "Hyperlink", "Code", "Missing", "Plain"])}"/>` : ""}${["b", "i", "strike", "caps", "smallCaps"].map((t) => chance(0.25) ? `<w:${t}${bool()}/>` : "").join("")}${chance(0.2) ? `<w:u${pick(["", ' w:val="single"', ' w:val="none"', ' w:val="0"'])}/>` : ""}${chance(0.15) ? `<w:vertAlign w:val="${pick(["superscript", "subscript", "baseline"])}"/>` : ""}${chance(0.15) ? `<w:highlight w:val="${pick(["yellow", "red", "none", ""])}"/>` : ""}${chance(0.2) ? '<w:sz w:val="22"/>' : ""}</w:rPr>`;
  const inRun = (depth) => pick([text, text, text, text, text, () => "<w:tab/>", () => `<w:br${pick(["", "", ' w:type="page"', ' w:type="column"', ' w:type="odd"'])}/>`, () => "<w:noBreakHyphen/>", () => "<w:softHyphen/>", () => `<w:sym w:font="${pick(["Wingdings", "Symbol", "Nope"])}" w:char="${pick(["F028", "28", "F0FC", "FFFF", "zz"])}"/>`, drawing, () => '<w:footnoteReference w:id="1"/>', () => '<w:endnoteReference w:id="2"/>', () => '<w:commentReference w:id="3"/>', () => "<zz:thing/>", () => "<w:lastRenderedPageBreak/>", () => `<mc:AlternateContent><mc:Choice Requires="x">${text()}</mc:Choice><mc:Fallback>${text()}</mc:Fallback></mc:AlternateContent>`, () => depth < 2 ? `<w:pict><v:shape>${chance(0.5) ? '<v:imagedata r:id="img1" o="1"/>' : ""}<v:textbox><w:txbxContent>${some(2, () => paragraph(depth + 1))}</w:txbxContent></v:textbox></v:shape></w:pict>` : ""])();
  function run(depth = 0) { return `<w:r>${chance(0.6) ? props() : ""}${some(3, () => inRun(typeof depth === "number" ? depth : 0))}</w:r>`; }
  const inParagraph = (depth) => pick([() => run(depth), () => run(depth), () => run(depth), () => run(depth), () => `<w:hyperlink ${pick(['r:id="link1"', 'r:id="link2" w:anchor="frag"', 'w:anchor="here"', 'r:id="link1" w:tgtFrame="_blank"', ""])}>${some(3, () => run(depth))}</w:hyperlink>`, () => `<w:bookmarkStart w:id="1" w:name="${pick(["here", "_GoBack", "b2"])}"/>`, () => "<w:bookmarkEnd/>", () => `<w:ins>${run(depth)}</w:ins>`, () => `<w:del>${run(depth)}</w:del>`, () => `<w:smartTag>${run(depth)}</w:smartTag>`, () => field(pick([' HYPERLINK "http://x.com/a b" ', ' HYPERLINK \\l "here" ', " HYPERLINK http://y.com \\o", "FORMCHECKBOX ", " PAGE "])), () => sdt(() => run(depth)), () => "<w:proofErr/>"])();
  function sdt(inner) { return `<w:sdt><w:sdtPr>${chance(0.3) ? `<w14:checkbox>${chance(0.7) ? `<w14:checked w14:val="${pick(["1", "0", "true"])}"/>` : ""}</w14:checkbox>` : ""}</w:sdtPr><w:sdtContent>${inner()}</w:sdtContent></w:sdt>`; }
  const numbering = () => `<w:numPr>${chance(0.85) ? `<w:ilvl w:val="${pick([0, 0, 0, 1, 1, 2, 3, 5])}"/>` : ""}<w:numId w:val="${pick([1, 1, 2, 2, 3, 9])}"/></w:numPr>`;
  function paragraph(depth) { return `<w:p>${chance(0.6) ? `<w:pPr>${chance(0.5) ? `<w:pStyle w:val="${pick(["Heading1", "Heading2", "Quote", "Missing", "ListBullet", "Normal", "Body", "Odd"])}"/>` : ""}${chance(0.45) ? numbering() : ""}${chance(0.06) ? "<w:rPr><w:del/></w:rPr>" : ""}</w:pPr>` : ""}${some(4, () => inParagraph(depth))}</w:p>`; }
  const cell = (depth) => `<w:tc>${chance(0.5) ? `<w:tcPr>${chance(0.3) ? `<w:gridSpan w:val="${pick([1, 2, 3])}"/>` : ""}${chance(0.35) ? `<w:vMerge${pick(["", ' w:val="continue"', ' w:val="restart"'])}/>` : ""}</w:tcPr>` : ""}${some(2, () => block(depth + 1))}</w:tc>`;
  const row = (depth) => `<w:tr>${chance(0.35) ? `<w:trPr>${chance(0.7) ? "<w:tblHeader/>" : ""}${chance(0.1) ? "<w:del/>" : ""}</w:trPr>` : ""}${some(3, () => chance(0.05) ? sdt(() => cell(depth)) : chance(0.04) ? pick(['<w:bookmarkStart w:name="b3"/>', "<zz:odd/>"]) : cell(depth))}</w:tr>`;
  const table = (depth) => `<w:tbl><w:tblPr>${chance(0.4) ? `<w:tblStyle w:val="${pick(["Grid", "Missing"])}"/>` : ""}</w:tblPr>${some(4, () => chance(0.05) ? sdt(() => row(depth)) : chance(0.03) ? '<w:bookmarkStart w:name="b4"/>' : row(depth))}</w:tbl>`;
  function block(depth) { return chance(depth > 2 ? 0 : 0.14) ? table(depth) : chance(0.05) ? sdt(() => paragraph(depth)) : chance(0.02) ? pick(['<w:bookmarkStart w:name="top"/>', "<zz:top/>", "<w:sectPr/>"]) : paragraph(depth); }
  const notes = (kind, id) => `<w:${kind}s ${NS}><w:${kind} w:type="separator" w:id="0"><w:p/></w:${kind}><w:${kind} w:id="${id}"${kind === "comment" ? ' w:initials="AB" w:author="x"' : ""}>${some(2, () => paragraph(1))}</w:${kind}></w:${kind}s>`;
  const style = (type, id, name, extra = "") => `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${extra}</w:style>`;
  const level = (i, fmt, extra = "") => `<w:lvl w:ilvl="${i}"><w:numFmt w:val="${fmt}"/>${extra}</w:lvl>`;
  const links = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="img1" Type="${REL}image" Target="media/a.png"/><Relationship Id="link1" Type="${REL}hyperlink" Target="http://l.com/?a=1&amp;b=2" TargetMode="External"/><Relationship Id="link2" Type="${REL}hyperlink" Target="http://m.com/#old" TargetMode="External"/><Relationship Id="ext1" Type="${REL}image" Target="http://e.com/i.png" TargetMode="External"/></Relationships>`;
  return {
    "word/_rels/footnotes.xml.rels": links,
    "word/_rels/endnotes.xml.rels": links,
    "word/_rels/comments.xml.rels": links,
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/></Types>',
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="a" Type="${REL}officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": links,
    "word/document.xml": `<?xml version="1.0" encoding="UTF-8"?>\n<w:document ${NS}><w:body>${Array.from({ length: 1 + Math.floor(r() * 9) }, () => block(0)).join(chance(0.3) ? "\n  " : "")}<w:sectPr/></w:body></w:document>`,
    "word/styles.xml": `<w:styles ${NS}>${style("paragraph", "Heading1", "heading 1")}${style("paragraph", "Heading2", "Heading 2")}${style("paragraph", "Quote", "Quote")}${style("paragraph", "ListBullet", "List Bullet", '<w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr>')}${style("paragraph", "Normal", "Normal")}${style("paragraph", "Odd", "Heading 9 odd")}${style("character", "Strong", "Strong")}${style("character", "Hyperlink", "Hyperlink")}${style("character", "Code", "Code")}${style("character", "Plain", "Plain")}${style("table", "Grid", "Table Grid")}${style("numbering", "Linked", "Linked", '<w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr>')}</w:styles>`,
    "word/numbering.xml": `<w:numbering ${NS}><w:abstractNum w:abstractNumId="1">${[0, 1, 2, 3, 4, 5].map((i) => level(i, "bullet", i === 1 ? '<w:pStyle w:val="ListBullet"/>' : "")).join("")}</w:abstractNum><w:abstractNum w:abstractNumId="2">${[0, 1, 2, 3, 4].map((i) => level(i, i % 2 ? "bullet" : "decimal")).join("")}</w:abstractNum><w:abstractNum w:abstractNumId="3"><w:numStyleLink w:val="Linked"/></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="2"/></w:num><w:num w:numId="3"><w:abstractNumId w:val="3"/></w:num></w:numbering>`,
    "word/footnotes.xml": notes("footnote", 1),
    "word/endnotes.xml": notes("endnote", 2),
    "word/comments.xml": notes("comment", 3),
    "word/media/a.png": PNG,
  };
}

const RICH = { idPrefix: "q-", ignoreEmptyParagraphs: false, styleMap: ["u => em.under", "all-caps => span.caps", "small-caps => span.small", "highlight[color='yellow'] => mark.yellow", "highlight => mark", "comment-reference => sup", "br[type='page'] => hr", "table => table.grid[border='1']", "p[style-name^='Head'] => section > h2:fresh", "r[style-name='Hyperlink'] => span.link", "p:unordered-list(1) => div.list > p.item:fresh", "strike => del", "b => b", "p.Quote => blockquote > p:separator('\\n')", "r.Code => !", "p.Body => !"] };
const attempt = async (f) => { try { return await f(); } catch (e) { return { value: "FAILED", messages: [], reason: String(e.message).slice(0, 120) }; } };
(async () => {
  if (process.env.DUMP) { console.log(generator(Number(fromText))['word/document.xml'].replace(/<w:body>|<\/w:(p|tr|tbl|r)>/g, '$&\n')); return; }
  const from = Number(fromText), count = Number(countText);
  let same = 0, sameMessages = 0, refused = 0, shown = 0, bytes = 0;
  for (let seed = from; seed < from + count; seed++) {
    const zip = new JSZip();
    for (const [name, body] of Object.entries(generator(seed))) zip.file(name, body);
    const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    if (process.env.SAVE_TO) { require("fs").writeFileSync(path.join(process.env.SAVE_TO, `${seed}.docx`), buffer); continue; }
    const mode = ["default", "rich", "raw"][seed % 3];
    const go = (lib) => attempt(() => mode === "raw" ? lib.extractRawText({ buffer }) : lib.convertToHtml({ buffer }, mode === "rich" ? RICH : {}));
    const [want, got] = [await go(mammoth), await go(ours)];
    if (want.value === "FAILED" && got.value === "FAILED") { refused++; continue; }
    const messages = (x) => x.messages.map((m) => `${m.type}: ${m.message}`).join("\n");
    bytes += want.value.length;
    if (want.value === got.value) { same++; if (messages(want) === messages(got)) { sameMessages++; continue; } }
    if (shown++ >= Number(process.env.SHOW ?? 6)) continue;
    const a = want.value === got.value ? messages(want) : want.value, b = want.value === got.value ? messages(got) : got.value;
    let at = 0;
    while (a[at] === b[at] && at < a.length) at++;
    console.log(`seed ${seed} ${mode} ${want.value === got.value ? "MESSAGES" : "HTML"} at ${at} ${want.reason ?? ""} ${got.reason ?? ""}\n   want ${JSON.stringify(a.slice(Math.max(0, at - 110), at + 110))}\n   got  ${JSON.stringify(b.slice(Math.max(0, at - 110), at + 110))}`);
  }
  console.log(`FUZZ ${count} files: ${same} same, ${sameMessages} same messages too, ${refused} refused by both, ${bytes} characters compared`);
})();
