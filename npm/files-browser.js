"use strict";
exports.readPath = () => Promise.reject(new Error("Reading a file by path needs Node.js. Pass { arrayBuffer } in the browser."));
exports.readUri = (uri) => Promise.reject(new Error(`could not read external image '${uri}' in the browser`));
