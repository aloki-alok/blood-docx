"use strict";
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { deflateAsync } = require("@gfx/zopfli");

const ROOT = path.join(__dirname, "..");
const WASM_OPT = path.join(__dirname, "node_modules/binaryen/bin/wasm-opt");
const SHRINK = ["-Oz", "--converge", "--strip-debug", "--strip-producers", "--enable-bulk-memory", "--enable-sign-ext", "--enable-mutable-globals", "--enable-nontrapping-float-to-int", "--enable-simd"];
const DATA_SECTION = 11;
const ENGINES = { "out/blood-docx.wasm": "npm/wasm-inline.js", "out/blood-docx-browser.wasm": "npm/wasm-browser.js" };

function shrink(file) {
  const shrunk = `${file}.shrunk`;
  execFileSync(process.execPath, [WASM_OPT, ...SHRINK, file, "-o", shrunk]);
  const bytes = fs.readFileSync(shrunk);
  fs.rmSync(shrunk);
  return bytes;
}

function readNumber(bytes, cursor) {
  let value = 0, shift = 0, byte;
  do {
    byte = bytes[cursor.at++];
    value += (byte & 127) * 2 ** shift;
    shift += 7;
  } while (byte & 128);
  return value;
}

function dataSegments(wasm) {
  const cursor = { at: 8 };
  while (wasm[cursor.at] !== DATA_SECTION) {
    cursor.at++;
    const size = readNumber(wasm, cursor);
    cursor.at += size;
  }
  cursor.at++;
  readNumber(wasm, cursor);
  return Array.from({ length: readNumber(wasm, cursor) }, () => {
    cursor.at += 2;
    const address = readNumber(wasm, cursor);
    cursor.at += 1;
    const size = readNumber(wasm, cursor);
    cursor.at += size;
    return { address, start: cursor.at - size, end: cursor.at };
  });
}

function crcTables() {
  const first = Uint32Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    return value;
  });
  const tables = [first];
  while (tables.length < 16) tables.push(tables.at(-1).map((value) => (value >>> 8) ^ first[value & 255]));
  return tables.map((table) => Buffer.from(new Uint8Array(table.buffer)));
}

function blankCrcTables(wasm) {
  const segments = dataSegments(wasm);
  return crcTables().map((table) => {
    const found = wasm.indexOf(table);
    const segment = segments.find(({ start, end }) => found >= start && found + table.length <= end);
    if (!segment) throw new Error("A CRC table is not in the engine's data, so the packed engine would not be what index.js expects");
    wasm.fill(0, found, found + table.length);
    return segment.address + found - segment.start;
  });
}

async function main() {
  for (const [from, to] of Object.entries(ENGINES)) {
    const wasm = shrink(path.join(ROOT, from));
    const crcTablesAt = blankCrcTables(wasm);
    const code = Buffer.from(await deflateAsync(wasm, { numiterations: 15, blocksplittingmax: 0 })).toString("base64");
    fs.writeFileSync(path.join(ROOT, to), `module.exports=${JSON.stringify({ crcTablesAt, code })};\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
