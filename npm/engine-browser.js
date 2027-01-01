"use strict";
const packedEngine = require("./wasm-browser.js");

function inflater() {
  try {
    return new DecompressionStream("deflate-raw");
  } catch (error) {
    throw new Error("This browser is too old to run blood-docx. Use Chrome 103, Firefox 113 or Safari 16.4, or newer.", { cause: error });
  }
}

module.exports = async () => {
  const inflate = inflater();
  const packed = Uint8Array.from(atob(packedEngine.code), (c) => c.charCodeAt(0));
  const bytes = await new Response(new Blob([packed]).stream().pipeThrough(inflate)).arrayBuffer();
  return { bytes, crcTablesAt: packedEngine.crcTablesAt };
};
