#!/usr/bin/env bash
# Local laptop setup (macOS / Linux). Run once after cloning/pulling.
set -euo pipefail
cd "$(dirname "$0")/.."

node --version
npm --version

# Exact versions from package-lock.json. Do not use `npm install`
# for setup: it can change the lockfile.
npm ci --no-audit --no-fund

# Download the Chrome build Remotion renders with (once).
npx remotion browser ensure

# Blank-scan prerequisites (check only, install manually if missing):
#   Python 3 + Pillow:  python3 -m pip install pillow
#   ffmpeg on PATH:     brew install ffmpeg  /  sudo apt install ffmpeg
python3 --version
ffmpeg -version | head -1

echo "Setup done. Next: npm run still:local"
