const path = require("path"), fs = require("fs"), { tmpdir } = require("os"), { spawnSync } = require("child_process");
const [, , mammothDir, listFile, mutationsText] = process.argv;
const ours = require("../npm");
const JSZip = require(require.resolve("jszip", { paths: [path.resolve(mammothDir)] }));
const { xlsx, pptx, row, inline, number, paragraph, shape, frame, table, P } = require("../npm/test/office.js");

const sheet = (rows, options) => xlsx([{ name: "S", rows }], options);
const wrap = (open, close, n, inner) => open.repeat(n) + inner + close.repeat(n);
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join("");
const column = (i) => { let name = ""; for (let left = i + 1; left > 0; left = Math.floor((left - 1) / 26)) name = String.fromCharCode(65 + ((left - 1) % 26)) + name; return name; };
const chartPart = (inside) => `<c:chartSpace xmlns:c="urn:c"><c:chart><c:plotArea><c:barChart>${inside}</c:barChart></c:plotArea></c:chart></c:chartSpace>`;
const withChart = (shapes, chart) => pptx([{ shapes, links: [["c", "chart", "../charts/chart1.xml"]] }], { parts: { "ppt/charts/chart1.xml": chart } });
const chartFrame = '<c:chart xmlns:c="urn:c" r:id="c"/>';
const point = (i) => `<c:pt idx="${i}"><c:v>1</c:v></c:pt>`;

