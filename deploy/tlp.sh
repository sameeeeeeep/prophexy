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
cd "$WT"
git add prophexy
if git diff --cached --quiet; then echo "prophexy: nothing to publish"; exit 0; fi
git commit -q -m "prophexy: publish $(git -C "$SRC" rev-parse --short HEAD)"
git push -q origin HEAD:main
echo "published -> https://thelastprompt.ai/prophexy/"
