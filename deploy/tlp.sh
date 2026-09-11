#!/bin/sh
# Publish the Prophexy app to thelastprompt.ai/prophexy (GitHub Pages of sameeeeeeep/the-last-prompt).
# Copies only the runtime files, commits just that folder, and pushes.
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
TLP="${TLP_DIR:-$HOME/Documents/Projects/the-last-prompt}"
mkdir -p "$TLP/prophexy"
cp "$SRC/index.html" "$SRC/deck.js" "$TLP/prophexy/"
cd "$TLP"
git add prophexy
git diff --cached --quiet && { echo "prophexy: nothing to publish"; exit 0; }
git commit -q -m "prophexy: publish $(git -C "$SRC" rev-parse --short HEAD)" -m "Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>"
git push -q origin HEAD
echo "published -> https://thelastprompt.ai/prophexy/"