const CASES = {
  "300 MB sheet, over the limit": () => sheet(row(inline("x")) + " ".repeat(300e6)),
  "300,000 rows": () => sheet(many(3e5, (i) => row(number(i), inline("word")))),
  "one 1 MB string in 100,000 cells": () => sheet(many(1e5, () => row('<c t="s"><v>0</v></c>')), { shared: ["x".repeat(1e6)] }),
  "10,000 sheets that name one part": () => xlsx(Array.from({ length: 1e4 }, (_, i) => ({ name: `s${i}`, path: "worksheets/one.xml", rows: row(inline("x")) }))),
  "1,000 sheets that each claim a far corner": () => xlsx(Array.from({ length: 1e3 }, (_, i) => ({ name: `s${i}`, rows: '<row><c r="A1"><v>1</v></c></row><row r="300"><c r="XFD300"><v>2</v></c></row>' }))),
  "every cell on a 16,000 step diagonal": () => sheet(many(16e3, (i) => `<row r="${i + 1}">${number(1, 0, column(i) + (i + 1))}</row>`)),
  "1,000,000 cells at one corner": () => sheet(`<row r="1048576">${'<c r="XFD1048576"><v>1</v></c>'.repeat(1e6)}</row>`),
  "row and column numbers past every limit": () => sheet(`<row r="18446744073709551615"><c r="ZZZZZZZZZZZZZZZZ99999999999999999999"><v>1</v></c><c><v>2</v></c></row><row><c><v>3</v></c></row>`),
  "numbers with absurd exponents and lengths": () => sheet(row(number("1e999999999"), number("-1e-999999999"), number("9".repeat(1e6)), number("1e400"), number("1e-400"), number("1e400", 1), number("1e400", 2), number("NaN", 1), number(".e.", 1)), { styles: [0, 14, 10] }),
  "a number format of 1 MB used 10,000 times": () => sheet(many(1e4, (i) => row(number(i, 1))), { styles: [0, 200], formats: [[200, '"' + "y".repeat(1e6) + '"0']] }),
  "200,000 numbers of 4,000 digits": () => sheet(many(2000, () => row('<c s="1"><v>1e4000</v></c>'.repeat(100))), { styles: [0, 1] }),
  "200,000 numbers of 300 digits": () => sheet(many(2000, () => row('<c s="1"><v>1e300</v></c>'.repeat(100))), { styles: [0, 4] }),
  "a format of 255 text signs on 200,000 cells": () => sheet(many(2000, () => row('<c s="1"><v>1.23456789012345E-7</v></c>'.repeat(100))), { styles: [0, 200], formats: [[200, "@".repeat(255)]] }),
  "a format of 250 words on 2,000,000 cells": () => sheet(many(2e4, () => row('<c s="1"><v>1</v></c>'.repeat(100))), { styles: [0, 200], formats: [[200, '"' + "w".repeat(250) + '"0']] }),
  "a 4,096 letter series name over 200,000 points": () => withChart(frame(chartFrame), chartPart(`<c:ser><c:tx><c:v>${"n".repeat(4096)}</c:v></c:tx><c:val><c:numLit>${many(2e5, point)}</c:numLit></c:val></c:ser>` + "<c:ser></c:ser>".repeat(20))),
  "200,000 chart points under a long format": () => withChart(frame(chartFrame), chartPart(`<c:ser><c:val><c:numRef><c:numCache><c:formatCode>"${"w".repeat(250)}"0</c:formatCode>${many(2e5, point).repeat(8)}</c:numCache></c:numRef></c:val></c:ser>`)),
  "8,000,000 one letter cells": () => sheet(many(8e4, () => row('<c><v>1</v></c>'.repeat(100)))),
  "4,000,000 chart points with no text": () => withChart(frame(chartFrame), chartPart(`<c:ser><c:val><c:numLit>${'<c:pt idx="1"/>'.repeat(4e6)}</c:numLit></c:val></c:ser>`)),
  "5,000 slides that share a chart and notes": () => pptx(Array.from({ length: 5000 }, () => ({ shapes: frame(chartFrame), links: [["c", "chart", "../charts/chart1.xml"], ["n", "notesSlide", "../notesSlides/n.xml"]] })), { parts: { "ppt/charts/chart1.xml": chartPart(`<c:ser><c:val><c:numLit>${many(2e4, point)}</c:numLit></c:val></c:ser>`), "ppt/notesSlides/n.xml": `<p:notes ${P}><p:cSld><p:spTree>${shape(paragraph("n".repeat(1e5)), "body")}</p:spTree></p:cSld></p:notes>` } }),
  "two series with 200,000 different x values each": () => withChart(frame(chartFrame), chartPart(["1", "2"].map((x) => `<c:ser><c:xVal><c:numLit>${many(2e5, (i) => `<c:pt idx="${i}"><c:v>${x}</c:v></c:pt>`)}</c:numLit></c:xVal><c:yVal><c:numLit>${many(2e5, point)}</c:numLit></c:yVal></c:ser>`).join(""))),
  "2,000,000 fractions that are not exact": () => sheet(many(2e4, () => row('<c s="1"><v>0.333333333333</v></c>'.repeat(100))), { styles: [0, 200], formats: [[200, "# ???/???"]] }),
  "200,000 tiny numbers under a whole format": () => sheet(many(2000, () => row('<c s="1"><v>1e-320</v></c>'.repeat(100))), { styles: [0, 1] }),
  "odd number formats": () => sheet(row(...Array.from({ length: 12 }, (_, i) => number("-123456.789e3", i + 1))), { styles: [0, ...Array.from({ length: 12 }, (_, i) => 200 + i)], formats: ['"', "\\", "[", "[$", "_", "*", "0.".repeat(120), "#".repeat(250) + "E+" + "0", ",".repeat(250), "0" + "%".repeat(200), "E+0", "é€_é*€[$₹-1]0"].map((code, i) => [200 + i, code]) }),
  "100,000 nested elements in a sheet": () => sheet(wrap("<a>", "</a>", 1e5, "")),
  "100,000 nested elements in a cell": () => sheet(row(`<c t="inlineStr"><is>${wrap("<r>", "</r>", 1e5, "<t>x</t>")}</is></c>`)),
  "billion laughs entities": () => sheet("", { parts: { "xl/worksheets/sheet1.xml": `<!DOCTYPE l [<!ENTITY a "aaaaaaaaaa">${Array.from({ length: 9 }, (_, i) => `<!ENTITY ${"bcdefghij"[i]} "${`&${"abcdefghi"[i]};`.repeat(10)}">`).join("")}]><worksheet><sheetData><row><c t="inlineStr"><is><t>&j;</t></is></c></row></sheetData></worksheet>` } }),
  "a sheet cut in the middle": () => sheet("", { parts: { "xl/worksheets/sheet1.xml": "<worksheet><sheetData><row><c><v>1</v>" } }),
  "a sheet with mismatched tags": () => sheet("", { parts: { "xl/worksheets/sheet1.xml": "<worksheet><sheetData></row></sheetData></worksheet>" } }),
  "script in a cell and a sheet name": () => xlsx([{ name: '"><script>', rows: row(inline("<script>alert(1)</script>")) }]),
  "100,000 slides that name one part": () => pptx([shape(paragraph("x"))], { parts: { "ppt/presentation.xml": `<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst>${'<p:sldId id="256" r:id="rId1"/>'.repeat(1e5)}</p:sldIdLst></p:presentation>` } }),
  "100,000 frames that name one chart": () => withChart(frame(chartFrame).repeat(1e5), chartPart(`<c:ser><c:val><c:numLit>${many(2000, point)}</c:numLit></c:val></c:ser>`)),
  "20,000 series that each have their own point": () => withChart(frame(chartFrame), chartPart(many(2e4, (i) => `<c:ser><c:val><c:numLit>${point(i)}</c:numLit></c:val></c:ser>`))),
  "a 1 MB series name over 50,000 points": () => withChart(frame(chartFrame), chartPart(`<c:ser><c:tx><c:v>${"n".repeat(1e6)}</c:v></c:tx><c:val><c:numLit>${many(5e4, point)}</c:numLit></c:val></c:ser>` + many(20, (i) => `<c:ser><c:val><c:numLit>${point(1e5 + i)}</c:numLit></c:val></c:ser>`))),
  "a 1 MB link on 100,000 runs": () => pptx([{ shapes: shape(`<a:p>${'<a:r><a:rPr><a:hlinkClick r:id="l"/></a:rPr><a:t>x</a:t></a:r>'.repeat(1e5)}</a:p>`), links: [["l", "hyperlink", "http://x/" + "a".repeat(1e6), "External"]] }]),
  "200,000 bullets at absurd depths": () => pptx([shape(many(2e5, (i) => paragraph("x", `<a:pPr lvl="${i % 7 === 0 ? 99999999999 : i % 12}"/>`)), "body")]),
  "100,000 nested groups": () => pptx([wrap("<p:grpSp>", "</p:grpSp>", 1e5, shape(paragraph("x")))]),
  "250 nested groups": () => pptx([wrap("<p:grpSp>", "</p:grpSp>", 250, "")]),
  "a table with 100,000 cells in one row": () => pptx([table([Array(1e5).fill("x"), ["y"]])]),
  "a table with 100,000 uneven rows": () => pptx([table([Array(5000).fill("x"), ...Array.from({ length: 1e5 }, () => ["y"])])]),
  "notes shared by every slide": () => pptx(Array.from({ length: 2000 }, () => ({ shapes: "", links: [["n", "notesSlide", "../notesSlides/one.xml"]] })), { parts: { "ppt/notesSlides/one.xml": `<p:notes xmlns:p="urn:p" xmlns:a="urn:a"><p:cSld><p:spTree>${shape(paragraph("n".repeat(1e6)), "body")}</p:spTree></p:cSld></p:notes>` } }),
};

