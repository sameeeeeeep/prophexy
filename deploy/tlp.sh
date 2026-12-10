#!/bin/sh
# Publish the Prophexy app to https://thelastprompt.ai/prophexy/
# (GitHub Pages of sameeeeeeep/the-last-prompt). Works from a clean temporary
# worktree of origin/main, so the state of the local the-last-prompt checkout
# (dirty tree, behind remote) never matters. Copies only the runtime files.
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TLP="${TLP_DIR:-$HOME/Documents/Projects/the-last-prompt}"
WT="$(mktemp -d)/tlp-pub"
git -C "$TLP" fetch -q origin
git -C "$TLP" worktree add --detach "$WT" origin/main >/dev/null 2>&1
trap 'git -C "$TLP" worktree remove --force "$WT" >/dev/null 2>&1 || true' EXIT
mkdir -p "$WT/prophexy"
cp "$SRC/index.html" "$SRC/deck.js" "$SRC/sky.js" "$SRC/life.js" "$SRC/vision.js" "$SRC/vision-scene.js" "$SRC/vision.css" "$SRC/vision-ritual.html" "$SRC/journey.js" "$SRC/journey-core.js" "$SRC/journey.css" "$WT/prophexy/"
mkdir -p "$WT/kismat"
cp "$SRC/kismat/index.html" "$SRC/kismat/kismat.js" "$SRC/kismat/kismat.css" "$SRC/kismat/tarot.js" "$SRC/kismat/sky3d.js" "$SRC/kismat/world.js" "$SRC/kismat/stars.js" "$SRC/kismat/memory.js" "$SRC/kismat/starwrite.js" "$SRC/kismat/sw.js" "$SRC/kismat/manifest.webmanifest" "$SRC/kismat/icon-192.png" "$SRC/kismat/icon-512.png" "$SRC/voice.js" "$SRC/oracle.js" "$SRC/sky.js" "$WT/kismat/"
mkdir -p "$WT/kismat/art" && rm -rf "$WT/kismat/art/atmo" "$WT/kismat/art/plates" "$WT/kismat/art/neb" "$WT/kismat/art/planets" "$WT/kismat/art/orb" "$WT/kismat/art/cards" "$WT/kismat/art/photos" "$WT/kismat/art/zodiac" "$WT/kismat/art/sky" "$WT/kismat/art/env" "$WT/kismat/art/feed" "$WT/kismat/art/lake" "$WT/kismat/art/nasa" "$WT/kismat/art/spot" && cp -R "$SRC/kismat/art/orb" "$SRC/kismat/art/cards" "$SRC/kismat/art/photos" "$SRC/kismat/art/zodiac" "$SRC/kismat/art/sky" "$SRC/kismat/art/atmo" "$SRC/kismat/art/plates" "$SRC/kismat/art/neb" "$SRC/kismat/art/planets" "$SRC/kismat/art/env" "$SRC/kismat/art/feed" "$SRC/kismat/art/lake" "$SRC/kismat/art/nasa" "$SRC/kismat/art/spot" "$WT/kismat/art/"
cd "$WT"
git add prophexy kismat
if git diff --cached --quiet; then echo "prophexy: nothing to publish"; exit 0; fi
git commit -q -m "prophexy: publish $(git -C "$SRC" rev-parse --short HEAD)"
git push -q origin HEAD:main
echo "published -> https://thelastprompt.ai/prophexy/ and https://thelastprompt.ai/kismat/"
