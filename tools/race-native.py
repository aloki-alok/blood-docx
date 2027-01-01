import os, re, statistics, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OURS = f"{ROOT}/out/blood-docx"
RUST = f"{ROOT}/rival-rust/target/release/blood-docx-rust"
TIME = ["/usr/bin/time", "-l"] if sys.platform == "darwin" else ["/usr/bin/env", "time", "-v"]


def warm(name, file, rounds):
    command = [OURS, "--html", file, "--rounds", str(rounds)] if name == "blood" else [RUST, file, str(rounds)]
    lines = subprocess.run(command, capture_output=True, check=True, text=True).stdout.split("\n")
    return [int(line.split()[0]) / 1e6 for line in lines if line][2:]


def memory(name, file):
    done = subprocess.run([*TIME, *([OURS, "--html"] if name == "blood" else [RUST]), file], capture_output=True, check=True)
    text = done.stderr.decode(errors="replace")
    if sys.platform == "darwin":
        return int(re.search(r"(\d+)\s+maximum resident", text).group(1)) / 1e6
    return int(re.search(r"Maximum resident set size \(kbytes\): (\d+)", text).group(1)) / 1e3


print(f"load {os.getloadavg()[0]:.1f}")
ratios = []
for file in sys.argv[1:]:
    outputs = [subprocess.run([*b, file], capture_output=True, check=True).stdout for b in ([OURS, "--html"], [RUST])]
    if outputs[0] != outputs[1]:
        print(f"{os.path.basename(file)}: output differs, skipped")
        continue
    times = {"blood": [], "rust": []}
    for turn in range(8):
        for name in ("blood", "rust") if turn % 2 else ("rust", "blood"):
            times[name] += warm(name, file, 7)
    middle = {k: statistics.median(v) for k, v in times.items()}
    ratios.append(middle["rust"] / middle["blood"])
    shown = "  ".join(f"{k} {middle[k]:.3f} ms ({min(v):.3f} to {max(v):.3f}) {memory(k, file):.1f} MB" for k, v in times.items())
    print(f"{os.path.basename(file)} n={len(times['rust'])}: {shown}  rust/blood {ratios[-1]:.2f}")
print(f"geometric mean rust/blood {statistics.geometric_mean(ratios):.2f}")
