import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { marked } from "marked";
import { sampleFile } from "./sample.mjs";

const require = createRequire(import.meta.url);
const { convertToHtml, convertToMarkdown } = require("../npm/index.js");
const { version } = require("../npm/package.json");
const here = import.meta.dirname, out = path.join(here, "dist");
const SITE = "https://aloki-alok.github.io/blood-docx/", REPO = "https://github.com/aloki-alok/blood-docx";
const LINKS = [["docs/", "Docs"], ["word-to-markdown/", "Markdown"], ["mammoth-alternative/", "HTML"], ["benchmarks/", "Benchmarks"]];
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const write = (name, content) => {
  fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
  fs.writeFileSync(path.join(out, name), content);
};

function readPage(file) {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(fs.readFileSync(path.join(here, "pages", file), "utf8"));
  const facts = Object.fromEntries(head.split("\n").map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1).trim()]));
  return { ...facts, body, slug: `${path.basename(file, ".md")}/` };
}

function layout({ slug, title, description, content, script = "", up }) {
  const url = SITE + slug;
  const facts = {
    "@context": "https://schema.org", "@type": slug ? "TechArticle" : "SoftwareApplication", url, description,
    ...(slug ? { headline: title, author: { "@type": "Person", name: "Alok Ranjan" }, datePublished: "2027-01-01" } : { name: "blood-docx", applicationCategory: "DeveloperApplication", operatingSystem: "macOS, Linux, Windows, web", softwareVersion: version, license: "https://opensource.org/license/mit", codeRepository: REPO, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, author: { "@type": "Person", name: "Alok Ranjan" } }),
  };
  const nav = LINKS.map(([to, name]) => `<a href="${up}${to}"${to === slug ? ' aria-current="page"' : ""}>${name}</a>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${url}">
${slug ? `<link rel="alternate" type="text/markdown" href="${SITE}${slug.slice(0, -1)}.md">\n` : ""}<meta property="og:type" content="website">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}share.png">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${up}site.css">
<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, "\\u003c")}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><a class="name" href="${up || "./"}"><img src="${up}icon.svg" alt="" width="28" height="28">blood-docx</a><nav aria-label="Main">${nav}<a href="${REPO}">GitHub</a></nav></header>
<main id="main">
${content}
</main>
<footer><p>MIT licence, by <a href="https://github.com/aloki-alok">Alok Ranjan</a>. Written in <a href="https://blood-lang.org">Blood</a>, and not affiliated with Anomaly, who make it.</p></footer>
${script}</body>
</html>
`;
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(here, "assets"), out, { recursive: true });
fs.copyFileSync(path.join(here, "../docs/speed.svg"), path.join(out, "speed.svg"));
for (const name of ["index.js", "files-browser.js"]) fs.copyFileSync(path.join(here, "../npm", name), path.join(out, `engine-${name}`));
fs.copyFileSync(path.join(here, "../npm/wasm-inline.js"), path.join(out, "engine-wasm.js"));

const file = sampleFile();
write("supply-agreement.docx", file);
const markdown = (await convertToMarkdown({ buffer: file })).value;
const equation = '<p><math display="block"><mi>A</mi><mo>=</mo><mi>P</mi><msup><mrow><mo>(</mo><mn>1</mn><mo>+</mo><mfrac><mi>r</mi><mn>12</mn></mfrac><mo>)</mo></mrow><mi>n</mi></msup></math></p>';
const page = `${(await convertToHtml({ buffer: file })).value}${equation}`;
const paper = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="paper.css"><body>${page}`;
const home = fs.readFileSync(path.join(here, "home.html"), "utf8").replace("{{markdown}}", () => escape(markdown)).replace("{{paper}}", () => escape(paper));
write("index.html", layout({ slug: "", up: "", title: "blood-docx: convert Word to Markdown and HTML", description: "Turn a Word file into clean Markdown or HTML in your browser, in Python, in Node.js or on the command line. The file never leaves your computer.", content: home, script: '<script src="app.js" defer></script>\n' }));

const pages = fs.readdirSync(path.join(here, "pages")).map(readPage);
for (const { slug, title, description, body } of pages) {
  write(`${slug}index.html`, layout({ slug, title, description, up: "../", content: `<article>${marked.parse(body).replaceAll("<table>", '<div class="wide" tabindex="0" role="region" aria-label="Table"><table>').replaceAll("</table>", "</table></div>")}</article>` }));
  write(`${slug.slice(0, -1)}.md`, body.trimStart());
}
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...pages.map((p) => p.slug)].map((slug) => `<url><loc>${SITE}${slug}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);
write("llms.txt", `# blood-docx\n\n> Turns Word files (.docx) into clean Markdown, HTML or plain text. Python, Node.js, browser and command line. MIT licence.\n\nRun it with \`uvx blood-docx report.docx\` or \`npx blood-docx report.docx\`.\n\n## Pages\n\n${pages.map((p) => `- [${p.title}](${SITE}${p.slug.slice(0, -1)}.md): ${p.description}`).join("\n")}\n- [Source and README](${REPO})\n`);
console.log(`${pages.length + 1} pages`);
