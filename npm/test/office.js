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

const P = `xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${OFFICE}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"`;

const paragraph = (value, props = "") => `<a:p>${props}<a:r><a:t>${text(value)}</a:t></a:r></a:p>`;
const body = (paragraphs) => `<p:txBody><a:bodyPr/>${paragraphs}</p:txBody>`;
const shape = (paragraphs, ph, name = "Shape") =>
  `<p:sp><p:nvSpPr><p:cNvPr id="1" name="${name}"/><p:cNvSpPr/><p:nvPr>${ph === undefined ? "" : `<p:ph${ph ? ` type="${ph}"` : ' idx="1"'}/>`}</p:nvPr></p:nvSpPr><p:spPr/>${body(paragraphs)}</p:sp>`;
const frame = (inside, name = "Frame") =>
  `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="${name}"/></p:nvGraphicFramePr><a:graphic><a:graphicData>${inside}</a:graphicData></a:graphic></p:graphicFrame>`;
const table = (rows) =>
  frame(`<a:tbl><a:tblGrid/>${rows.map((cells) => `<a:tr>${cells.map((c) => `<a:tc>${body(paragraph(c)).replace(/p:txBody/g, "a:txBody")}</a:tc>`).join("")}</a:tr>`).join("")}</a:tbl>`);

function pptx(slides, { parts = {} } = {}) {
  const pages = slides.map((s, i) => ({ id: `rId${i + 1}`, file: `slide${i + 1}.xml`, ...(typeof s === "string" ? { shapes: s } : s) }));
  const order = pages.map((_, i) => pages[i]).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  return zip({
    "_rels/.rels": relations([["a", "officeDocument", "ppt/presentation.xml"]]),
    "ppt/presentation.xml": `<p:presentation ${P}><p:sldMasterIdLst><p:sldMasterId id="1" r:id="m"/></p:sldMasterIdLst><p:sldIdLst>${order.map((s, i) => `<p:sldId id="${256 + i}" r:id="${s.id}"/>`).join("")}</p:sldIdLst></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": relations(pages.map((s) => [s.id, "slide", `slides/${s.file}`])),
    ...Object.fromEntries(pages.flatMap((s) => [
      [`ppt/slides/${s.file}`, `<p:sld ${P}${s.hidden ? ' show="0"' : ""}><p:cSld><p:spTree><p:nvGrpSpPr/><p:grpSpPr/>${s.shapes}</p:spTree></p:cSld></p:sld>`],
      [`ppt/slides/_rels/${s.file}.rels`, relations([...(s.links ?? []), ...(s.notes ? [["n", "notesSlide", `../notesSlides/${s.file}`]] : [])])],
      ...(s.notes ? [[`ppt/notesSlides/${s.file}`, `<p:notes ${P}><p:cSld><p:spTree>${shape(paragraph("3"), "sldNum")}${shape(s.notes, "body")}</p:spTree></p:cSld></p:notes>`]] : []),
    ])),
    ...parts,
  });
}

module.exports = { pptx, paragraph, shape, frame, table, P, xlsx, row, inline, number, relations, text, OFFICE };
