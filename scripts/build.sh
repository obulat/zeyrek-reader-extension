#!/bin/sh
# Builds zeyrek-wasm from a checkout of zeyrek and copies it into extension/zeyrek/,
# with the data files the analyzer reads and the licenses they're under.
# ZEYREK_DIR is the checkout, ../zeyrek by default.
set -eu
cd "$(dirname "$0")/.."
zeyrek=$(cd "${ZEYREK_DIR:-../zeyrek}" && pwd)
out=extension/zeyrek

"$zeyrek/rust/zeyrek-wasm/build.sh"
rm -rf "$out"
mkdir -p "$out/resources"
cp "$zeyrek/rust/zeyrek-wasm/pkg/zeyrek_wasm.js" "$zeyrek/rust/zeyrek-wasm/pkg/zeyrek_wasm_bg.wasm" "$out/"
cp "$zeyrek/LICENSE" "$out/LICENSE-zeyrek"
cp "$zeyrek/LICENSE-zemberek" "$out/LICENSE-zemberek"
node scripts/resource-files.mjs "$out/zeyrek_wasm_bg.wasm" | while read -r path; do
    mkdir -p "$out/resources/$(dirname "$path")"
    cp "$zeyrek/src/zeyrek/resources/$path" "$out/resources/$path"
done
du -sh "$out"
