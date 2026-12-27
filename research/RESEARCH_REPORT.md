# Research report — reusable story engine (before build)

Date: 2026-12-28. Rule: every build change maps to evidence below. English only in code/commits/reports. Free only, no publishing, no secrets, generated images stay outside the public repo.

## 1. Asset research (licence verified)
Full detail: research/ASSET_RESEARCH.md (child research agent).
- Mint Rally Raid SUV: CC0 1.0, 2,163,272 B, 19,978 tris, realistic PBR, BUT single static mesh, wheels NOT separate (verified by GLB inspection: 1 node "Mesh"). https://mint.gg/free-3d-models/rally-raid-suv
- Mint Lifted SUV: CC0 1.0, 2,067,788 B, 19,484 tris, same static-wheel limit. https://mint.gg/free-3d-models/lifted-suv
- 3DAssets Four Door SUV: CC0 1.0, 302,836 B, real-world scale, no textures, wheels AND doors separate nodes, clips open/close/wheel-roll (verified by GLB inspection: 24 meshes, materials olive/glass/gunmetal/black/orange/steel). https://3dassets.dev/assets/battle-royale-town-and-airfield-suv-four-door-79414f02
  Decision: hero vehicle = 3DAssets SUV (real wheel motion beats static realistic texture; materials upgraded with clearcoat, see §3). Mint SUVs kept as registry alternatives for parked/hero stills.
- Mint Snow Covered Pine Tree: CC0, 2,892,596 B, static. Use few near trees; Kenney pine (CC0, 12.5 KB) for far forest. https://mint.gg/free-3d-models/snow-covered-pine-tree
- Mint Classic Wooden Runabout (boat): CC0, 2,000,240 B, static. https://mint.gg/free-3d-models/classic-wooden-runabout
- Mint Apartment Block + Indian Apartment Building: CC0, 3,795,088 B / 2,362,012 B, static, ~1.9 m tall as delivered (scale up). https://mint.gg/free-3d-models/apartment-tower-block
- Poly Haven: all CC0 (https://polyhaven.com/license); already in use: snow_02 texture, Snowy Hillside HDRI. Poly Haven models are glTF+.bin+textures, heavy; not adopted.
- Kenney Car/Nature kits: CC0, licence files in repo. Current SUV GLB inspected: nodes body + 4 separate wheels, 1 colormap material — wheels spin, but toy look is geometry/texture, not fixable by material alone. Replaced as hero.

## 2. V3 defect -> evidence -> change
| Defect | Evidence | Change |
|---|---|---|
| Toy jeep | Kenney low-poly + colormap atlas (GLB inspection) | 3DAssets SUV, clearcoat paint, dark glass, steel wheels |
| Paper trees/mountains | Cone mountains + flat pine clones in Environments.tsx | Heightfield terrain, vertex colour by height+slope; Mint snow pine near, Kenney far |
| Square snow | PointsMaterial without map = hard squares (three.js particle docs/guides) | 64x64 radial-gradient CanvasTexture as map/alphaMap, transparent, depthWrite false |
| Jeep cropped / tyre full screen / foreground covering | Camera shots too close (wheel ECU at 2.2 m), trees |x|<3.4 allowed near road | Camera presets keep vehicle 35-55% frame width, min distance, foreground exclusion |x|>4.2, no ECU shot |
| Red object | Emissive tail-light boxes + brown roof luggage added in code | Remove luggage, tail lights small/dark, no saturated red props |
| Washed front | Headlight pointLights intensity 3.8 x2 + bloom | Reduce to 1.2, cones opacity 0.06, ACES, exposure control |
| Golden light not reading | Sun #ffdca6 high angle, pale fog | Low sun #ffb066, warm fog, Sky sun low, warm grade |

Sources: https://www.cosmiclearn.com/threejs/particle-systems.php (square points, radial alphaMap fix); https://gamecrew.ai/techniques/three/terrain-slope-height-vertex-colors (height+slope vertex colour); https://danieljohnmorris.com/writing/threejs-parallax-mountain-scene/ (valley-carved heightfield).

## 3. Techniques
- Car paint: MeshPhysicalMaterial clearcoat 0.9-1.0, clearcoatRoughness 0.05-0.15, envMapIntensity 1.2-1.5, HDRI environment required. Sources: three.js MeshPhysicalMaterial docs summary https://pub.dev/documentation/ent/0.1.0/ent/MeshPhysicalMaterial-class.html ; https://www.agskills.dev/majidmanzarpour/threejs-game-skills/threejs-aaa-graphics-builder?file=references%2Fshader-cookbook.md
- AA: EffectComposer renders to own target, canvas antialias does not apply; MSAA samples on composer target or SMAA pass. MSAA+SMAA cost on swangle is high; adopt multisampling=2 + SMAA, measure still time, fall back if >2x. Sources: https://www.webcodingcenter.com/three-js/post-processing-with-effectcomposer--anti-aliasing-and-output-color-correction.html ; https://docs.mint.gg/guides/threejs-postprocessing-pmndrs-bloom-ssao-smaa-and-selective-outline-guide
- Terrain: PlaneGeometry heightfield, fBm-ish layered sine/noise, valley carve along road (|x| ramp), normals recomputed, vertex colours: snow on flat+high, rock on steep.
- Camera: preset shots in engine, story picks preset + distance scale; lookAt actor centre every frame; vehicle readable rule checked in QC stills.
- Audio: Kokoro-82M hm_omega (Apache-2.0) local voice per story narration; SFX/music synthesised locally (ffmpeg/python), ducked under voice; loudness target -14 LUFS.
- Depth-image renderer: layered images with per-layer parallax scale/offset from story data (hybrid depth parallax); generated images kept local, never pushed to public repo.

## 4. Engine architecture plan
- stories/<id>/story.json is the ONLY per-story input: meta, renderer (3d|depth-image), environment template (mountain|river|city), lighting, camera preset, actors (registry asset ids + path + scale), narration, captions keywords, audio, effects.
- One generic Remotion composition "Story"; render command changes only --props=<story.json>. No code change between stories.
- assets/registry.json: every asset has source URL, licence, licence file, file, status. Validator fails render if any used asset is not verified CC0/free.
- Scene templates: mountain (snow heightfield+road+pines+cabins), river (water+banks+boat), city (road+buildings+streetlights).
- tools/build-story.mjs: validate -> voice -> sfx/music -> render -> QC. One command per story.
- QC gate (tools/qc-video.py): every frame blank/blue scan = 0; washed check (clipped highlights); edge-crop proxy; ffprobe 1080x1920/30fps/10s/audio; SHA256; licence list. Any fail = build fail.

## 5. Proof plan
Three stories, same engine, no code change between: mountain-jeep, river-boat, city-road. Each 10 s, 1080x1920, audio, SHA, licence list, blank zero, ffprobe, render time, exact command. Report to Rio (daily format) and show videos to Navya.
