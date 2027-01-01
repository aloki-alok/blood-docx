"use strict";
const { inflateRawSync } = require("zlib");

module.exports = () => {
  const { code, crcTablesAt } = require("./wasm-inline.js");
  return { bytes: inflateRawSync(Buffer.from(code, "base64")), crcTablesAt };
};
