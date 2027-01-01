#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p out
rm -f out/blood-docx out/blood-docx.wasm out/blood-docx-browser.wasm npm/wasm-inline.js npm/wasm-browser.js
npm ci --prefix tools --silent --no-audit --no-fund
export BLOOD_WASM_LD="$PWD/tools/wasm-ld"

wasm() {
  env -u BLOOD_CPU blood build --release blood_docx --opt "$1" --lto full --emit cdylib --target wasm32-unknown-unknown --wasm-stack-size 8388608 -o "$2"
}

blood build --release blood_docx.main --opt 3 --lto full -o out/blood-docx &
native=$!
wasm 3 out/blood-docx.wasm &
fast=$!
wasm z out/blood-docx-browser.wasm &
small=$!
wait $native
wait $fast
wait $small
node tools/pack-engines.cjs
cp LICENSE npm/LICENSE
cp THIRD_PARTY_NOTICES.md npm/THIRD_PARTY_NOTICES.md
