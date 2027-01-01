"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const zlib = require("node:zlib");
const { test } = require("node:test");
const { docx } = require("./docx.js");

const ROOT = path.join(__dirname, "..");
const LARGEST_BROWSER_ENGINE = 212 * 1024;
const FUNCTIONS = ["convertToHtml", "convertToMarkdown", "extractRawText"];

const forget = () => Object.keys(require.cache).filter((file) => path.dirname(file) === ROOT).forEach((file) => delete require.cache[file]);

async function asBundled(work) {
  const swapped = require("../package.json").browser;
  const resolve = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    return resolve.call(this, swapped[request] ?? request, ...rest);
  };
  forget();
  try {
    return await work(require(ROOT));
  } finally {
    Module._resolveFilename = resolve;
    forget();
  }
}

const file = () => docx('<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Title</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>bold</w:t></w:r></w:p>');
const convertAll = (engine) => Promise.all(FUNCTIONS.map(async (name) => (await engine[name]({ buffer: file() })).value));

test("the browser build converts like the Node build, without Node's engine", async () => {
  const expected = await convertAll(require(ROOT));
  await asBundled(async (engine) => {
    assert.deepEqual(await convertAll(engine), expected);
    assert.equal(require.cache[path.join(ROOT, "wasm-inline.js")], undefined);
    assert.notEqual(require.cache[path.join(ROOT, "wasm-browser.js")], undefined);
  });
});

test("a browser without DecompressionStream is told which versions work", async () => {
  const real = globalThis.DecompressionStream;
  delete globalThis.DecompressionStream;
  try {
    await asBundled(async (engine) => {
      await assert.rejects(Promise.resolve(engine.convertToMarkdown({ buffer: file() })), /Chrome 103, Firefox 113 or Safari 16\.4/);
    });
  } finally {
    globalThis.DecompressionStream = real;
  }
});

const FIRST_CRC_ENTRIES = Buffer.from("00000000963007772c610eeeba51099919c46d07", "hex");

test("neither engine ships the CRC tables, which barely compress and are quick to rebuild", () => {
  for (const name of ["wasm-inline.js", "wasm-browser.js"]) {
    const engine = zlib.inflateRawSync(Buffer.from(require(`../${name}`).code, "base64"));
    assert.equal(engine.indexOf(FIRST_CRC_ENTRIES), -1, name);
  }
});

test("the browser engine stays small to download", () => {
  const downloaded = zlib.gzipSync(fs.readFileSync(path.join(ROOT, "wasm-browser.js")), { level: 9 }).length;
  assert.ok(downloaded <= LARGEST_BROWSER_ENGINE, `wasm-browser.js is ${downloaded} bytes gzipped, over the limit of ${LARGEST_BROWSER_ENGINE}`);
});
