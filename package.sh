#!/usr/bin/env bash
# Builds the zip that goes to the Chrome Web Store: runtime files only.
set -euo pipefail
cd "$(dirname "$0")"

version=$(node -p "require('./manifest.json').version")
out="dist/yt-practice-checkpoints-${version}.zip"
mkdir -p dist
rm -f "$out"

zip -qr "$out" \
  manifest.json \
  lib.js \
  content.js \
  popup.html \
  popup.js \
  icons \
  _locales \
  -x '*.DS_Store'

echo "built $out"
unzip -Z1 "$out" | grep -v '/$' | sed 's/^/   /'
