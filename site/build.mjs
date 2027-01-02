import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { marked } from "marked";
import { sampleFile } from "./sample.mjs";
import { sheetFile, sheetAsSeen } from "./sheet-sample.mjs";

const require = createRequire(import.meta.url);
const { convertToHtml, convertToMarkdown } = require("../npm/index.js");
const { version } = require("../npm/package.json");
const here = import.meta.dirname, out = path.join(here, "dist");
const SITE = "https://aloki-alok.github.io/blood-docx/", REPO = "https://github.com/aloki-alok/blood-docx";
const LINKS = [["docs/", "Docs"], ["benchmarks/", "Benchmarks"]];
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const write = (name, content) => {
  fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
  fs.writeFileSync(path.join(out, name), content);
};

function readPage(file) {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(fill(fs.readFileSync(path.join(here, "pages", file), "utf8")));
  const facts = Object.fromEntries(head.split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
  return { ...facts, body, slug: `${path.basename(file, ".md")}/` };
}

function layout({ slug, title, description, content, script = "", up, missing = false }) {
  const url = SITE + slug;
  const facts = {
    "@context": "https://schema.org", "@type": missing ? "WebPage" : slug ? "TechArticle" : "SoftwareApplication", url, description,
    ...(slug && !missing ? { headline: title, author: { "@type": "Person", name: "Alok Ranjan" }, datePublished: "2027-01-01" } : missing ? { name: title } : { name: "blood-docx", applicationCategory: "DeveloperApplication", operatingSystem: "macOS, Linux, Windows, web", softwareVersion: version, license: "https://opensource.org/license/mit", codeRepository: REPO, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, author: { "@type": "Person", name: "Alok Ranjan" } }),
  };
  const nav = LINKS.map(([to, name]) => `<a href="${up}${to}"${to === slug ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f4f5f7">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
${slug && !missing ? `<link rel="alternate" type="text/markdown" href="${SITE}${slug.slice(0, -1)}.md">\n` : ""}<meta property="og:type" content="website">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}share.png">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
<link rel="stylesheet" href="${up}site.css">
<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, "\\u003c")}</script>
</head>
<body${slug ? "" : ' class="home"'}>
<a class="skip" href="#main">Skip to content</a>
<header><a class="name" href="${up || "./"}"><img src="${up}mark.svg" alt="" width="30" height="30">blood-docx</a><nav aria-label="Main">${nav}<a href="${REPO}">GitHub</a></nav></header>
<main id="main">
${content}
</main>
<footer><p>© 2027 <a href="https://github.com/aloki-alok">Alok Ranjan</a></p><nav aria-label="Project links"><a href="https://github.com/aloki-alok/blood-docx">GitHub</a><a href="https://www.npmjs.com/package/blood-docx">npm</a><a href="https://pypi.org/project/blood-docx/">PyPI</a><a href="https://blood-lang.org">Written in Blood</a></nav></footer>
${script}</body>
</html>
`;
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(here, "assets"), out, { recursive: true });
for (const name of ["speed.svg", "markdown-speed.svg"]) fs.copyFileSync(path.join(here, "../docs", name), path.join(out, name));
const ENGINE_FILES = { "index.js": "engine-index.js", "files-browser.js": "engine-files-browser.js", "engine-browser.js": "engine-loader.js", "wasm-browser.js": "engine-wasm.js" };
for (const [from, to] of Object.entries(ENGINE_FILES)) fs.copyFileSync(path.join(here, "../npm", from), path.join(out, to));

const file = sampleFile();
write("supply-agreement.docx", file);
write("march-order.xlsx", sheetFile());
const markdown = (await convertToMarkdown({ buffer: file })).value;
const page = (await convertToHtml({ buffer: file })).value;
const paper = `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light"><link rel="stylesheet" href="paper.css"><body>${page}`;
const race = JSON.parse(fs.readFileSync(path.join(here, "race.json"), "utf8"));
const count = Number(race.files.replace(",", ""));
const sheet = sheetFile();
const facts = { ...race, "sheet-seen": sheetAsSeen, "sheet-markdown": (await convertToMarkdown({ buffer: sheet })).value.trim(), "xberg-times": (race.xberg / race.ours).toFixed(1), "markitdown-times": Math.round(race.markitdown / race.ours) };
const fill = (text) => text.replace(/{{([a-z-]+)}}/g, (whole, name) => facts[name] ?? whole);
for (const tool of ["ours", "xberg", "markitdown"]) {
  const rate = count / Number(race[tool]), step = rate >= 100 ? 10 : 1;
  facts[`${tool}-exact`] = rate.toFixed(1);
  facts[`${tool}-rate`] = (Math.round(rate / step) * step).toLocaleString("en-US");
}
const home = fill(fs.readFileSync(path.join(here, "home.html"), "utf8")).replace("{{markdown}}", () => escape(markdown)).replace("{{paper}}", () => escape(paper));
write("index.html", layout({ slug: "", up: "", title: "blood-docx: convert Word, Excel and PowerPoint to Markdown", description: "Turn a Word, Excel or PowerPoint file into clean Markdown or HTML in your browser, Python, Node.js or the command line. Your file stays on your computer.", content: home, script: '<script type="module" src="stream.js"></script>\n<script src="app.js" defer></script>\n' }));

const pages = fs.readdirSync(path.join(here, "pages")).map(readPage);
for (const { slug, title, description, body } of pages) {
  write(`${slug}index.html`, layout({ slug, title, description, up: "../", content: `<article>${marked.parse(body).replaceAll("<table>", '<div class="wide" tabindex="0" role="region" aria-label="Table"><table>').replaceAll("</table>", "</table></div>")}</article>` }));
  write(`${slug.slice(0, -1)}.md`, body.trimStart().replace(/\]\(\.\.\/([^)]*?)(\/?)\)/g, (_, to, folder) => `](${SITE}${to}${folder ? ".md" : ""})`));
}
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...pages.map((p) => p.slug)].map((slug) => `<url><loc>${SITE}${slug}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
write("llms.txt", `# blood-docx\n\n> Turns Word (.docx), Excel (.xlsx, .xlsm) and PowerPoint (.pptx) files into clean Markdown, HTML or plain text. Python, Node.js, browser and command line. MIT licence.\n\nSpreadsheet and chart numbers keep every stored digit, up to 15, in the cell's own style, so ₹135.4567 stays ₹135.4567 when Excel shows ₹135.\n\nIt also reads the macro and template versions, such as .docm, .xltx and .ppsx. It does not read PDF, .doc, .xls, .ppt, .xlsb or encrypted files. It leaves out comments, page headers and footers, and the charts, pictures and text boxes in Excel files.\n\nRun it with \`uvx blood-docx report.docx\` or \`npx blood-docx report.docx\`.\n\n## Pages\n\n${pages.map((p) => `- [${p.title}](${SITE}${p.slug.slice(0, -1)}.md): ${p.description}`).join("\n")}\n- [Source and README](${REPO})\n`);
write("404.html", layout({
  slug: "404.html", missing: true, up: "",
  title: "Page not found",
  description: "That page is not on the blood-docx site.",
  content: `<article><h1>This page is not on the site</h1><p>The address may be old. The <a href="./">home page</a> converts Word, Excel and PowerPoint files.</p></article>`,
}));
console.log(`${pages.length + 1} pages`);
