# Local Rendering (laptop route)

Render on your own laptop with the GPU. GitHub Actions stays the
no-GPU route; this document is the fast local route.

## The one rule: angle locally, swangle only on Actions

- **Local laptop: `--gl=angle`** — uses the laptop GPU. Fast and
  the frames are painted reliably.
- **GitHub Actions: `--gl=swangle`** — Actions runners have no GPU,
  so software GL is the only option there. It is slow and was the
  source of intermittent blank/blue frames, which is why every
  Actions output is blank-scanned frame by frame.

Never render locally with `--gl=swangle`. If a local render looks
blank/blue, that is a bug to report, not something to retry around.

## Prerequisites

- **Node.js 22** (use exactly this; see "Node version" below).
- **Python 3 + Pillow** for the blank scan:
  `python3 -m pip install pillow` (Windows: `py -m pip install pillow`)
- **ffmpeg** on PATH for the video blank scan:
  macOS `brew install ffmpeg`, Windows `winget install Gyan.FFmpeg`,
  Linux `sudo apt install ffmpeg`.
- A GPU laptop: Windows x64, macOS, or Linux (glibc 2.35+).
  Remotion 4 does not support Windows on ARM or Alpine Linux.

### Node version

`package.json` declares `"engines": {"node": ">=22"}`. What is known:

- The GitHub Actions workflow runs **Node 22** and the committed
  `package-lock.json` (lockfileVersion 3) was produced and verified
  there — check, stills, 3s and 10s renders all pass on Node 22.
- Remotion 4.0.551 (the locked version) requires Node 16 or newer
  per Remotion's system requirements, but only Node 22 is verified
  for this repo. Other versions are **unverified** — do not guess.

So: install Node 22 LTS locally to match Actions exactly.

## Setup (once)

```bash
git clone https://github.com/mishraayush214/video-pilot.git
cd video-pilot
npm ci --no-audit --no-fund      # exact versions from package-lock.json
npx remotion browser ensure      # one-time Chrome download for Remotion
```

Already cloned? `git pull`, then re-run `npm ci` if
`package-lock.json` changed.

Use `npm ci`, not `npm install`, for setup: `npm install` can
rewrite the lockfile and silently change versions.

Helper scripts that do the same (optional):
`scripts/setup-local.sh` (macOS/Linux) and
`scripts/setup-local.ps1` (Windows PowerShell; if scripts are
blocked: `powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1`).

## Render commands

All commands render with `--gl=angle --concurrency=1`, then run
the full blank/blue scan (`tools/blank-scan.py`) on every frame.
One blank frame fails the command. The absolute output path is
printed at the end (`OUTPUT: ...`).

### Gate still (frame 150, 1080x1920)

```bash
npm run still:local
# -> out/gate-still-local.png
```

### 3s motion test (frames 0-89)

```bash
npm run motion3s:local
# -> out/kashmir-jeep-3s-local.mp4
```

### Full 10s video (frames 0-299)

```bash
npm run video10s:local
# -> out/kashmir-jeep-10s-local.mp4
```

This is the solid-proof command: the real 10-second video rendered
on the laptop GPU, every one of the 300 frames blank-scanned, and
the absolute MP4 path printed at the end (`OUTPUT: ...`).

These npm scripts call `scripts/local-render.mjs`, which is the
single place the local flags live. The raw equivalents, if you
ever need them:

```bash
npx remotion still src/index.ts KashmirJeep out/gate-still-local.png \
  --frame=150 --gl=angle --concurrency=1 --timeout=180000 --overwrite
python3 tools/blank-scan.py out/gate-still-local.png

npx remotion render src/index.ts KashmirJeep out/kashmir-jeep-3s-local.mp4 \
  --frames=0-89 --gl=angle --concurrency=1 \
  --codec=h264 --crf=16 --x264-preset=medium --overwrite
python3 tools/blank-scan.py out/kashmir-jeep-3s-local.mp4

npx remotion render src/index.ts KashmirJeep out/kashmir-jeep-10s-local.mp4 \
  --frames=0-299 --gl=angle --concurrency=1 \
  --codec=h264 --crf=16 --x264-preset=medium --overwrite
python3 tools/blank-scan.py out/kashmir-jeep-10s-local.mp4
```

(Windows: use `python` instead of `python3` if `python3` is not on PATH.)

## package.json scripts

```json
"scripts": {
  "setup:local": "npm ci --no-audit --no-fund && npx remotion browser ensure",
  "still:local": "node scripts/local-render.mjs still",
  "motion3s:local": "node scripts/local-render.mjs motion3s",
  "video10s:local": "node scripts/local-render.mjs video10s"
}
```

Note: the existing `render` script still uses `--gl=swangle`
(Actions route) and `render:gpu` uses `--gl=angle` without the
blank scan. Prefer the `:local` scripts above; they cannot forget
the scan.

## Troubleshooting

- **Blank/blue frames locally** — check you did not use
  `--gl=swangle`; update the GPU driver; report the scan output.
  Do not ship a file that failed the scan.
- **`python3` not found / Pillow missing** — install Python 3 and
  `pip install pillow`; the scan is mandatory, not optional.
- **ffmpeg not found** — install it (see Prerequisites); the video
  scan extracts every frame with ffmpeg.
- **First render is slow** — `npx remotion browser ensure` downloads
  Chrome once; after that it is cached.
- **Lockfile changed after setup** — you ran `npm install` instead
  of `npm ci`. Restore it: `git checkout package-lock.json`, then
  `npm ci`.
