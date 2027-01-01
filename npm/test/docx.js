"use strict";
const zlib = require("node:zlib");

const NAMESPACES = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
  'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"',
].join(" ");

function header(signature, name, body, packed, offset) {
  const central = signature === 0x02014b50;
  const out = Buffer.alloc(central ? 46 : 30);
  const at = central ? 2 : 0;
  out.writeUInt32LE(signature, 0);
  if (central) out.writeUInt16LE(20, 4);
  out.writeUInt16LE(20, 4 + at);
  out.writeUInt16LE(8, 8 + at);
  out.writeUInt32LE(zlib.crc32(body), 14 + at);
  out.writeUInt32LE(packed.length, 18 + at);
  out.writeUInt32LE(body.length, 22 + at);
  out.writeUInt16LE(name.length, 26 + at);
  if (central) out.writeUInt32LE(offset, 42);
  return Buffer.concat([out, Buffer.from(name)]);
}

function zip(parts) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(parts)) {
    const body = Buffer.from(content);
    const packed = zlib.deflateRawSync(body);
    const local = Buffer.concat([header(0x04034b50, name, body, packed), packed]);
    central.push(header(0x02014b50, name, body, packed, offset));
    locals.push(local);
    offset += local.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

exports.docx = (body, parts = {}) => zip({
  "word/document.xml": `<w:document ${NAMESPACES}><w:body>${body}</w:body></w:document>`,
  ...parts,
});
exports.NAMESPACES = NAMESPACES;
exports.zip = zip;
