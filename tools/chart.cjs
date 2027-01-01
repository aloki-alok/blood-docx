const fs = require("fs"), path = require("path");
const [, , oursText, mammothText, filesText] = process.argv;
const ours = Number(oursText), mammoth = Number(mammothText);
const width = 560, scale = width / mammoth;
const theme = (ink, soft, accent, rest) => `.ink{fill:${ink}}.soft{fill:${soft}}.accent{fill:${accent}}.rest{fill:${rest}}`;
const bar = (y, name, value, kind) => {
  const size = Math.max(value * scale, 6);
  return `<text class="ink" x="0" y="${y + 21}" font-size="16">${name}</text>
<path class="${kind}" d="M110 ${y}h${(size - 4).toFixed(1)}a4 4 0 0 1 4 4v22a4 4 0 0 1-4 4h-${(size - 4).toFixed(1)}z"/>
<text class="ink" x="${(110 + size + 10).toFixed(1)}" y="${y + 21}" font-size="16" font-weight="600">${value.toFixed(2)} s</text>`;
};
fs.writeFileSync(path.join(__dirname, "../docs/speed.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 170" role="img" aria-label="Time to convert ${filesText} Word files: blood-docx ${ours} seconds, mammoth ${mammoth} seconds" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif">
<style>${theme("#1f1f1d", "#6b6a66", "#dc1f3a", "#b9b7b0")}@media (prefers-color-scheme:dark){${theme("#f2f1ed", "#a3a19a", "#e8415a", "#5d5c58")}}</style>
<text class="ink" x="0" y="20" font-size="18" font-weight="600">Time to convert ${filesText} Word files</text>
<text class="soft" x="0" y="42" font-size="14">Node.js 26 on an Apple M5, lower is better</text>
${bar(66, "blood-docx", ours, "accent")}
${bar(112, "mammoth", mammoth, "rest")}
</svg>
`);
