"use strict";
const unpackEngine = require("./engine-node.js");
const { readPath, readUri } = require("./files-node.js");

const MEMORY_TO_DROP = 256 * 1024 * 1024;
const UNSUPPORTED = ["transformDocument", "prettyPrint"];
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { ignoreBOM: true });

let compiled;
let starting;

async function compileEngine() {
  const { bytes, crcTablesAt } = await unpackEngine();
  return { module: await WebAssembly.compile(bytes), crcTablesAt };
}

function writeCrcTables(memory, addresses) {
  const first = Uint32Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    return value;
  });
  let table = first;
  for (const address of addresses) {
    new Uint32Array(memory.buffer, address, 256).set(table);
    table = table.map((value) => (value >>> 8) ^ first[value & 255]);
  }
}

async function start() {
  compiled ??= compileEngine();
  const { module, crcTablesAt } = await compiled;
  const instance = await WebAssembly.instantiate(module, {});
  writeCrcTables(instance.exports.memory, crcTablesAt);
  instance.exports.__wasm_call_ctors?.();
  return { ...instance.exports, retired: false };
}

async function withEngine(work) {
  for (;;) {
    starting ??= start().catch((error) => { starting = undefined; throw error; });
    const engine = await starting;
    if (!engine.retired) return guarded(engine, () => work(engine));
  }
}

function retire(engine) {
  if (!engine.retired) starting = undefined;
  engine.retired = true;
}

function lend(e, bytes) {
  if (bytes.length === 0) return 0;
  const at = e.blood_alloc(bytes.length, 16) >>> 0;
  if (at === 0) throw new Error("Out of memory while converting this document");
  new Uint8Array(e.memory.buffer).set(bytes, at);
  return at;
}

function guarded(e, work) {
  try {
    return work();
  } catch (error) {
    retire(e);
    if (error instanceof RangeError) throw new Error("This file is nested too deeply", { cause: error });
    throw error instanceof WebAssembly.RuntimeError ? new Error("This document could not be converted", { cause: error }) : error;
  }
}

function takeResult(e, handle) {
  const size = Number(e.docx_size(handle));
  const at = e.blood_alloc(Math.max(size, 1), 16) >>> 0;
  if (at === 0) throw new Error("Out of memory while converting this document");
  e.docx_read(handle, at, size);
  const packed = new Uint8Array(e.memory.buffer).slice(at, at + size);
  e.blood_free(at, Math.max(size, 1));
  e.docx_free(handle);
  return packed;
}

function withBytes(e, bytes, work) {
  const at = lend(e, bytes);
  const result = work(at, bytes.length);
  if (at) e.blood_free(at, bytes.length);
  return result;
}

function dropIfLarge(e) {
  if (e.memory.buffer.byteLength > MEMORY_TO_DROP) retire(e);
}

function runConvert(docx, options) {
  return withEngine((e) => {
    const handle = withBytes(e, docx, (at, size) => withBytes(e, options, (to, length) => e.docx_convert(at, size, to, length)));
    const packed = takeResult(e, handle);
    dropIfLarge(e);
    return packed;
  });
}

function openParts(docx) {
  let owner;
  let opened;
  return {
    read: (name) => withEngine((e) => {
      if (owner !== e) {
        opened = withBytes(e, docx, (at, size) => e.docx_open(at, size));
        owner = e;
        if (!opened) throw new Error("This file is not a readable zip archive");
      }
      const packed = takeResult(e, withBytes(e, encoder.encode(name), (at, size) => e.docx_part(opened, at, size)));
      return packed[0] === 1 ? packed.subarray(1) : undefined;
    }),
    close() {
      if (!owner || owner.retired) return;
      guarded(owner, () => owner.docx_close(opened));
      dropIfLarge(owner);
    },
  };
}

function reader(packed) {
  const view = new DataView(packed.buffer, packed.byteOffset, packed.byteLength);
  let at = 0;
  return {
    byte: () => packed[at++],
    count: () => { at += 4; return view.getUint32(at - 4, true); },
    text() {
      const size = view.getUint32(at, true);
      at += 4 + size;
      return decoder.decode(packed.subarray(at - size, at));
    },
  };
}

function unpack(packed) {
  const r = reader(packed);
  const failed = r.byte() === 1;
  const value = r.text();
  const messages = Array.from({ length: r.count() }, () => ({ type: r.byte() === 1 ? "error" : "warning", message: r.text() }));
  const pictures = Array.from({ length: r.count() }, () => ({ linked: r.byte() === 1, path: r.text(), contentType: r.text(), altText: r.text() }));
  if (failed) throw new Error(messages[0].message);
  return { value, messages, pictures };
}

function packOptions(flags, idPrefix, styleMap, failed = []) {
  const prefix = encoder.encode(idPrefix);
  const map = encoder.encode(styleMap);
  const mapAt = 9 + prefix.length;
  const out = new Uint8Array(mapAt + map.length + failed.length * 4);
  const view = new DataView(out.buffer);
  out[0] = flags;
  view.setUint32(1, prefix.length, true);
  out.set(prefix, 5);
  view.setUint32(mapAt - 4, map.length, true);
  out.set(map, mapAt);
  failed.forEach((picture, i) => view.setUint32(mapAt + map.length + i * 4, picture, true));
  return out;
}

