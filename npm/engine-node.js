"use strict";
const { inflateRawSync } = require("zlib");

module.exports = () => inflateRawSync(Buffer.from(require("./wasm-inline.js"), "base64"));
