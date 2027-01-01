"use strict";
const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { deflateAsync } = require("@gfx/zopfli");

const ROOT = path.join(__dirname, "..");
const WASM_OPT = path.join(__dirname, "node_modules/binaryen/bin/wasm-opt");
const SHRINK = ["-Oz", "--converge", "--strip-debug", "--strip-producers", "--enable-bulk-memory", "--enable-sign-ext", "--enable-mutable-globals", "--enable-nontrapping-float-to-int", "--enable-simd"];
const ENGINES = { "out/blood-docx.wasm": "npm/wasm-inline.js", "out/blood-docx-browser.wasm": "npm/wasm-browser.js" };

function shrink(file) {
  const shrunk = `${file}.shrunk`;
  execFileSync(process.execPath, [WASM_OPT, ...SHRINK, file, "-o", shrunk]);
  const bytes = fs.readFileSync(shrunk);
  fs.rmSync(shrunk);
  return bytes;
}

async function main() {
  for (const [from, to] of Object.entries(ENGINES)) {
    const packed = Buffer.from(await deflateAsync(shrink(path.join(ROOT, from)), { numiterations: 15, blocksplittingmax: 0 }));
    fs.writeFileSync(path.join(ROOT, to), `module.exports=${JSON.stringify(packed.toString("base64"))};\n`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
