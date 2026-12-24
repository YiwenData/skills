#!/bin/sh
# Maintainer only. The customer never downloads model files or wheels at runtime.
set -eu
cd "$(dirname "$0")"
mkdir -p assets
if command -v sha256sum >/dev/null; then
  digest() { sha256sum "$1" | cut -d ' ' -f 1; }
else
  digest() { shasum -a 256 "$1" | cut -d ' ' -f 1; }
fi
while read -r hash url; do
  file=assets/${url##*/}
  if [ ! -f "$file" ]; then
    curl --proto '=https' --retry 3 -fsSL "$url" -o "$file.part"
    mv "$file.part" "$file"
  fi
  [ "$(digest "$file")" = "$hash" ] || { echo "Invalid SHA-256: $file" >&2; exit 1; }
done < assets.lock