const MOST_NATIVE_MB = 800;
const MOST_NODE_MB = 1200;
const kind = (buffer) => (buffer.includes("ppt/presentation.xml") ? ".pptx" : ".xlsx");
const line = (text) => text.replace(/\0/g, "\\0").slice(0, 110);
async function inWasm(buffer, convert = ours.convertToMarkdown) {
  const from = performance.now();
  try { const r = await convert({ buffer }); return { took: performance.now() - from, said: `ok, ${r.value.length} characters: ${line(r.value.slice(0, 60))}` }; } catch (e) { return { took: performance.now() - from, said: `refused: ${e.message}${e.cause ? ` (${e.cause})` : ""}`, trap: e.cause instanceof WebAssembly.RuntimeError }; }
}
const CHILD = `
const ours = require(process.argv[1]), fs = require("fs");
const buffer = fs.readFileSync(process.argv[2]), from = performance.now();
ours[process.argv[3]]({ buffer }).then(
  (r) => ({ said: "ok, " + r.value.length + " characters: " + JSON.stringify(r.value.slice(0, 60)) }),
  (e) => ({ said: "refused: " + e.message, trap: e.cause instanceof WebAssembly.RuntimeError }),
).then((found) => console.log(JSON.stringify({ ...found, took: performance.now() - from, mb: process.resourceUsage().maxRSS / 1024 })));
`;
function inNode(file, convert) {
  const r = spawnSync(process.execPath, ["-e", CHILD, path.join(__dirname, "../npm"), file, convert], { encoding: "utf8", timeout: 120000 });
  return r.status === 0 ? JSON.parse(r.stdout) : { said: `died: ${r.signal ?? r.status}`, trap: true, took: Infinity, mb: Infinity };
}
function inNative(file) {
  const mac = process.platform === "darwin";
  const from = performance.now();
  const r = spawnSync("/usr/bin/time", [mac ? "-l" : "-v", path.join(__dirname, "../out/blood-docx"), "--markdown", file], { maxBuffer: 2 ** 30, timeout: 60000 });
  const report = String(r.stderr);
  const peak = mac ? /(\d+)\s+maximum resident set size/.exec(report) : /Maximum resident set size \(kbytes\): (\d+)/.exec(report);
  const mb = peak ? Number(peak[1]) / (mac ? 1048576 : 1024) : Infinity;
  return { took: performance.now() - from, signal: r.signal, status: r.status, mb };
}
function damageZip(source, r) {
  const buffer = Buffer.from(source);
  for (let k = 0; k <= r(8); k++) buffer[r(buffer.length)] = r(256);
  return r(4) === 0 ? buffer.subarray(0, r(buffer.length)) : buffer;
}
function damageBytes(body, r) {
  const at = r(body.length), to = r(body.length), size = r(40);
  if (r(2)) body.copy(body, at, to, Math.min(body.length, to + size));
  else body[at] = r(2) ? r(256) : 48 + r(10);
}
async function damagePart(source, r) {
  let zip;
  try { zip = await JSZip.loadAsync(source); } catch { return undefined; }
  const names = Object.keys(zip.files).filter((n) => /^(xl|ppt)\/.*(workbook|sheet\d+|sharedStrings|styles|presentation|slide\d+|notesSlide\d+|chart\d+|data\d+)\.xml$|rels$/.test(n));
  if (names.length === 0) return undefined;
  const name = names[r(names.length)];
  let body;
  try { body = Buffer.from(await zip.file(name).async("nodebuffer")); } catch { return undefined; }
  if (body.length === 0) return undefined;
  for (let k = 0; k <= r(6); k++) damageBytes(body, r);
  zip.file(name, body);
  return zip.generateAsync({ type: "nodebuffer" });
}