async function readInput(input) {
  if (input?.path) return readPath(input.path);
  if (input?.buffer) return new Uint8Array(input.buffer);
  if (input?.arrayBuffer) return new Uint8Array(input.arrayBuffer);
  throw new Error("Could not find file in options");
}

function toBase64(bytes) {
  if (typeof Buffer !== "undefined") return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
  return btoa(text);
}

async function pictureBytes(picture, parts, input, options) {
  if (picture.linked) {
    if (!options.externalFileAccess) throw new Error(`could not read external image '${picture.path}', external file access is disabled`);
    return new Uint8Array(await readUri(picture.path, input.path));
  }
  const bytes = await parts.read(picture.path);
  if (!bytes) throw new Error(`could not find image '${picture.path}' in this document`);
  return bytes;
}

function pictureHandle(picture, load) {
  const read = async (encoding) => {
    const bytes = await load();
    if (encoding === "base64") return toBase64(bytes);
    if (encoding) return new TextDecoder(encoding).decode(bytes);
    return typeof Buffer === "undefined" ? bytes : Buffer.from(bytes);
  };
  return {
    contentType: picture.contentType,
    altText: picture.altText || undefined,
    read,
    readAsBase64String: () => read("base64"),
    readAsArrayBuffer: async () => { const bytes = await load(); return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
    readAsBuffer: async () => Buffer.from(await load()),
  };
}

const escapeAttribute = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function imgElement(convert) {
  return async (image) => {
    const attributes = { ...(image.altText ? { alt: image.altText } : {}), ...(await convert(image)) };
    return `<img${Object.entries(attributes).map(([name, value]) => ` ${name}="${escapeAttribute(value)}"`).join("")} />`;
  };
}

const images = {
  imgElement,
  inline: imgElement,
  dataUri: imgElement(async (image) => ({ src: `data:${image.contentType};base64,${await image.read("base64")}` })),
};

function checkHtml(html) {
  const text = html ?? "";
  if (typeof text === "string" || (Array.isArray(text) && text.length === 0)) return String(text);
  throw new Error("convertImage must return a string of HTML. Wrap it in images.imgElement to return attributes");
}

async function drawPictures(pictures, docx, input, options, messages) {
  const convertImage = options.convertImage ?? images.dataUri;
  const parts = openParts(docx);
  const drawn = [];
  for (const picture of pictures) {
    try {
      drawn.push(checkHtml(await convertImage(pictureHandle(picture, () => pictureBytes(picture, parts, input, options)))));
    } catch (error) {
      drawn.push("");
      const message = error?.message ?? String(error);
      if (!messages.some((m) => m.type === "error" && m.message === message)) messages.push({ type: "error", message, error });
    }
  }
  parts.close();
  return drawn;
}

async function placePictures(convert, docx, input, options) {
  const result = await convert([]);
  const drawn = await drawPictures(result.pictures, docx, input, options, result.messages);
  const dropped = [...drawn.keys()].filter((index) => drawn[index] === "");
  const { value } = dropped.length ? await convert(dropped) : result;
  return { value: value.replace(/\0(\d+)\0/g, (_, index) => drawn[index]), messages: result.messages };
}

const joinStyleMap = (styleMap) => (Array.isArray(styleMap) ? styleMap.join("\n") : styleMap ?? "");

async function convertToHtml(input, given) {
  const options = given ?? {};
  const refused = UNSUPPORTED.find((name) => options[name]);
  if (refused) throw new Error(`The ${refused} option is not supported`);
  const docx = await readInput(input);
  const handOver = Boolean(options.convertImage || options.externalFileAccess);
  const flags = (options.includeDefaultStyleMap === false ? 0 : 1)
    | (options.includeEmbeddedStyleMap === false ? 0 : 2)
    | (options.ignoreEmptyParagraphs === false ? 4 : 0)
    | (handOver ? 16 : 0);
  const styleMap = joinStyleMap(options.styleMap);
  const convert = async (failed) => unpack(await runConvert(docx, packOptions(flags, options.idPrefix ?? "", styleMap, failed)));
  if (handOver) return placePictures(convert, docx, input, options);
  const { value, messages } = await convert([]);
  return { value, messages };
}

async function convertToMarkdown(input, given) {
  const options = given ?? {};
  const flags = (options.includeDefaultStyleMap === false ? 0 : 1) | (options.includeEmbeddedStyleMap === false ? 0 : 2) | 64;
  const { value, messages } = unpack(await runConvert(await readInput(input), packOptions(flags, "", joinStyleMap(options.styleMap))));
  return { value, messages };
}

async function extractRawText(input) {
  const docx = await readInput(input);
  const { value, messages } = unpack(await runConvert(docx, packOptions(8, "", "")));
  return { value, messages };
}

async function readEmbeddedStyleMap(input) {
  const parts = openParts(await readInput(input));
  const bytes = await parts.read("mammoth/style-map");
  parts.close();
  return bytes ? decoder.decode(bytes) : null;
}

class Conversion extends Promise {
  done(onValue, onError) {
    this.then(onValue, onError).catch((error) => setTimeout(() => { throw error; }, 0));
  }
}

const withDone = (work) => (...args) => Conversion.resolve(work(...args));

exports.convertToHtml = withDone(convertToHtml);
exports.convertToMarkdown = withDone(convertToMarkdown);
exports.extractRawText = withDone(extractRawText);
exports.readEmbeddedStyleMap = withDone(readEmbeddedStyleMap);
exports.images = images;
