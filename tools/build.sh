#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p out
rm -f out/blood-docx out/blood-docx.wasm npm/wasm-inline.js
export BLOOD_WASM_LD="$PWD/tools/wasm-ld"
blood build --release blood_docx.main --opt 3 --lto full -o out/blood-docx &
native=$!
env -u BLOOD_CPU blood build --release blood_docx --opt 3 --lto full --emit cdylib --target wasm32-unknown-unknown --wasm-stack-size 8388608 -o out/blood-docx.wasm &
wasm=$!
wait $native
wait $wasm
node -e 'const fs=require("fs");fs.writeFileSync("npm/wasm-inline.js","module.exports="+JSON.stringify(fs.readFileSync("out/blood-docx.wasm").toString("base64"))+";\n")'
cp LICENSE npm/LICENSE
cp THIRD_PARTY_NOTICES.md npm/THIRD_PARTY_NOTICES.md