(async () => {
  let bad = 0;
  for (const [name, make] of Object.entries(process.env.ONLY_MUTATIONS ? {} : CASES)) {
    if (process.env.ONLY_CASE && !name.includes(process.env.ONLY_CASE)) continue;
    const buffer = make();
    const file = path.join(tmpdir(), `hostile-office-${process.pid}${kind(buffer)}`);
    fs.writeFileSync(file, buffer);
    const n = inNative(file);
    const runs = ["convertToMarkdown", "convertToHtml", "extractRawText"].map((convert) => inNode(file, convert));
    fs.rmSync(file);
    const took = Math.max(...runs.map((x) => x.took)), mb = Math.max(...runs.map((x) => x.mb));
    const broke = runs.some((x) => x.trap) || took > 5000 || mb > MOST_NODE_MB || n.signal || ![0, 1].includes(n.status) || n.took > 5000 || n.mb > MOST_NATIVE_MB;
    if (broke) bad++;
    console.log(`${broke ? "BAD " : "ok  "} ${name} [${(buffer.length / 1024).toFixed(0)} KB] wasm ${took.toFixed(0)} ms ${mb.toFixed(0)} MB, native ${n.took.toFixed(0)} ms ${n.mb.toFixed(0)} MB status ${n.status} ${n.signal ?? ""}\n       ${runs[0].said}`);
  }
  let s = Number(process.env.SEED ?? 1);
  const r = (n) => { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0; return ((s ^ s >>> 14) >>> 0) % n; };
  const files = fs.readFileSync(listFile, "utf8").trim().split("\n").filter((f) => fs.statSync(f).size < 60000 && fs.statSync(f).size > 4 && !/encrypt|protect|password|truncat|corrupt/i.test(f));
  const outcome = { ok: 0, refused: 0, trap: 0, slow: 0 };
  let tried = 0;
  for (let i = 0; tried < Number(mutationsText); i++) {
    const source = fs.readFileSync(files[r(files.length)]);
    const buffer = i % 4 ? await damagePart(source, r) : damageZip(source, r);
    if (!buffer) continue;
    tried++;
    const w = await inWasm(buffer, [ours.convertToHtml, ours.convertToMarkdown, ours.extractRawText][i % 3]);
    if (w.trap) { outcome.trap++; console.log(`TRAP mutation ${i}: ${w.said}`); fs.writeFileSync(path.join(tmpdir(), `trap-office-${process.env.SEED ?? 1}-${i}`), buffer); }
    else if (w.took > 2000) outcome.slow++;
    else outcome[w.said.startsWith("ok") ? "ok" : "refused"]++;
  }
  if (bad || outcome.trap) process.exitCode = 1;
  console.log(`MUTATIONS ${tried} ${JSON.stringify(outcome)}; hostile cases that broke: ${bad}`);
})();
