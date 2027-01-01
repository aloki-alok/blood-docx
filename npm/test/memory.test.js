"use strict";
const assert = require("node:assert/strict");
const { test } = require("node:test");

const memories = [];
const instantiate = WebAssembly.instantiate;
WebAssembly.instantiate = async (...args) => {
  const instance = await instantiate(...args);
  memories.push(instance.exports.memory);
  return instance;
};

const { convertToHtml } = require("..");
const { docx } = require("./docx.js");

const MB = 1024 * 1024;

test("engine memory stays far below the size of the XML it reads", async () => {
  const properties = '<w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:color w:val="1F3864"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="en-US"/></w:rPr>';
  const paragraph = `<w:p><w:r>${properties}<w:t>line</w:t></w:r></w:p>`;
  const count = Math.ceil((32 * MB) / paragraph.length);

  const { value } = await convertToHtml({ buffer: docx(paragraph.repeat(count)) });

  assert.equal(value, "<p>line</p>".repeat(count));
  const peak = Math.max(...memories.map((memory) => memory.buffer.byteLength));
  assert.ok(peak < 16 * MB, `the engine used ${(peak / MB).toFixed(1)} MB for a 32 MB part`);
});
