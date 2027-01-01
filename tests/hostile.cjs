const path = require("path"), fs = require("fs"), { tmpdir } = require("os"), { spawnSync } = require("child_process");
const [, , mammothDir, listFile, mutationsText] = process.argv;
const ours = require("../npm");
const JSZip = require(require.resolve("jszip", { paths: [path.resolve(mammothDir)] }));
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
const doc = (body) => `<w:document ${W}><w:body>${body}</w:body></w:document>`;
const wrap = (open, close, n, inner) => open.repeat(n) + inner + close.repeat(n);
const P = "<w:p><w:r><w:t>x</w:t></w:r></w:p>";
const CASES = {
  "200 MB of spaces in one file": () => doc(P) + " ".repeat(200e6),
  "300 MB part, over the limit": () => doc(P) + " ".repeat(300e6),
  "100,000 nested tables": () => doc(wrap("<w:tbl><w:tr><w:tc>", "</w:tc></w:tr></w:tbl>", 1e5, P)),
  "83 nested tables, just under the limit": () => doc(wrap("<w:tbl><w:tr><w:tc>", "</w:tc></w:tr></w:tbl>", 83, P)),
  "250 nested smart tags": () => doc(`<w:p>${wrap("<w:smartTag>", "</w:smartTag>", 250, "<w:r><w:t>x</w:t></w:r>")}</w:p>`),
  "390 nested text boxes": () => doc(wrap("<w:p><w:r><w:pict><v:textbox><w:txbxContent>", "</w:txbxContent></v:textbox></w:pict></w:r></w:p>", 390, P)),
  "48 nested text boxes around 5 MB": () => doc(wrap("<w:p><w:r><w:pict><v:textbox><w:txbxContent>", "</w:txbxContent></v:textbox></w:pict></w:r></w:p>", 48, P.repeat(150000))),
  "48 nested checkboxes around 5 MB": () => doc(wrap("<w:sdt><w:sdtPr><w14:checkbox/></w:sdtPr><w:sdtContent>", "</w:sdtContent></w:sdt>", 48, P.repeat(150000))),
  "390 nested text boxes around 5 MB": () => doc(wrap("<w:p><w:r><w:pict><v:textbox><w:txbxContent>", "</w:txbxContent></v:textbox></w:pict></w:r></w:p>", 390, P.repeat(150000))),
  "900 nested checkboxes around 5 MB": () => doc(wrap("<w:sdt><w:sdtPr><w14:checkbox/></w:sdtPr><w:sdtContent>", "</w:sdtContent></w:sdt>", 900, P.repeat(150000))),
  "1,000,000 paragraphs": () => doc(P.repeat(1e6)),
  "200,000 table columns in one row": () => doc(`<w:tbl><w:tr>${"<w:tc/>".repeat(2e5)}</w:tr><w:tr>${"<w:tc><w:tcPr><w:vMerge/></w:tcPr></w:tc>".repeat(2e5)}</w:tr></w:tbl>`),
  "60,000 attributes on one tag": () => doc(`<w:p ${Array.from({ length: 6e4 }, (_, i) => `a${i}=""`).join(" ")}/>`),
  "50,000 namespaces": () => doc(`<w:p ${Array.from({ length: 5e4 }, (_, i) => `xmlns:n${i}="u"`).join(" ")}>${"<w:r/>".repeat(2e4)}</w:p>`),
  "50,000 open link fields": () => doc(`<w:p>${'<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>HYPERLINK "u"</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>'.repeat(5e4)}</w:p>`),
  "50,000 open plain fields": () => doc(`<w:p>${'<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:t>x</w:t></w:r>'.repeat(5e4)}</w:p>`),
  "50,000 deleted paragraphs": () => doc("<w:p><w:pPr><w:rPr><w:del/></w:rPr></w:pPr><w:r><w:t>x</w:t></w:r></w:p>".repeat(5e4) + P),
  "50,000 unknown style ids": () => doc(Array.from({ length: 5e4 }, (_, i) => `<w:p><w:pPr><w:pStyle w:val="s${i}"/></w:pPr></w:p>`).join("")),
  "billion laughs entities": () => `<!DOCTYPE l [<!ENTITY a "aaaaaaaaaa">${Array.from({ length: 9 }, (_, i) => `<!ENTITY ${"bcdefghij"[i]} "${`&${"abcdefghi"[i]};`.repeat(10)}">`).join("")}]>` + doc("<w:p><w:r><w:t>&j;</w:t></w:r></w:p>"),
  "file entity": () => `<!DOCTYPE l [<!ENTITY a SYSTEM "file:///etc/passwd">]>` + doc("<w:p><w:r><w:t>&a;</w:t></w:r></w:p>"),
  "script in a link and in text": () => doc('<w:p><w:hyperlink w:anchor="&quot;&gt;&lt;script&gt;"><w:r><w:t>&lt;script&gt;alert(1)&lt;/script&gt;</w:t></w:r></w:hyperlink></w:p>'),
  "240 nested fractions": () => doc(`<w:p><m:oMath>${wrap("<m:f><m:num>", "</m:num></m:f>", 120, "<m:r><m:t>x</m:t></m:r>")}</m:oMath></w:p>`),
  "100,000 parts in one pair of brackets": () => doc(`<w:p><m:oMath><m:d>${"<m:e/>".repeat(1e5)}</m:d></m:oMath></w:p>`),
  "50,000 equations in one paragraph": () => doc(`<w:p>${"<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>".repeat(5e4)}</w:p>`),
  "one equation with 200,000 signs": () => doc(`<w:p><m:oMath><m:r><m:t>${"α".repeat(2e5)}</m:t></m:r></m:oMath></w:p>`),
  "20,000 cells that each claim 9,999 columns": () => doc(`<w:tbl>${`<w:tr>${'<w:tc><w:tcPr><w:gridSpan w:val="9999"/></w:tcPr></w:tc>'.repeat(20)}</w:tr>`.repeat(1000)}</w:tbl>`),
  "raw NUL markers in text": () => doc("<w:p><w:r><w:t>\u00000\u0000</w:t></w:r></w:p>"),
  "cut in the middle": () => doc(P.repeat(50)).slice(0, 900),
  "not XML": () => "hello",
  "empty part": () => "",
};
const line = (text) => text.replace(/\0/g, "\\0").slice(0, 110);
async function inWasm(buffer, convert = ours.convertToHtml) {
  const from = performance.now();
  try { const r = await convert({ buffer }); return { took: performance.now() - from, said: `ok, ${r.value.length} characters: ${line(r.value.slice(0, 60))}` }; } catch (e) { return { took: performance.now() - from, said: `refused: ${e.message}${e.cause ? ` (${e.cause})` : ""}`, trap: e.cause instanceof WebAssembly.RuntimeError }; }
}
function inNative(buffer, ...flags) {
  const file = path.join(tmpdir(), `hostile-${process.pid}.docx`);
  fs.writeFileSync(file, buffer);
  const from = performance.now();
  const r = spawnSync(path.join(__dirname, "../out/blood-docx"), [...(flags.length ? flags : ["--html"]), file], { maxBuffer: 2 ** 30, timeout: 60000 });
  fs.rmSync(file);
  return { took: performance.now() - from, signal: r.signal, status: r.status };
}
function damageZip(source, r) {
  const buffer = Buffer.from(source);
  for (let k = 0; k <= r(8); k++) buffer[r(buffer.length)] = r(256);
  return r(4) === 0 ? buffer.subarray(0, r(buffer.length)) : buffer;
}

