const fs = require("fs"), path = require("path");
const [, , mammothDir, listFile] = process.argv;
const packages = { ours: require("../npm"), mammoth: require(path.resolve(mammothDir)) };
const clock = async (name, buffer) => {
  const from = process.hrtime.bigint();
  const { value } = await packages[name].convertToHtml({ buffer });
  return { value, ms: Number(process.hrtime.bigint() - from) / 1e6 };
};
const readable = (name, buffer) => clock(name, buffer).then(() => true, () => false);
const fastest = (runs) => Math.min(...runs.map((r) => r.ms));
(async () => {
  const total = { ours: 0, mammoth: 0 }, ratios = [], slower = [];
  for (const file of fs.readFileSync(listFile, "utf8").trim().split("\n")) {
    const buffer = fs.readFileSync(file);
    if (!(await readable("ours", buffer)) || !(await readable("mammoth", buffer))) continue;
    const runs = { ours: [], mammoth: [] };
    for (let i = 0; i < 3; i++) for (const name of i % 2 ? ["ours", "mammoth"] : ["mammoth", "ours"]) runs[name].push(await clock(name, buffer));
    const ours = fastest(runs.ours), mammoth = fastest(runs.mammoth);
    total.ours += ours;
    total.mammoth += mammoth;
    ratios.push(mammoth / ours);
    if (mammoth < ours) slower.push(path.basename(file));
  }
  ratios.sort((a, b) => a - b);
  const at = (share) => ratios[Math.floor(share * (ratios.length - 1))].toFixed(1);
  console.log(`${ratios.length} files, best of 3 each: ours ${(total.ours / 1000).toFixed(2)} s, mammoth ${(total.mammoth / 1000).toFixed(2)} s, ${(total.mammoth / total.ours).toFixed(1)}x in total`);
  console.log(`per file: slowest gain ${at(0)}x, 10% ${at(0.1)}x, median ${at(0.5)}x, 90% ${at(0.9)}x; mammoth faster on ${slower.length} ${slower.slice(0, 5)}`);
})();
