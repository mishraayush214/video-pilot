# Story Engine

Reusable Remotion + Three.js video engine. A story is pure data
(`stories/<id>/story.json`); the engine renders any validated story with no
code change between stories. Research first: `research/RESEARCH_REPORT.md`,
asset licences: `research/ASSET_RESEARCH.md` + `assets/registry.json`.
Phase 2 research + self-review loop: `research/NARRATION_RESEARCH.md`,
`SCRIPT_RESEARCH.md`, `CAMERA_RESEARCH.md`, `VISUAL_RESEARCH.md`,
`LOOP_LOG.md`. Engine v6 (2026-12-28): `research/VIRAL_REEL_RESEARCH.md`
India viral-reel bar applied — frame-1 hook text, specific-place scripts
(22-26 words, open loop/twist/payoff/loop bridge), 80 px outline captions
at ~58% height, shot variety with loop-rhyme payoff, -14 LUFS narration,
16 dB music duck, hook/payoff SFX hits + cut whooshes.

## Build one story (validate -> voice/SFX/music -> render -> QC)
```bash
node tools/build-story.mjs stories/mountain-jeep/story.json out/mountain-jeep.mp4
node tools/build-story.mjs stories/river-boat/story.json out/river-boat.mp4
node tools/build-story.mjs stories/city-road/story.json out/city-road.mp4
```
Render step inside: `npx remotion render src/index.ts Story <out> --props=out/<id>.props.json --gl=swangle --concurrency=2 --timeout=180000`
CI (`.github/workflows/render.yml`) renders all three stories, applies an
ffmpeg finishing grade (split-tone, vignette, grain), then runs the QC gate.

## Story data
- `renderer`: `3d` | `depth-image` (layered image parallax; generated images stay local, never in the public repo)
- `environment`: `mountain` | `river` | `city` templates (gradient sky, fog = horizon, ACES, shadow-follow, instanced forest)
- `camera.preset`: `hero-arc` | `river-drift` | `city-tracking` — 6 moving shots per 10 s: extreme-close front punch-in, wide reveal, low side tracking, wheel/bow detail, low front power, payoff rhyming shot 1; hard cuts 1.4/3.4/5.2/6.6/8.4 s
- `actors`: registry asset ids + path + animation (`drive` spins wheel nodes at omega = v/r, `float`, `static`); model nose is +Z, path moves +Z, `rotationY` 0
- `narration`: Roman Hinglish, captions only (2-3 word kinetic chunks, 80 px, one keyword highlight, pop-in, ~58% height)
- `hookText`: big upper-third hook shown frame 1 to 2.5 s (validator-required)
- `narrationTts`: Devanagari, Kokoro input only. Roman TTS text is a validator error (Hindi phonemizer mispronounces it). Voice hm_omega speed 1.05 (measured; 26-word drafts overran, words cut, never squeezed), sentence pause 0.24, dead air >0.30 s trimmed, loudnorm -14 LUFS / TP -1, music ducked 16 dB, SFX hook/payoff hits + cut whooshes
- `voiceStartSec`/`voiceEndSec`: measured narration window for caption sync

## Gates
- Licence gate: validator fails if any used asset is not verified CC0/free with licence file + source.
- Narration gate: `narrationTts` must be Devanagari with no Latin letters.
- QC gate (`tools/qc-video.py`): blank frames = 0, washed check, crop proxy, 1080x1920, audio present, loudness band, SHA256.
- Free only. No publishing, no secrets, no Muse video generation.

## Cinema Pipeline (Blender 4.2 LTS Default + Three.js Fallback)

```bash
# Default cinematic Blender 4.2 LTS render (AgX, OIDN, DoF, Motion Blur, Volume Fog)
node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine blender

# Legacy Three.js WebGL fallback
node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine threejs
```

### Documentation
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Full engine architecture map & stage health audit
- [docs/RESEARCH.md](docs/RESEARCH.md) — Verified 2026 research on 3D pipelines, AgX, Hindi TTS & viral hooks
- [docs/BLENDER_SETUP.md](docs/BLENDER_SETUP.md) — Official Blender 4.2 LTS setup, AgX verification & locked settings
- [docs/VOICE_GUIDE.md](docs/VOICE_GUIDE.md) — Beat-wise Hindi TTS prosody, pause buffers, EQ/comp & SFX sync
- [docs/VIRAL_GUIDE.md](docs/VIRAL_GUIDE.md) — Hook formulas for History, What-If & Travel reels
- [docs/CHECKLIST.md](docs/CHECKLIST.md) — Mandatory pre-upload visual, audio, viral & technical QC checklist

