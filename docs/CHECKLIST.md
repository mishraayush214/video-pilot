# Pre-Upload Quality & Viral Checklist

Every video MUST pass **both** automated gates and manual visual checks before upload.

## A. Viral Retention Check
- [ ] **0–2s Hook:** Pattern interrupt + curiosity question (no boring title intros)
- [ ] **1–2s Visual Change:** Camera moves, speed ramps, lens shifts, or new subject visible
- [ ] **Single Text Track:** ONLY ONE caption/hook element on screen at a time (max 3 words)
- [ ] **Clean Typography:** Bold white text with dark drop shadow — NO heavy black box + yellow border
- [ ] **Payoff + Loop:** Strong ending line with quick loop seam back into frame 0

## B. Visual Realism Check (3-Still Gate FIRST!)
- [ ] `AgX` + `AgX - Medium High Contrast` enabled (no washed sRGB white snow)
- [ ] **1 dominant raking key light** casting crisp-soft blue alpine shadows (no flat 4-way fill)
- [ ] No toy/flat roughness surfaces (noise breakup + AO darkening visible on tyres/panels)
- [ ] No boxy low-poly hero or cone trees in foreground
- [ ] Depth of Field (`DoF`) bokeh separates hero from background mountains
- [ ] Motion blur (`shutter 0.5`) + distance-clamped volumetric fog + subtle film grain visible
- [ ] No abrupt road/plane edge or ridge clipping visible in any shot

## C. Audio & Voice Check
- [ ] Beat-wise Indian pronunciation checked (`केदारनाथ`, `सोनप्रयाग`, `हेलीकॉप्टर`, numbers in words)
- [ ] Audible natural pauses (`200–500 ms`) between hook, story beats, and punchline
- [ ] Synced per-beat SFX cues (`bass_drop`, `jeep_hum`, `helicopter`, `temple_bell`, `loop_whoosh`)
- [ ] Music bed sidechain-ducked `-12 dB` under speech
- [ ] Voice EQ (warmth + presence + de-ess) + `3:1` comp + **`-14 LUFS`** loudness (`TP <= -1.0 dBTP`)

## D. Automated Technical Gates
- [ ] `python3 tools/blank-scan.py <final.mp4>` → `BLANK SCAN PASS` (0 blank/blue/occluded frames)
- [ ] `python3 tools/qc-video.py <final.mp4>` → `"verdict": "PASS"` (`1080×1920`, `30 fps`, AAC stereo, `-14 LUFS`)
- [ ] `npm run typecheck` → `0` errors
- [ ] `npm run pilot:test` → idempotency tests pass (`0/7` recomputed on rerun)
- [ ] `runs/` and `out/` remain gitignored
