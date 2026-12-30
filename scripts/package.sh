#!/bin/sh
set -eu
npm run build
npm test
dir=$(mktemp -d)
mkdir "$dir/foli"
cp manifest.json main.js styles.css LICENSE "$dir/foli/"
name=foli.zip
if [ "${1:-}" = mac ]; then
 sh native/build.sh
 cp foli-surface.node "$dir/foli/"
 name=foli-mac.zip
fi
(cd "$dir" && zip -qr "$name" foli)
mv "$dir/$name" .
