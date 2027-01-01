"use strict";
const { zip } = require("./docx.js");

const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const S = `xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${OFFICE}"`;

const relations = (entries) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries
  .map(([id, kind, target, mode]) => `<Relationship Id="${id}" Type="${OFFICE}/${kind}" Target="${target}"${mode ? ` TargetMode="${mode}"` : ""}/>`)
  .join("")}</Relationships>`;

const text = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function xlsx(sheets, { shared = [], formats = [], styles = [0], from1904 = false, parts = {} } = {}) {
  const tabs = sheets.map((s, i) => ({ id: `rId${i + 1}`, path: `worksheets/sheet${i + 1}.xml`, ...s }));
  return zip({
    "_rels/.rels": relations([["a", "officeDocument", "xl/workbook.xml"]]),
    "xl/workbook.xml": `<workbook ${S}><workbookPr${from1904 ? ' date1904="1"' : ""}/><sheets>${tabs
      .map((t, i) => `<sheet name="${text(t.name)}" sheetId="${i + 1}" r:id="${t.id}"${t.state ? ` state="${t.state}"` : ""}/>`)
      .join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": relations([
      ...tabs.map((t) => [t.id, "worksheet", t.path]),
      ["s", "sharedStrings", "sharedStrings.xml"],
      ["y", "styles", "styles.xml"],
    ]),
    "xl/sharedStrings.xml": `<sst ${S}>${shared.map((s) => (s.startsWith("<") ? `<si>${s}</si>` : `<si><t xml:space="preserve">${text(s)}</t></si>`)).join("")}</sst>`,
    "xl/styles.xml": `<styleSheet ${S}><numFmts>${formats
      .map(([id, code]) => `<numFmt numFmtId="${id}" formatCode="${text(code)}"/>`)
      .join("")}</numFmts><cellXfs>${styles.map((id) => `<xf numFmtId="${id}"/>`).join("")}</cellXfs></styleSheet>`,
    ...Object.fromEntries(tabs.map((t) => [`xl/${t.path}`, `<worksheet ${S}><sheetData>${t.rows ?? ""}</sheetData>${t.after ?? ""}</worksheet>`])),
    ...parts,
  });
}

const row = (...cells) => `<row>${cells.join("")}</row>`;
const inline = (value, at) => `<c${at ? ` r="${at}"` : ""} t="inlineStr"><is><t>${text(value)}</t></is></c>`;
const number = (value, style = 0, at) => `<c${at ? ` r="${at}"` : ""} s="${style}"><v>${value}</v></c>`;

module.exports = { xlsx, row, inline, number, relations, text, OFFICE };
