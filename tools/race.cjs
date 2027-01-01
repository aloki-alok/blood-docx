const fs = require("fs"), path = require("path"), os = require("os");
const [, , mammothDir, roundsText, ...files] = process.argv;
const contenders = { ours: require("../npm"), mammoth: require(path.resolve(mammothDir)) };
const rounds = Number(roundsText);
const middle = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
async function timeOne(name, buffer) {
  const from = performance.now();
  const { value } = await contenders[name].convertToHtml({ buffer });
  return { value, took: performance.now() - from };
}

async function measure(buffer) {
  const times = { ours: [], mammoth: [] }, output = {};
  for (let round = -2; round < rounds; round++) {
    for (const name of round % 2 ? ["ours", "mammoth"] : ["mammoth", "ours"]) {
      const { value, took } = await timeOne(name, buffer);
      output[name] = value;
      if (round >= 0) times[name].push(took);
    }
  }
  return { times, output };
}

(async () => {
  console.log(`node ${process.version} ${os.platform()} ${os.arch()} ${os.cpus()[0].model} load ${os.loadavg()[0].toFixed(1)}`);
  for (const file of files) {
    const buffer = fs.readFileSync(file);
    const { times, output } = await measure(buffer);
    const show = (xs) => `${middle(xs).toFixed(2)} ms (${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)})`;
    console.log(`${path.basename(file)} ${(buffer.length / 1024).toFixed(0)} KB n=${rounds} same=${output.ours === output.mammoth}\n  ours    ${show(times.ours)}\n  mammoth ${show(times.mammoth)}\n  ${(middle(times.mammoth) / middle(times.ours)).toFixed(1)}x`);
  }
})();
