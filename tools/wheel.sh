#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
target="$1"
platform="$2"
engine="$PWD/out/$platform/engine.${3}"
mkdir -p "out/$platform"
rm -f "$engine"
case "$target" in
  wasm) cp out/blood-docx.wasm "$engine" ;;
  host) blood build --release blood_docx --opt 3 --lto full --emit cdylib -o "$engine" ;;
  *) blood build --release blood_docx --opt 3 --lto full --emit cdylib --target "$target" -o "$engine" ;;
esac
cp LICENSE python/LICENSE
cp THIRD_PARTY_NOTICES.md python/THIRD_PARTY_NOTICES.md
cd python
BLOOD_DOCX_ENGINE="$engine" BLOOD_DOCX_PLATFORM="$platform" uv build -q --wheel -o ../out/wheels
