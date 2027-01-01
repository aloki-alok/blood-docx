"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { docx } = require("./docx.js");
const { xlsx, row, inline } = require("./office.js");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "blood-docx-"));
test.after(() => fs.rmSync(folder, { recursive: true }));
const input = path.join(folder, "note.docx");
const file = docx('<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Hello</w:t></w:r></w:p>');
fs.writeFileSync(input, file);
const run = (args, stdin) => spawnSync(process.execPath, [path.join(__dirname, "../cli.js"), ...args], { input: stdin, encoding: "utf8" });

test("the command line writes Markdown by default", () => {
  const { status, stdout, stderr } = run([input]);
  assert.deepEqual({ status, text: stdout.trim(), stderr }, { status: 0, text: "**Hello**", stderr: "" });
});

test("the command line reads standard input and writes HTML or plain text", () => {
  assert.equal(run(["--html", "-"], file).stdout.trim(), "<p><strong>Hello</strong></p>");
  assert.equal(run(["--text", "-"], file).stdout.trim(), "Hello");
});

test("-o writes the file and prints nothing", () => {
  const output = path.join(folder, "note.md");
  assert.equal(run([input, "-o", output]).stdout, "");
  assert.equal(fs.readFileSync(output, "utf8").trim(), "**Hello**");
});

test("a missing or broken file is an error with no stack trace", () => {
  const broken = path.join(folder, "broken.docx");
  fs.writeFileSync(broken, "not a zip");
  for (const name of [path.join(folder, "absent.docx"), broken]) {
    const { status, stdout, stderr } = run([name]);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.doesNotMatch(stderr, /\n\s+at /);
    assert.notEqual(stderr.trim(), "");
  }
});

test("a missing output name or two formats are refused before anything is written", () => {
  for (const args of [[input, "-o"], ["--html", "--text", input]]) {
    const { status, stdout } = run(args);
    assert.deepEqual({ status, stdout }, { status: 1, stdout: "" });
  }
});

test("the command line takes a workbook with no new option", () => {
  const { status, stdout } = run(["-"], xlsx([{ name: "S", rows: row(inline("x")) }]));
  assert.deepEqual({ status, stdout }, { status: 0, stdout: "## S\n| x |\n| --- |" });
});
