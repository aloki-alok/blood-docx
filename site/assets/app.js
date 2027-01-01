"use strict";
const at = (id) => document.getElementById(id);
const results = { markdown: at("result").textContent, html: null };
let kind = "markdown", engine = null, latest = 0, busy = false;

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
  return loadScript("engine-index.js", { "./files-node.js": files, "./engine-node.js": loader });
}

function loadEngine() {
  engine ??= startEngine().catch((error) => { engine = null; throw error; });
  return engine;
}

function show() {
  at("result").firstElementChild.textContent = results[kind] ?? "";
  for (const button of document.querySelectorAll("[data-kind]")) button.setAttribute("aria-pressed", String(button.dataset.kind === kind));
}

async function convert(name, read) {
  const turn = ++latest;
  busy = true;
  at("status").textContent = `Converting ${name}`;
  try {
    const { convertToMarkdown, convertToHtml } = await loadEngine();
    const buffer = await read();
    if (turn !== latest) return;
    const started = performance.now();
    const markdown = (await convertToMarkdown({ arrayBuffer: buffer })).value;
    const took = performance.now() - started;
    const html = await convertToHtml({ arrayBuffer: buffer }, { includeEmbeddedStyleMap: false });
    if (turn !== latest) return;
    results.markdown = markdown || "This file has no text.";
    results.html = html.value;
    at("left").textContent = name;
    at("paper").srcdoc = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="paper.css"><body>${html.value}`;
    show();
    const equations = html.messages.some(({ message }) => message.includes("oMath")) ? " The equations are in the Markdown, not in the page view." : "";
    at("status").textContent = `Converted ${name} to Markdown in ${took < 1 ? "under 1" : took.toFixed(took < 10 ? 1 : 0)} ms on your computer.${equations}`;
  } catch (error) {
    if (turn === latest) at("status").textContent = `${name} could not be converted. ${error.message}`;
  } finally {
    if (turn === latest) busy = false;
  }
}

async function take(file) {
  if (!file) return;
  if (!/\.docx$/i.test(file.name)) {
    at("status").textContent = `${file.name} is not a .docx file. In Word, save it as a Word document (.docx) and try again.`;
    return;
  }
  await convert(file.name, () => file.arrayBuffer());
}

at("file").addEventListener("change", (event) => { take(event.target.files[0]); event.target.value = ""; });
for (const button of document.querySelectorAll("[data-kind]")) button.addEventListener("click", async () => {
  kind = button.dataset.kind;
  show();
  if (results.html === null && !busy) await convert("supply-agreement.docx", async () => (await fetch("supply-agreement.docx")).arrayBuffer());
});
let copied;
at("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(results[kind]);
  at("copy").classList.add("done");
  at("status").textContent = "Copied to the clipboard.";
  clearTimeout(copied);
  copied = setTimeout(() => at("copy").classList.remove("done"), 1600);
});
addEventListener("dragover", (event) => { event.preventDefault(); document.body.classList.add("over"); });
addEventListener("dragleave", (event) => { if (!event.relatedTarget) document.body.classList.remove("over"); });
addEventListener("drop", (event) => { event.preventDefault(); document.body.classList.remove("over"); take(event.dataTransfer.files[0]); });
