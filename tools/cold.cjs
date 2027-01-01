const { spawnSync } = require("child_process");
const [, , mammothDir, roundsText, ...files] = process.argv;
const path = require("path");
const packages = { ours: path.resolve(__dirname, "../npm"), mammoth: path.resolve(mammothDir) };
const middle = (values) => values.sort((a, b) => a - b)[values.length >> 1];
const once = (dir, file) => {
  const code = `const from=process.hrtime.bigint();require(${JSON.stringify(dir)}).convertToHtml({path:${JSON.stringify(path.resolve(file))}}).then(()=>console.log(Number(process.hrtime.bigint()-from)/1e6,process.resourceUsage().maxRSS/1024))`;
  const done = spawnSync(process.execPath, ["-e", code], { encoding: "utf8" });
  if (done.status !== 0) throw new Error(done.stderr.slice(0, 300));
  return done.stdout.trim().split(" ").map(Number);
};
for (const file of files) {
  const runs = { ours: [], mammoth: [] };
  for (let i = 0; i < Number(roundsText); i++) for (const name of i % 2 ? ["ours", "mammoth"] : ["mammoth", "ours"]) runs[name].push(once(packages[name], file));
  const show = (name) => `${name} ${middle(runs[name].map((r) => r[0])).toFixed(1)} ms, ${middle(runs[name].map((r) => r[1])).toFixed(0)} MB`;
  console.log(`${path.basename(file)} n=${roundsText}, load plus first conversion, peak memory of the process: ${show("ours")} | ${show("mammoth")}`);
}
