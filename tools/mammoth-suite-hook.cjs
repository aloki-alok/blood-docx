const Module = require("module"), fs = require("fs"), path = require("path");
const ours = require("../npm");
const load = Module._load;
const captured = [];
const NAMES = { "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships", "wp": "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing", "a": "http://schemas.openxmlformats.org/drawingml/2006/main", "pic": "http://schemas.openxmlformats.org/drawingml/2006/picture", "mc": "http://schemas.openxmlformats.org/markup-compatibility/2006", "v": "urn:schemas-microsoft-com:vml", "office-word": "urn:schemas-microsoft-com:office:word", "wordml": "http://schemas.microsoft.com/office/word/2010/wordml" };
const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const write = (node) => node.type === "text" ? escape(node.value) : `<${node.name}${Object.entries(node.attributes ?? {}).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${escape(v)}"`).join("")}>${(node.children ?? []).map(write).join("")}</${node.name}>`;
const documentOf = (nodes) => `<w:document ${Object.entries(NAMES).map(([p, u]) => `xmlns:${p}="${u}"`).join(" ")}><w:body>${nodes.map(write).join("")}</w:body></w:document>`;

async function withBuffer(input) {
  const JSZip = require(require.resolve("jszip", { paths: [process.cwd()] }));
  const zip = new JSZip();
  for (const [name, body] of Object.entries(input.file.files)) zip.file(name, await body);
  return { buffer: await zip.generateAsync({ type: "nodebuffer" }) };
}

const fromFile = (name) => (input, options) => input?.file ? withBuffer(input).then((real) => ours[name](real, options)) : ours[name](input, options);

const adapter = (mammoth) => ({
  ...ours,
  convertToHtml: fromFile("convertToHtml"),
  extractRawText: fromFile("extractRawText"),
  readEmbeddedStyleMap: fromFile("readEmbeddedStyleMap"),
  embedStyleMap: mammoth.embedStyleMap,
});

Module._load = function (request, parent, isMain) {
  const loaded = load.call(this, request, parent, isMain);
  const from = parent?.filename ?? "";
  if (request === "jszip") return loaded;
  if (from.endsWith("test/mammoth.tests.js") && request === "../") return adapter(loaded);
  if (loaded?.createFakeDocxFile && !loaded.recorded) {
    const create = loaded.createFakeDocxFile;
    loaded.createFakeDocxFile = (files) => ({ ...create(files), files });
    loaded.recorded = true;
  }
  if (from.endsWith("docx/testing.js") && loaded?.createBodyReader && !loaded.recorded) {
    const create = loaded.createBodyReader;
    loaded.createBodyReader = (options) => {
      const reader = create(options);
      return {
        readXmlElement: (element) => { captured.push(documentOf([element])); return reader.readXmlElement(element); },
        readXmlElements: (elements) => { captured.push(documentOf(elements)); return reader.readXmlElements(elements); },
      };
    };
    loaded.recorded = true;
  }
  return loaded;
};
process.on("exit", () => { if (process.env.CAPTURE) fs.writeFileSync(path.resolve(process.env.CAPTURE), JSON.stringify(captured)); });
