import { createRequire } from "node:module";
const { docx, NAMESPACES } = createRequire(import.meta.url)("../npm/test/docx.js");

const run = (text, style = "") => `<w:r><w:rPr>${style}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const block = (inner, style = "") => `<w:p><w:pPr>${style}</w:pPr>${inner}</w:p>`;
const heading = (level, text) => block(run(text), `<w:pStyle w:val="Heading${level}"/>`);
const item = (text) => block(run(text), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
const row = (cells, first) => `<w:tr>${first ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells.map((c) => `<w:tc>${block(run(c))}</w:tc>`).join("")}</w:tr>`;
const sign = (text) => `<m:r><m:t>${text}</m:t></m:r>`;
const power = `<m:sSup><m:e><m:d><m:e>${sign("1+")}<m:f><m:num>${sign("r")}</m:num><m:den>${sign("12")}</m:den></m:f></m:e></m:d></m:e><m:sup>${sign("n")}</m:sup></m:sSup>`;

const body = [
  heading(1, "Supply agreement"),
  block(run("This agreement covers paper and ink for the ") + run("Harbour Street", "<w:b/>") + run(" ", "<w:b/>") + run("print shop, from ") + run("1 March 2027", "<w:b/>") + run(".")),
  heading(2, "Prices"),
  `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="2250"/><w:gridCol w:w="2250"/></w:tblGrid>${row(["Item", "Unit", "Price"], true)}${row(["Cotton paper, A3", "Ream", "$48"])}${row(["Carbon ink, black", "Litre", "$31"])}</w:tbl>`,
  heading(2, "Payment terms"),
  item("Pay within 30 days of the invoice date."),
  item("A late invoice grows each month at the yearly rate r."),
  block(`<m:oMathPara><m:oMath>${sign("A=P")}${power}</m:oMath></m:oMathPara>`),
].join("");

const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const TYPES = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const relations = (list) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target]) => `<Relationship Id="${id}" Type="${OFFICE}/${type}" Target="${target}"/>`).join("")}</Relationships>`;
const style = (level, size) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;

export const sampleFile = () => docx(body, {
  "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPES}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TYPES}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TYPES}.numbering+xml"/></Types>`,
  "_rels/.rels": relations([["d", "officeDocument", "word/document.xml"]]),
  "word/_rels/document.xml.rels": relations([["s", "styles", "styles.xml"], ["n", "numbering", "numbering.xml"]]),
  "word/styles.xml": `<w:styles ${NAMESPACES}>${style(1, 36)}${style(2, 26)}</w:styles>`,
  "word/numbering.xml": `<w:numbering ${NAMESPACES}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
});
