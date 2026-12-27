# Story Engine

Reusable Remotion + Three.js video engine. A story is pure data
(`stories/<id>/story.json`); the engine renders any validated story with no
code change between stories. Research first: `research/RESEARCH_REPORT.md`,
asset licences: `research/ASSET_RESEARCH.md` + `assets/registry.json`.

## Build one story (validate -> voice/SFX/music -> render -> QC)
```bash
node tools/build-story.mjs stories/mountain-jeep/story.json out/mountain-jeep.mp4
node tools/build-story.mjs stories/river-boat/story.json out/river-boat.mp4
node tools/build-story.mjs stories/city-road/story.json out/city-road.mp4
```
Render step inside: `npx remotion render src/index.ts Story <out> --props=out/<id>.props.json --gl=swangle --concurrency=2 --timeout=180000`

## Story data
- `renderer`: `3d` | `depth-image` (layered image parallax; generated images stay local, never in the public repo)
- `environment`: `mountain` | `river` | `city` templates
- `camera.preset`: `hero-arc` | `river-drift` | `city-tracking` (vehicle stays readable, never cropped)
- `actors`: registry asset ids + path + animation (`drive` spins separate wheel nodes, `float`, `static`)
- `narration` + `captionKeywords`: Kokoro hm_omega voice (Apache-2.0) + synced captions, automatic SFX/music

## Gates
- Licence gate: validator fails if any used asset is not verified CC0/free with licence file + source.
- QC gate (`tools/qc-video.py`): blank/blue frames = 0, washed check, crop proxy, 1080x1920, audio present, SHA256.
- Free only. No publishing, no secrets, no Muse video generation.
