const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const [, , mammothDir, mode, ...targets] = process.argv;
const mammoth = require(path.resolve(mammothDir)), ours = require("../npm");
const OPTIONS = {
  default: {},
  rich: { idPrefix: "doc-", ignoreEmptyParagraphs: false, styleMap: "u => em.under\nall-caps => span.caps\nsmall-caps => span.small\nhighlight => mark\nhighlight[color='yellow'] => mark.yellow\ncomment-reference => sup\nbr[type='page'] => hr\ntable => table.grid[border='1']\np[style-name^='Head'] => section > h2:fresh\nr[style-name='Hyperlink'] => span.link\np:unordered-list(1) => div.list > p.item:fresh\nstrike => del\nb => b\np.Quote => blockquote > p:separator('\\n')\nr.Code => !" },
  bare: { includeDefaultStyleMap: false, includeEmbeddedStyleMap: false },
};
const runners = {
  native: async (file) => {
    const r = spawnSync(path.join(__dirname, "../out/blood-docx"), ["--html", file], { maxBuffer: 1 << 30 });
    if (r.status !== 0) throw new Error(`status ${r.status} signal ${r.signal} ${r.stderr}`);
    return { value: r.stdout.toString(), messages: r.stderr.toString().trim().split(/\n(?=warning: |error: )/).filter(Boolean).map((l) => ({ type: l.split(": ")[0], message: l.slice(l.indexOf(": ") + 2) })) };
  },
  raw: (file) => ours.extractRawText({ path: file }),
};
const files = targets.flatMap((t) => t.endsWith(".list") ? fs.readFileSync(t, "utf8").trim().split("\n") : fs.statSync(t).isDirectory() ? fs.readdirSync(t).filter((f) => f.endsWith(".docx")).map((f) => path.join(t, f)) : [t]);
const attempt = async (f) => { try { return await f(); } catch (e) { return { failed: String(e.message).split("\n")[0].slice(0, 110) }; } };
const text = (ms) => ms.map((m) => `${m.type}: ${m.message}`).join("\n").trim();
(async () => {
  const count = { same: 0, sameMessages: 0, bothRefuse: 0, onlyUs: 0, onlyMammoth: 0, different: 0 };
  for (const file of files) {
    const want = await attempt(() => mode === "raw" ? mammoth.extractRawText({ path: file }) : mammoth.convertToHtml({ path: file }, OPTIONS[mode]));
    const got = await attempt(() => runners[mode] ? runners[mode](file) : ours.convertToHtml({ path: file }, OPTIONS[mode]));
    const name = path.basename(file);
    if (want.failed && got.failed) { count.bothRefuse++; continue; }
    if (want.failed) { count.onlyUs++; console.log(`ONLY US        ${name}: mammoth says ${want.failed}`); continue; }
    if (got.failed) { count.onlyMammoth++; console.log(`ONLY MAMMOTH   ${name}: we say ${got.failed}`); continue; }
    if (want.value !== got.value) {
      count.different++;
      let at = 0;
      while (want.value[at] === got.value[at]) at++;
      console.log(`DIFFERENT      ${name} at ${at} of ${want.value.length}\n   want ${JSON.stringify(want.value.slice(Math.max(0, at - 60), at + 90))}\n   got  ${JSON.stringify(got.value.slice(Math.max(0, at - 60), at + 90))}`);
      continue;
    }
    count.same++;
    if (text(want.messages) === text(got.messages)) count.sameMessages++;
    else console.log(`MESSAGES       ${name}\n   want ${JSON.stringify(text(want.messages).slice(0, 260))}\n   got  ${JSON.stringify(text(got.messages).slice(0, 260))}`);
  }
  console.log(`TOTAL ${mode} ${files.length} ${JSON.stringify(count)}`);
})();
