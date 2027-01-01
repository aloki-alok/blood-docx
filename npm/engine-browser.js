"use strict";
const packedEngine = require("./wasm-browser.js");

function inflater() {
  try {
    return new DecompressionStream("deflate-raw");
  } catch (error) {
    throw new Error("This browser is too old to run blood-docx. Use Chrome 103, Firefox 113 or Safari 16.4, or newer.", { cause: error });
  }
}

module.exports = () => {
  const inflate = inflater();
  const bytes = Uint8Array.from(atob(packedEngine), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(inflate)).arrayBuffer();
};