function damageBytes(body, r) {
  const at = r(body.length), to = r(body.length), size = r(40);
  if (r(2)) body.copy(body, at, to, Math.min(body.length, to + size));
  else body[at] = r(256);
}

async function openZip(source) {
  try { return await JSZip.loadAsync(source); } catch (error) {
    if (/zip|encrypted|compression|central directory/i.test(error.message)) return undefined;
    throw error;
  }
}

async function damagePart(source, r) {
  if (source.readUInt32LE(0) !== 0x04034b50) return undefined;
  const zip = await openZip(source);
  if (!zip) return undefined;
  const names = Object.keys(zip.files).filter((n) => /^word\/(document|styles|numbering|footnotes|comments)\.xml$|rels$/.test(n));
  if (names.length === 0) return undefined;
  const name = names[r(names.length)], body = Buffer.from(await zip.file(name).async("nodebuffer"));
  if (body.length === 0) return undefined;
  for (let k = 0; k <= r(6); k++) damageBytes(body, r);
  zip.file(name, body);
  return zip.generateAsync({ type: "nodebuffer" });
}

(async () => {
  let bad = 0;
  for (const [name, make] of Object.entries(process.env.ONLY_MUTATIONS ? {} : CASES)) {
    const zip = new JSZip();
    zip.file("word/document.xml", make());
    const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 1 } });
    const w = await inWasm(buffer), n = inNative(buffer);
    const wm = await inWasm(buffer, ours.convertToMarkdown), nm = inNative(buffer, "--markdown");
    const broken = (a, b) => a.trap || b.signal || ![0, 1].includes(b.status) || a.took > 5000 || b.took > 5000;
    const broke = broken(wm, nm) || w.trap || n.signal || ![0, 1].includes(n.status) || w.took > 5000 || n.took > 5000;
    if (broke) bad++;
    console.log(`${broke ? "BAD " : "ok  "} ${name} [${(buffer.length / 1024).toFixed(0)} KB] wasm ${w.took.toFixed(0)} ms, native ${n.took.toFixed(0)} ms status ${n.status} ${n.signal ?? ""}, Markdown ${wm.took.toFixed(0)} and ${nm.took.toFixed(0)} ms status ${nm.status} ${nm.signal ?? ""}\n       ${w.said}`);
  }
  let s = Number(process.env.SEED ?? 1);
  const r = (n) => { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0; return ((s ^ s >>> 14) >>> 0) % n; };
  const files = fs.readFileSync(listFile, "utf8").trim().split("\n").filter((f) => fs.statSync(f).size < 60000 && fs.statSync(f).size > 4 && !/encrypt|protect|password|truncat|corrupt/i.test(f));
  const outcome = { ok: 0, refused: 0, trap: 0, slow: 0 };
  for (let i = 0; i < Number(mutationsText); i++) {
    const source = fs.readFileSync(files[r(files.length)]);
    const buffer = i % 2 ? await damagePart(source, r) : damageZip(source, r);
    if (!buffer) continue;
    const w = await inWasm(buffer, i % 3 ? ours.convertToHtml : ours.convertToMarkdown);
    if (w.trap) { outcome.trap++; console.log(`TRAP mutation ${i}: ${w.said}`); fs.writeFileSync(path.join(tmpdir(), `trap-${process.env.SEED ?? 1}-${i}.docx`), buffer); }
    else if (w.took > 2000) outcome.slow++;
    else outcome[w.said.startsWith("ok") ? "ok" : "refused"]++;
  }
  console.log(`MUTATIONS ${JSON.stringify(outcome)}; hostile cases that broke: ${bad}`);
})();
