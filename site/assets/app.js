"use strict";
const at = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const results = { markdown: at("result").textContent, html: null };
const doneTimers = new WeakMap();
const FILE_TYPES = {
  docx: "Word", docm: "Word", dotx: "Word", dotm: "Word",
  xlsx: "Excel", xlsm: "Excel", xltx: "Excel", xltm: "Excel",
  pptx: "PowerPoint", pptm: "PowerPoint", potx: "PowerPoint", ppsx: "PowerPoint", ppsm: "PowerPoint",
};
const SAVE_AS = { doc: ".docx", xls: ".xlsx", xlsb: ".xlsx", ppt: ".pptx" };
const LOCKED_OR_OLD = [0xd0, 0xcf, 0x11, 0xe0];
const extensionOf = (name) => /\.([^.]*)$/.exec(name)?.[1].toLowerCase() ?? "";
let kind = "markdown", engine = null, latest = 0, busy = false, note = "", depth = 0;

function loadScript(src, modules) {
  return new Promise((resolve, reject) => {
    window.module = { exports: {} };
    window.exports = window.module.exports;
    window.require = (name) => modules[name];
    const tag = document.createElement("script");
    tag.src = src;
    tag.onload = () => resolve(window.module.exports);
    tag.onerror = () => reject(new Error("The converter could not be loaded. Check your connection and try again."));
    document.head.append(tag);
  });
}

async function startEngine() {
  const files = await loadScript("engine-files-browser.js", {});
  const wasm = await loadScript("engine-wasm.js", {});
  const loader = await loadScript("engine-loader.js", { "./wasm-browser.js": wasm });
  const converter = await loadScript("engine-index.js", { "./files-node.js": files, "./engine-node.js": loader });
  const sample = await (await fetch("supply-agreement.docx")).arrayBuffer();
  await converter.extractRawText({ arrayBuffer: sample });
  return converter;
}

function loadEngine() {
  engine ??= startEngine().catch((error) => { engine = null; throw error; });
  return engine;
}

function show() {
  const box = at("result");
  const code = box.firstElementChild;
  const next = results[kind] ?? "";
  if (code.textContent !== next && !still.matches) {
    box.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: 180, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }
  code.textContent = next;
  for (const button of document.querySelectorAll("[data-kind]")) button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
}

function paperDoc(html) {
  return `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light"><link rel="stylesheet" href="paper.css"><body>${html}`;
}

async function convert(name, read) {
  const type = FILE_TYPES[extensionOf(name)];
  let buffer = null;
  const turn = ++latest;
  busy = true;
  at("sheet").setAttribute("aria-busy", "true");
  at("time").textContent = "";
  at("status").textContent = `Converting ${name}`;
  try {
    const { convertToMarkdown, convertToHtml } = await loadEngine();
    buffer = await read();
    if (turn !== latest) return;
    const started = performance.now();
    const markdown = (await convertToMarkdown({ arrayBuffer: buffer })).value;
    const took = performance.now() - started;
    const html = await convertToHtml({ arrayBuffer: buffer }, { includeEmbeddedStyleMap: false });
    if (turn !== latest) return;
    results.markdown = markdown || "This file has no text.";
    results.html = html.value;
    const left = at("left");
    left.textContent = name;
    left.title = name;
    at("paper").title = `The ${type} file as a page`;
    at("paper").srcdoc = paperDoc(html.value);
    show();
    const equations = html.messages.some(({ message }) => message.includes("oMath")) ? " The page view leaves equations out." : "";
    at("time").textContent = `${took.toFixed(took < 10 ? 1 : 0)} ms`;
    at("status").textContent = `to convert ${name}, ${type === "Excel" ? "an" : "a"} ${type} file, to Markdown on your computer.${equations}`;
  } catch (error) {
    const start = new Uint8Array(buffer ?? 0).subarray(0, 4);
    const reason = LOCKED_OR_OLD.every((byte, i) => start[i] === byte) ? "It has a password or is in an old Office format. Save it without a password, in the current format, and try again." : error.message;
    if (turn === latest) at("status").textContent = `${name} could not be converted. ${reason}`;
  } finally {
    if (turn === latest) {
      busy = false;
      at("sheet").setAttribute("aria-busy", "false");
    }
  }
}

const convertSample = () => convert("supply-agreement.docx", async () => (await fetch("supply-agreement.docx")).arrayBuffer());

async function take(file) {
  if (!file) return;
  const extension = extensionOf(file.name);
  if (!FILE_TYPES[extension]) {
    const advice = SAVE_AS[extension] ? `Save it as ${SAVE_AS[extension]} and try again.` : "Choose a Word, Excel or PowerPoint file.";
    at("time").textContent = "";
    at("status").textContent = `${file.name} is not a file this page reads. ${advice}`;
    return;
  }
  stream.guest();
  await convert(file.name, () => file.arrayBuffer());
  setTimeout(() => at("try").scrollIntoView(), still.matches || scrollY > innerHeight / 2 ? 0 : 1000);
}

function flash(button) {
  button.classList.add("done");
  clearTimeout(doneTimers.get(button));
  doneTimers.set(button, setTimeout(() => button.classList.remove("done"), 1600));
}

async function copyText(button, text, said) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    at("status").textContent = "The copy failed. Select the text and copy it yourself.";
    return;
  }
  flash(button);
  at("status").textContent = said;
}

at("file").addEventListener("change", (event) => { take(event.target.files[0]); event.target.value = ""; });
for (const button of document.querySelectorAll("[data-kind]")) button.addEventListener("click", async () => {
  kind = button.dataset.kind;
  if (results[kind] == null) {
    if (!busy) await convertSample();
    return;
  }
  show();
});
at("copy").addEventListener("click", () => copyText(at("copy"), results[kind] ?? "", "Copied to the clipboard."));
for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", () => copyText(button, button.dataset.copy, "Copied the command."));
}

addEventListener("dragenter", (event) => {
  event.preventDefault();
  if (depth === 0) {
    note = at("status").textContent;
    at("status").textContent = "Drop the file to convert it.";
    document.body.classList.add("over");
  }
  depth += 1;
});
addEventListener("dragover", (event) => { event.preventDefault(); });
addEventListener("dragleave", () => {
  depth -= 1;
  if (depth > 0) return;
  depth = 0;
  document.body.classList.remove("over");
  if (note) at("status").textContent = note;
});
addEventListener("drop", (event) => {
  event.preventDefault();
  depth = 0;
  document.body.classList.remove("over");
  const file = event.dataTransfer.files[0];
  if (!file && note) at("status").textContent = note;
  note = "";
  take(file);
});

const tools = [...document.querySelectorAll("[data-rate]")];
const pick = (chosen) => {
  for (const tool of tools) tool.setAttribute("aria-pressed", String(tool === chosen));
  stream.flow(Number(chosen.dataset.rate));
};
for (const tool of tools) tool.addEventListener("click", () => { touched = true; pick(tool); });
at("pause").addEventListener("click", ({ currentTarget }) => {
  const stop = currentTarget.getAttribute("aria-pressed") !== "true";
  currentTarget.setAttribute("aria-pressed", String(stop));
  currentTarget.textContent = stop ? "Play the stream" : "Pause the stream";
  stream.pause(stop);
});
let touched = false;
if (still.matches) pick(tools[0]);
else {
  stream.flow(Number(tools[2].dataset.rate), true);
  for (const tool of tools) tool.setAttribute("aria-pressed", String(tool === tools[2]));
  setTimeout(() => { if (!touched) pick(tools[0]); }, 1800);
}
convertSample();
