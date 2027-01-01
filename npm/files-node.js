"use strict";
const fs = require("fs");
const path = require("path");

function toPath(uri) {
  const file = /^file:\/\/(?:localhost)?(\/.*)$/i.exec(uri);
  if (!file && /^([a-z][a-z0-9+.-]+:|\/\/)/i.test(uri)) throw new Error(`Could not convert URI to path: ${uri}`);
  const name = decodeURIComponent((file ? file[1] : uri).split("#")[0]);
  return process.platform === "win32" && /^\/[a-z]:/i.test(name) ? name.slice(1) : name;
}

exports.readPath = (file) => fs.promises.readFile(file);
exports.readUri = async (uri, inputPath) => {
  const name = toPath(uri);
  const base = inputPath ? path.dirname(inputPath) : null;
  if (!path.isAbsolute(name) && base === null) throw new Error(`could not find external image '${uri}', path of input document is unknown`);
  try {
    return await fs.promises.readFile(path.isAbsolute(name) ? name : path.resolve(base, name));
  } catch (error) {
    throw new Error(`could not open external image: '${uri}' (document directory: '${base}')\n${error.message}`, { cause: error });
  }
};
