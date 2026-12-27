# Story Engine (pilot)

Reusable code-based 3D story video engine. Input: story folder with
story.json. Output: vertical MP4 + QC report. Zero AI video generators.

## Reuse (licence-checked in research)
- Remotion + @remotion/three: deterministic frame rendering.
  Remotion licence free for individuals/teams up to 3; company licence above.
- drei (MIT): Sky, Sparkles, ContactShadows, MeshReflectorMaterial, useGLTF.
- @react-three/postprocessing (MIT) + postprocessing (Zlib): N8AO, Bloom,
  ACES tone mapping, Vignette. three pinned 0.187.0 (postprocessing 6.39.6
  accepts three up to r187).
- Kokoro-82M voice (Apache-2.0), Hindi male hm_omega, local CPU.
- Assets CC0 only via assets/registry.json licence gate.

## Stories
- stories/kashmir-jeep/story.json — snow, jeep, ice reflection, snow particles
- stories/river-boat/story.json — dawn river, boat, water reflection
Same engine, different field: reusability proof at input/component level.

## Run (approved machine with npm)
npm install            # generates lockfile; commit it
npm run validate -- stories/kashmir-jeep/story.json stories/river-boat/story.json
npm run typecheck
npm run studio
npx remotion render src/index.ts KashmirJeep out/jeep.mp4 --gl=angle   # GPU
npx remotion render src/index.ts KashmirJeep out/jeep.mp4 --gl=swangle # no GPU, slow
node tools/qc-report.mjs stories/kashmir-jeep/story.json out/jeep.mp4
KOKORO_MODEL=... KOKORO_VOICES=... python3 tools/voice.py stories/kashmir-jeep/story.json

## Gate phase (image-first) -> video
- The gate still (1080x1920, frame 150) passed blank-scan and was
  approved for conversion to video with a small quality bump
  (warmer golden key + cool fill, depth fog, camera arc with
  actor-following lookAt, denser snow/pines/spray, finer snow normal detail,
  stronger AO/bloom/vignette, CRF 16 encode).
- Actions workflow: check -> 3s motion test (frames 0-89) -> 10s full
  render, both --gl=swangle --concurrency=1, every frame blank-scanned
  (ffmpeg extract + tools/blank-scan.py) before artifact upload.
  The 10s job only runs if the 3s scan passes.
- Real CC0 assets, licence-verified in assets/registry.json: Kenney Car
  Kit SUV + Nature Kit pine (CC0), Poly Haven snow texture + Snowy
  Hillside HDRI (CC0). Licence files in assets/licences/.
- All async assets (GLB/HDRI/textures/fonts) are delayRender-gated via
  manual loaders (src/core/useAsset.ts). Suspending drei loaders +
  delayRender in the same component leaked handles and timed out.
- tools/blank-scan.py scans every frame of a video (or a still) and
  fails the build on even one blank/blue frame. The previous 10s video
  had ~half its frames blank blue despite sampled QC; sampled QC is gone.
- Captions: one fixed pill block, max two lines, no second layer.
- Official Remotion Agent Skills installed in .agents/skills
  (npx remotion skills add, source remotion-dev/skills).

## Honest gaps
- The Kenney SUV/pines are low-poly stylised, not realistic. No true
  realistic jeep GLB exists in the allowed CC0 sources checked.
- Voice/music are not in this phase; Kokoro word timestamps unproven.
- River-boat story assets are not verified yet; it is parked.

## Rio gaps + research addendum (v3)
Implemented: warm golden fog, road snow normal/rough texture + chevron treads,
clearcoat paint (MeshPhysicalMaterial), dark glass overlays, emissive tail-lights,
5 shots/10s (rear chase, side, front 3/4, wheel close, wide reveal), matched
wheel spin, tiny shake, caption box removed + shadow + higher safe area + chunk
captions (no repetition), displaced terrain heightfield, rocks, cabin smoke,
exhaust vapour, roof luggage, SMAA + grain, ContactShadows (local still blank-scan
zero, ~66-69s/still swangle incl. startup).
Audio: Kokoro-82M hm_omega Hindi Hinglish narration, measured 9.6s; engine/wind SFX
and music pad synthesized in-house (no external sample, licence-free by construction),
music ducked to 0.12 under narration.
Licences: Kenney Car Kit SUV CC0, Kenney Nature Kit pine CC0, Poly Haven snow_02 CC0,
Poly Haven Snowy Hillside HDRI CC0, Kokoro-82M Apache-2.0.
Asset limit plainly: no free realistic/PBR jeep GLB found in allowed CC0 sources
checked (Kenney, Poly Haven models too large/no jeep, Quaternius licence ambiguity);
hero remains low-poly stylised, NOT realistic, no 90% claim. DOF/motion-blur not
enabled: untested blank/time risk on swangle; SMAA+grain tested instead.
