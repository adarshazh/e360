#!/bin/sh
# Pack mobile/www as an app update. Usage: pack-update.sh <build number> <output folder>
set -e
cd "$(dirname "$0")/../.."
mkdir -p "$2"
OUT=$(cd "$2" && pwd)
F="e360-$1.zip"
(cd mobile/www && zip -qrX "$OUT/$F" .)
SHA=$(sha256sum "$OUT/$F" | cut -d' ' -f1)
printf '{"build":%s,"native":%s,"file":"%s","sha256":"%s"}\n' "$1" "$(cat mobile/native-level)" "$F" "$SHA" > "$OUT/version.json"
cat "$OUT/version.json"
