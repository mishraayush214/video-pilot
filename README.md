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

## Honest gaps
- CC0 GLB/HDRI assets not yet downloaded; procedural fallback actors +
  sky dome render until registry entries are verified with License.txt.
- Compile/render not verified in author sandbox (npm absent there).
- Voice measured duration may differ from scene target; fit-voice retime
  step must use timings.json before final render.
