#!/bin/sh
# Zips the built extension into dist/, to upload to the Chrome Web Store and AMO.
set -eu
cd "$(dirname "$0")/.."
test -f extension/zeyrek/zeyrek_wasm_bg.wasm || { echo "Run scripts/build.sh first" >&2; exit 1; }
version=$(node -p 'require("./extension/manifest.json").version')
mkdir -p dist
rm -f "dist/zeyrek-reader-$version.zip"
(cd extension && zip -qr "../dist/zeyrek-reader-$version.zip" . -x '.*')
ls -la "dist/zeyrek-reader-$version.zip"
