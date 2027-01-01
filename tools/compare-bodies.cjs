const fs = require("fs"), path = require("path");
const [, , mammothDir, file] = process.argv;
const mammoth = require(path.resolve(mammothDir)), ours = require("../npm");
const JSZip = require(require.resolve("jszip", { paths: [path.resolve(mammothDir)] }));
const attempt = async (f) => { try { const r = await f(); return r.value + "\n" + r.messages.map((m) => `${m.type}: ${m.message}`).join("\n"); } catch (e) { return "FAILED " + e.message; } };
(async () => {
  let same = 0, refused = 0;
  for (const body of JSON.parse(fs.readFileSync(file))) {
    const ids = new Set([...body.matchAll(/ r:(?:id|embed|link)="([^"]+)"/g)].map((m) => m[1]));
    const zip = new JSZip();
    zip.file("word/document.xml", body);
    zip.file("word/a.png", "image");
    zip.file("word/_rels/document.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${[...ids].map((id) => `<Relationship Id="${id}" Target="a.png"/>`).join("")}</Relationships>`);
    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    for (const options of [{}, { styleMap: "comment-reference => sup\nu => u\nhighlight => mark", ignoreEmptyParagraphs: false }]) {
      const [want, got] = [await attempt(() => mammoth.convertToHtml({ buffer }, options)), await attempt(() => ours.convertToHtml({ buffer }, options))];
      if (want === got) same++;
      else if (want.startsWith("FAILED") && got.startsWith("FAILED")) refused++;
      else console.log(`want ${JSON.stringify(want.slice(0, 300))}\ngot  ${JSON.stringify(got.slice(0, 300))}\n     ${body.slice(body.indexOf("<w:body>"), body.indexOf("<w:body>") + 300)}`);
    }
  }
  console.log(`BODIES ${same} same, ${refused} refused by both`);
})();
