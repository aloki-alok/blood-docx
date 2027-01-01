#!/usr/bin/env node
"use strict";
const fs = require("fs");
const { convertToMarkdown, convertToHtml, extractRawText } = require("./index.js");

const USAGE = `Usage: blood-docx [--markdown | --html | --text] [-o <output file>] <file.docx>

Writes Markdown unless you ask for HTML or plain text. Use - to read from standard input.`;
const WRITERS = { "--markdown": convertToMarkdown, "--html": convertToHtml, "--text": extractRawText };

async function main(args) {
  let convert = convertToMarkdown, input = null, output = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-h" || args[i] === "--help") return console.log(USAGE);
    if (WRITERS[args[i]]) convert = WRITERS[args[i]];
    else if (args[i] === "-o") output = args[++i];
    else if (input === null && (args[i] === "-" || !args[i].startsWith("-"))) input = args[i];
    else throw new Error(`Unknown option ${args[i]}\n\n${USAGE}`);
  }
  if (input === null) throw new Error(USAGE);
  const { value, messages } = await convert(input === "-" ? { buffer: fs.readFileSync(0) } : { path: input });
  for (const { type, message } of messages) console.error(`${type}: ${message}`);
  fs.writeFileSync(output ?? 1, value);
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
