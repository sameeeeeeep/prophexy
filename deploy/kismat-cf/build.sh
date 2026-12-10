#!/bin/sh
# Copy the runtime files of kismat into ./dist (symlinks resolved, Codex originals left out).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; SRC="$HERE/../.."
rm -rf "$HERE/dist" && mkdir -p "$HERE/dist/art"
cp "$SRC/kismat/index.html" "$SRC/kismat/kismat.js" "$SRC/kismat/kismat.css" "$SRC/kismat/tarot.js" "$SRC/kismat/sky3d.js" "$SRC/kismat/world.js" "$SRC/kismat/stars.js" "$SRC/kismat/memory.js" "$SRC/kismat/starwrite.js" "$SRC/kismat/sw.js" "$SRC/kismat/manifest.webmanifest" "$SRC/kismat/icon-192.png" "$SRC/kismat/icon-512.png" "$SRC/voice.js" "$SRC/oracle.js" "$SRC/sky.js" "$HERE/dist/"
cp -R "$SRC/kismat/art/orb" "$SRC/kismat/art/cards" "$SRC/kismat/art/photos" "$SRC/kismat/art/zodiac" "$SRC/kismat/art/sky" "$SRC/kismat/art/atmo" "$SRC/kismat/art/plates" "$SRC/kismat/art/neb" "$SRC/kismat/art/planets" "$SRC/kismat/art/env" "$SRC/kismat/art/feed" "$SRC/kismat/art/lake" "$SRC/kismat/art/nasa" "$SRC/kismat/art/spot" "$HERE/dist/art/"
