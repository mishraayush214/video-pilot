# Visual research — why v4 reads "toy" (-500) and the free fixes, ranked

Date: 2026-12-28. Research only, no build. Scope: engine v4 stylised low-poly,
CC0 assets (3DAssets SUV, Mint pine/boat/apartment, Poly Haven HDRI/textures),
Three.js 0.187 + R3F 9 + @remotion/three, 1080x1920, `--gl=swangle` (software GL).
Read first: `research/RESEARCH_REPORT.md`, `research/ASSET_RESEARCH.md`,
`src/core/StoryScene.tsx`, `src/components/Environments.tsx`, `src/components/Actors.tsx`,
`src/core/useAsset.ts`, stories/*.json, stills `out/mountain-150.png`, `out/gate-still-final.png`.
Rule: free only. Every parameter below is implementable in the current stack.

## 0. Verdict in one paragraph

The -500 is not the assets. It is five compounding presentation faults, all free to fix:
(1) **tone mapping is silently OFF** (`flat` prop overrides the ACES set in `gl`), so sun 4.0 +
HDRI hard-clip to flat beige/white; (2) **solid-colour background** — no sky gradient, no sun disc,
top ~40% of the vertical frame is empty beige void; (3) **no post chain at all** despite
`@react-three/postprocessing` being installed — no AA beyond canvas, no vignette/grade/grain,
and story.json `effects.bloom/fog` values are never read by the renderer; (4) **toy proportions +
empty set** — SUV scaled to 3.0 m long / 1.17 m tall, pines only 3.8–6.5 m, 9 identical clones
banished to |x|>=15, scatter castShadow=false, terrain 2 m facets with vertex colour only
(the Poly Haven snow maps on disk are never loaded); (5) **lighting with no hierarchy** —
daytime snowy HDRI at 0.55 + hemisphere + fill + orange sun all fighting, fog colour != horizon
colour, shadow camera 36 m wide at 1024 = ~3.5 cm/texel mush, no contact grounding.
Premium low-poly (Monument Valley, Alto's Odyssey, Firewatch, Townscaper) is the opposite:
5–7 colour palette, gradient sky = fog colour, one low warm key + cool shadow fill, layered
silhouettes getting paler with distance, soft AO/contact shadow, restrained grade. None of
that needs money or new assets.

## 1. Diagnosis — current values vs what the eye sees

| # | Fault (file) | Current value | Visible result in stills |
|---|---|---|---|
| D1 | `flat` + `gl.toneMapping: ACES` (StoryScene.tsx:139, GL const) | R3F `flat` = `NoToneMapping`, wins over gl prop | Highlights clip, snow/sky merge into one beige, no filmic roll-off |
| D2 | Background (Environments.tsx LightingRig) | `<color attach="background" #eebd8f>` solid | Empty beige void top 40% + bottom; no horizon, no sun, no depth |
| D3 | Post | none mounted; `effects.bloom:0.32` unread | Aliased edges, no vignette/grade/grain, image feels "rendered", not filmed |
| D4 | HDRI (useAsset.ts) | snowy-hillside (daytime) `environmentIntensity 0.55`, not background, rotation unset | Cool daylight IBL fights golden sun #ff9a4d; reflections don't match visible sky (there is none) |
| D5 | Sun (golden) | pos [-14,4.5,-6] (~16 deg elev), intensity 4.0, hemi 0.2, fill 0.22 | With D1, lit snow clips; shadow side filled flat; no long-shadow drama, no rim |
| D6 | Shadows | 1024 map over 36x36 m, radius 4, scatter castShadow=false | ~28 texels/m: blobby/no tree shadows; SUV floats (no contact darkening) |
| D7 | Fog | linear 36->115, #e8c9a0; bg #eebd8f; terrain far ridge z>34 | Fog starts past most of the set, ends past terrain; mountains washed to bg, no aerial layers |
| D8 | Terrain | 110x120 m, 56x56 seg (2 m facets), vertex colours only, roughness .96 | Paper-smooth dunes; snow_02 diff/nor/rough on disk unused; no sparkle, no breakup |
| D9 | Vegetation | 9 Mint pines (19,950 tris each = ~180k tris!) clones, \|x\| 15–31, yBase 0.9 fixed, scale 2.0–3.4 | Identical triplets, floating/sunk (terrain height never sampled), corridor empty, huge tri cost for 9 trees |
| D10 | Scale | SUV 5.23 m x 0.58 = 3.03 m long, 1.17 m tall; road 3.6 m; pine 3.8–6.5 m; cabin 2.4 m wide | Everything same size class = miniature/toy. Real ratios: car 1.8 m tall, pine 15–25 m (8–14x car), cabin door 2 m |
| D11 | Camera | fov 38–44 vertical on 9:16 (= ~22–26 deg horizontal), dist ~13–15 m, lookAt y 0.95 | Telephoto-flat, subject mid-frame, sky void above, ground void below; no foreground layer |
| D12 | Materials | paint rough .38/clearcoat .95 (ok), glass metalness .3, black rough .85, road/terrain flat colour | No roughness variation anywhere = plastic; glass reads black slab; snow banks = white sausages (capsules) |
| D13 | Palette | bg #eebd8f, fog #e8c9a0, road #d7e1ec, track #b4c5d8, rock #6d7f92, paint #4a5d3a, hemi #bcd2ea/#e6ddcf | 8+ unrelated hues, all mid-value, none dominant; warm bg vs cool road vs olive car = muddy |
| D14 | City/river same faults | 8 pointLights (decay 2, intensity 6) + HDRI snow env in city/river too; water clearcoat plane | Point lights expensive on swangle, no shadow; snowy HDRI reflections in a city = wrong; water = dark mirror slab |

Evidence for D1: R3F canvas docs — "`flat` | Use `THREE.NoToneMapping` instead of
`THREE.ACESFilmicToneMapping`" (github.com/pmndrs/react-three-fiber docs/API/canvas.mdx).
Without tone mapping, HDR values >1 hard-clip (iodiot.github.io three.js tutorial pt.3;
zachsimms.com lights/shadows). This single prop explains the washed beige stills.

## 2. What makes low-poly premium vs toy (evidence)

- **Palette discipline.** "A palette of 5–7 colours, and stay inside it… Every material,
  light, fog and UI colour comes from the palette" (partii.games shaders-and-the-look).
  Alto's Odyssey: "a small set of soft colours that shift with time of day… a handful of
  colours and a gradient sky carry the whole feeling… one bright colour in the wrong place
  breaks the calm" (hertiv.com low-poly trends). Monument Valley: flat colour, one dominant
  hue per level, every frame a poster (same source; dwigy art-first-studios research).
- **Light/fog/sky are one decision.** "The fog colour **is** the sky's horizon colour, so the
  world melts into it. One strong key light plus a hemisphere fill. Warm light means cool
  shadows" (partii.games). Firewatch: "atmosphere comes from light and fog, not polygon
  count" (hertiv.com).
- **Depth by value layers, not detail.** Foreground full saturation -> mid desaturated ->
  background shifted toward sky colour (skilldb low-poly concept art); Alto: "layered
  silhouettes that get paler with distance, a tiny figure in a vast landscape" (benchclub
  art-direction brief). Vi3W: "value contrast to separate foreground from background;
  consistent facet size; assets disagreeing on detail level = unfinished".
- **Grounding.** "Ambient occlusion grounds objects where they touch" (vi3w.in); baked AO
  "darkens crevices and joints, so the model instantly looks grounded and 3D… replacement
  for expensive screen-space AO" (waitheregames.com). Blob/contact shadow under everything
  that stands on the ground (partii.games).
- **Silhouette + scale contrast.** Strong readable silhouettes first (vi3w.in); simplification
  gradient near->far (skilldb). Toy = everything one size, centred, evenly lit, evenly spaced.
- **Simple shapes lit well beat detailed shapes lit badly** (arcadegnt.com procedural art):
  "a plain grey box under a warm sunset, with soft fog behind it and a glowing edge, looks
  like a design choice; a detailed model under flat white light on an empty background looks
  like a prototype." That sentence is v4 exactly.
- **Consistent shading language.** Either flat-shaded facets everywhere or smooth PBR
  everywhere; mixing Mint textured-smooth pines + flat vertex terrain + clearcoat car +
  capsule snow = three styles in one frame (vi3w.in: "facets smoothed by accident").

## 3. Ranked fixes (impact / effort), exact values

Effort: S = <1 h, M = half day, L = 1–2 days. Cost = swangle frame-time effect.

### R1. Turn tone mapping actually on + exposure discipline — Impact ★★★★★ / S / free
- Remove `flat` from `<ThreeCanvas>`. Keep `gl={{preserveDrawingBuffer:true, antialias:true}}`.
- `renderer.toneMapping = THREE.ACESFilmicToneMapping` (R3F default once `flat` gone) OR
  test `THREE.AgXToneMapping`: ACES = punchy, shifts bright orange->yellow; AgX = hue-stable
  pastels, flatter (zachsimms; mint.gg lighting guide). For golden-hour snow + olive paint,
  start **ACES, exposure 1.0** (not 1.05), A/B AgX exposure 1.15 on one still.
- `outputColorSpace = SRGBColorSpace` (R3F default; verify, don't set `linear`).
- Rebalance after R1 (values assume ACES 1.0): sun intensity **3.2** (was 4.0), hemi **0.35**,
  fill **0.15**, `environmentIntensity` **0.35** golden / 0.5 day. Exposure range sane 0.8–1.3.
- QC: <1% pixels at 255 in snow areas; sky gradient visible; paint hue unchanged vs swatch.

### R2. Gradient sky + sun glow, fog = horizon — ★★★★★ / S–M / ~free
Replace solid `<color background>` with a big inverted sphere (radius 300, BackSide,
`fog:false`, depthWrite false, renderOrder -10) + 3-stop gradient shader, OR drei `<Sky>`
(Preetham). Gradient shader is more art-directable for stylised and cheaper to match palette:
- Golden stops: zenith `#7f9fc4` -> mid `#e8b07e` (at y≈0.18) -> horizon `#ffd9a3` (y≈0.02)
  -> below-horizon `#e8c9a0`. Sun glow term: `pow(max(dot(dir,sunDir),0), 24)*0.55` warm
  `#ffb066` + disc `pow(...,350)*1.2`. Dither ±1/255 to kill banding (or ffmpeg grain R6).
- Fog colour = horizon `#f2c894` exactly; fog linear **near 28, far 95** (was 36/115) so
  far ridge (z 34–60) melts in layers. River fog `#e6d3ac` 30/100; city `#d9a878` 24/85.
- If drei Sky instead: `turbidity 6, rayleigh 2.2, mieCoefficient 0.008, mieDirectionalG 0.85,
  sunPosition = sun dir * 100`, exposure ~0.6 — but its horizon won't match fog exactly;
  gradient dome preferred for this style. (Sky params: angularthree drei-Sky port docs;
  three.js webgl_shaders_sky example.)
- Also set `scene.backgroundIntensity/Blurriness` only if HDRI-as-background route chosen (R4).

### R3. One-key lighting rig with cool shadows + rim — ★★★★★ / S / free
Golden preset (replace current conf):
- Sun: elevation **10–13°**, azimuth side-back (camera sees lit side + rim edge, not flat
  front): position relative to lead actor `[-16, 3.6, 7]` normalized * 30, colour `#ffb066`,
  intensity **3.2**, castShadow.
- Hemisphere: sky `#8fb0d8` (cool), ground `#d8c4a8` (warm bounce), intensity **0.35**.
  Warm key + cool shadow fill is the golden-hour signature (partii.games).
- Rim/back directional (no shadow): from `[10, 6, 16]`, colour `#ffd2a0`, intensity **0.7** —
  separates SUV/pines from bg. Delete current cool fill 0.22 from camera side (flattens).
- Dawn: sun `#ffc490` 2.6 elev 14°, hemi 0.45. Dusk: sun `#ff8f52` 2.4 elev 7°, hemi
  `#7d84b8/#c9a184` 0.3, rim 0.9. Day: sun `#fff1dd` 3.0 elev 42°, hemi 0.55.
  Night: moon `#a9c2e8` 0.8, hemi 0.18, practicals carry (R12).
- Keep total shadow-casting lights = **1**. Point lights: no shadow, max 4 visible (R12).

### R4. HDRI balance: environment only, matched rotation, lower weight — ★★★★ / S / free
- Keep snowy-hillside as `scene.environment` only (not background — gradient dome is the sky).
- `environmentIntensity`: golden **0.35**, dawn 0.4, day 0.55, dusk 0.25, night 0.12.
  Current flat 0.55 for every preset + hemi + fill = triple ambient = washed.
- `scene.environmentRotation.y`: rotate so HDRI bright area aligns with sun azimuth
  (try `Math.PI * 0.75`, verify on still: clearcoat highlight should sit on sun side).
- Per-material `envMapIntensity`: paint 1.1, glass 1.4, steel 1.0, rubber 0.3, terrain 0.35,
  trees 0.4, buildings 0.5. (IBL is "usually the single biggest realism upgrade" —
  zachsimms — but only when it agrees with the visible sky.)
- City/river: same HDRI is wrong-season; either accept at 0.2–0.3 as generic sky bounce or
  fetch one Poly Haven golden/dusk HDRI 1k–2k CC0 (free; verify slug/size via API first,
  per ASSET_RESEARCH §4). 1k is enough for environment (cosmiclearn: rough materials blur it).

### R5. Shadows that ground: tighter frustum, bigger map, contact blob — ★★★★★ / S–M / small cost
- Shadow camera follows lead actor (snap to 1 m grid to avoid swimming): left/right/top/bottom
  **±14 m** (was ±18 static at origin — actor drives to z=13, leaving the good texels behind),
  near 1, far 60. Map **2048** (2048/28 m = 73 texels/m vs current 28). Cost: one extra
  depth pass of casters only; on swangle keep casters = SUV + near trees + cabins.
- three r187: `PCFSoftShadowMap` removed/deprecated r182+, falls back to PCF with warning;
  use `shadows="percentage"` (PCF) + `shadow.radius 3`, `bias -0.0002`, `normalBias 0.03`
  (zachsimms; R3F canvas docs). VSM (`shadows="variance"`, radius 6, blurSamples 12) = softer
  but light-bleed + all casters must also receive; test only if PCF edges still harsh.
- Scatter near band castShadow=true (R8), far band false.
- **Contact blob** under SUV/boat/cabins: radial-gradient dark ellipse plane (reuse
  softDotTexture, black, opacity 0.38, scale 3.4x1.9 m at y 0.015, depthWrite false).
  This alone kills "floating toy" even where shadow map is soft. Same under each near pine
  (opacity 0.3, r = canopy*0.55) if instanced shadows off.

### R6. Post: do grade/grain/vignette in ffmpeg, bloom/DOF in-engine only if proven — ★★★★★ / M / negative cost
Swangle reality: benchmark (Remotion 4 + three 0.187, 1080x1920) software GL: basic 3D
~97 ms/f, +shadows 154, bloom 251, DOF 465, N8AO 518, all-FX 750 ms/f (dev.to benchmark,
M3 swangle; this VM likely slower). Full post in-engine can 3–7x render time. Also one
secondary report claims `@react-three/postprocessing` renders black under Remotion's
per-frame advance unless composer is built manually in useMemo + useFrame(…,1)
(sokolinski motion-design notes) — UNVERIFIED here, must still-test before committing.
- **ffmpeg finishing pass (recommended default, CPU-cheap, deterministic):**
  ```
  -vf "curves=m='0/0.03 0.25/0.23 0.5/0.5 0.75/0.77 1/0.97',\
       eq=saturation=1.07:contrast=1.04:gamma=0.99,\
       colorbalance=rs=-0.04:bs=0.05:rh=0.05:bh=-0.04,\
       vignette=PI/5.2,noise=alls=5:allf=t+u,format=yuv420p"
  -c:v libx264 -crf 17 -preset slow
  ```
  (Split-tone cool shadows/warm highlights; grain 4–8 = film, >8 = noise; vignette PI/5
  gentle — domer.io ffmpeg cinematic guide.) Halation/glow fake: split, threshold brights
  `colorlevels` 0.80–0.92, `gblur=sigma=14`, tint warm, screen-blend 0.35 (recharm 35mm
  recipe) — gives bloom feel at ffmpeg cost. Apply AFTER captions? No: grade video layer
  before caption burn-in, or captions get grain/vignette too — decide once, document.
- **In-engine option (only with still-test + timing gate):** manual `postprocessing`
  EffectComposer, `multisampling=0` + `<SMAA/>` (SMAA needs Suspense; disable MSAA with it),
  Bloom `mipmapBlur intensity 0.55 luminanceThreshold 1.0 luminanceSmoothing 0.2` (only
  emissive>1 + toneMapped=false glows — cabin windows, streetlights, sun disc), Vignette
  `offset 0.28 darkness 0.55`, Noise `opacity 0.035`, HueSaturation `saturation 0.06`,
  ToneMapping ACES last. (pmndrs postprocessing docs; svilenkovic cost table: vignette/
  noise/grade merged 1 pass = very low, mipmap bloom medium, DOF/N8AO high.)
- **DOF: skip in-engine.** Fake depth = fog layers (R2) + darker foreground silhouettes (R8)
  + vignette. If a hero still needs DOF: `DepthOfField worldFocusDistance=<cam->SUV m>
  worldFocusRange 6 bokehScale 2.5` — expect ~5x frame cost on swangle; stills only.
- **AA:** canvas `antialias:true` works only without composer. With composer use SMAA or
  multisampling 2 (not 4/8 on swangle). Best AA per rupee: render `--scale=1.5` then
  ffmpeg lanczos downscale to 1080x1920 = 2.25x pixels, only if frame budget allows;
  SMAA is the cheap default. Never both MSAA+SMAA.

### R7. Palette: 6 colours, golden hour, value-layered — ★★★★★ / S / free
Lock per-environment palette; every hex in code must come from it (lint by grep):
- **Mountain golden:** sky zenith `#7f9fc4`, horizon/fog `#f2c894`, sun `#ffb066`,
  snow lit `#f7ead8`, snow shadow `#a8b8d4` (cool!), rock `#5d6b7d`, pine `#2e4a3e`,
  pine snow `#e9eef2`, road packed `#cdbfae`, track `#a08b74`, paint accent `#7a3b2e`
  (warm rust, complementary to cool snow — replaces muddy olive #4a5d3a) or deep teal
  `#1f4d4a`. One accent only; captions keyword yellow stays UI, not scene.
- **River dawn:** zenith `#8fb4cc`, horizon `#f4d9ae`, water deep `#2c5566`, water sky-reflect
  `#c8d8dc`, bank `#5c7350`, far hill `#7d94a4`, boat paint `#8a4a34`.
- **City dusk:** zenith `#4a5a86`, horizon `#e8a878`, asphalt `#3a3f46`, building lit `#c9a184`,
  building shadow `#5d6474`, window emissive `#ffc46b`, streetlight `#ffd9a0`, paint `#33506e` (keep).
- Rules: shadows always cool-shifted (never grey/black), saturation budget: bg 20–35%,
  mid 35–50%, hero accent 55–70%; value steps fg/mid/bg at least 12% apart (squint test).

### R8. Vegetation/terrain density + layers + real scale — ★★★★★ / M–L / tri-neutral if instanced
Current: 9 Mint pines ≈180k tris. Target: **more trees, fewer tris.**
- Hero band |x| 5.5–11, z -6..44: 10–14 Mint pines, scale **3.2–5.2** (6–10 m), castShadow,
  y = heightAt(x,z)-0.15 (sample terrain! kill yBase 0.9), rotY random, non-uniform scale
  (sx 0.9–1.1, sy 0.95–1.25) + tint variation ±8% hue/value so clones stop reading as clones.
- Mid/far forest: Kenney pine (12.5 KB, low tris) via **InstancedMesh** 220–380 instances,
  |x| 9–42, z -10..58, scale 2.6–5.5 (height 7–15 m at Kenney base ~2.7 m — verify GLB
  bounds first), `setColorAt` tint lerp `#2e4a3e`->`#6d8a94` by distance (aerial perspective
  baked into instance colour), castShadow=false, receiveShadow=true. One draw call
  (InstancedMesh: thousands in 1 call, per-instance matrix+colour — readmefeed/agskills).
  Poisson-ish spacing min 2.2 m, density falls with |x|; clumps of 3–7, not uniform grid.
- Foreground frame: 2–4 dark silhouettes |x| 4.6–6.5 at z near camera path edges, scale
  large, colour `#24382f` — creates parallax layer; keep out of actor sightline (test stills
  at 0/25/50/75/100% progress). This replaces the |x|>=15 banishment that emptied the frame.
- Terrain: segments **128x128** over 110x120 (0.9 m facets; 32k tris, cheap), height amp up:
  far ridge +13 -> **+20**, mid hills x1.35; add 2 ridge silhouette layers (big low-poly
  ridge meshes at z 55/80, flat colours `#8ba3bc` / `#b9c6d4`, fog does the rest).
  Vertex colour: add noise breakup ±5% value + slope rock threshold up 0.86->0.80, snowline
  noise. Load snow_02 maps: map repeat 28, normalMap repeat 28 normalScale 0.35,
  roughnessMap, anisotropy 4, colourSpace SRGB for diffuse only — but multiply map by vertex
  colour (vertexColors + map both apply) and keep map contrast low or it fights stylised.
  A/B still: textured vs flat; stylised may win flat + noise breakup only.
- Road: width 3.6 -> **4.4 m**, edge berms replace capsule sausages: long low boxes/prisms
  with noise-displaced top vertices, snow-shadow colour `#c4cfdd`, or delete berms and use
  darker track pair + centre snow strip. Tracks: width 0.5, colour `#a08b74`, roughness 0.7
  (packed = slight sheen), plus dashed centre only in city.
- Rocks/bushes: 40–80 instanced icosahedron rocks (detail 0, flatShading, scale 0.3–1.6,
  rock palette) + snow caps via vertex colour top verts. Cheap set dressing, kills emptiness.

### R9. Scale + composition for 9:16 — ★★★★ / S–M / free
- SUV scale 0.58 -> **0.86** (4.5 m long, 1.74 m tall, 2.13 m wide — real SUV) and road 4.4 m
  (R8) so proportions agree; boat scale verify vs water width 7.5 -> widen river to 10 m;
  apartments: height target 14–22 m (scale from measured bounds, yBase = height/2 sampled,
  not fixed 7.1/6.2), set back |x| 13–26 with sidewalk trees/lamps as mid layer.
- Camera: fov **46–50** vertical (9:16 still narrow), distance x0.82 of current presets,
  lookAt y 1.1, horizon placed at 62–68% frame height (rule-of-thirds, less sky void),
  subject centre-y ~55%. Add slow push-in within each shot (dist x1.0->x0.92) + lateral
  drift 0.6 m — motion parallax sells depth more than any post effect. Keep vehicle
  40–60% frame width, never cropped (existing rule stands).
- Foreground/mid/background in EVERY shot (checklist on stills): fg silhouette or berm edge,
  hero + road, tree/cabin mid, ridge + gradient sky bg. Empty quadrant = fail.

### R10. Materials PBR table (replace ad-hoc) — ★★★★ / S / free
| Surface | Type | Colour | Rough | Metal | envInt | Extra |
|---|---|---|---|---|---|---|
| Car paint | Physical | palette accent | 0.42 | 0.0 | 1.1 | clearcoat 0.9, ccRough 0.12 (dielectric paint; metalness 0.9 recipes read wrong) |
| Glass | Physical | `#18242e` | 0.06 | 0.0 | 1.4 | clearcoat 1; NO transmission (swangle cost), opacity 1 |
| Tyre/rubber | Standard | `#17181a` | 0.92 | 0 | 0.3 | — |
| Steel rim | Standard | `#9aa4ac` | 0.38 | 0.9 | 1.0 | needs env or goes black |
| Black trim | Standard | `#23262a` | 0.7 | 0.1 | 0.5 | — |
| Snow terrain | Standard | vertex | 0.88 | 0 | 0.35 | sheen 0.3 sheenColour `#cfe0f2` (Physical) = sparkle-ish rim; map optional R8 |
| Packed road | Standard | `#cdbfae` | 0.72 | 0 | 0.45 | tracks rough 0.6 |
| Pine foliage | Standard | tinted | 0.95 | 0 | 0.4 | flatShading false (Mint smooth) — pick one language |
| Rock | Standard | `#5d6b7d` | 0.95 | 0 | 0.3 | flatShading true |
| Water | Physical | `#2c5566` | 0.08 | 0 | 1.3 | clearcoat 0.6; normalMap scrolling (procedural noise canvas, offset by t) or vertex ripple; opacity 0.94 |
| Asphalt | Standard | `#3a3f46` | 0.94 | 0 | 0.3 | dashes rough 0.8 |
| Cabin wood | Standard | `#6e4a2f` | 0.9 | 0 | 0.35 | windows emissive `#ffb84d` intensity 2.2 toneMapped false (bloom/halation bait) |
(Recipes cross-checked: agskills shader-cookbook PBR table — paint metalness 0 + clearcoat,
rubber rough 0.92/env 0.35, fake glass over transmission for repeats.)
- Roughness variation: multiply a tiling noise canvas texture as roughnessMap on terrain/road/
  paint (repeat 6–30, contrast ±0.15) — uniform roughness is the plastic tell.
- Mint textured assets (pine/boat/apartment): keep their maps, but set envMapIntensity 0.4–0.6
  and material colour tint toward palette (multiply 0.92–1.0 warm/cool) so they join the palette.

### R11. Atmosphere extras (cheap, high feel) — ★★★ / S–M
- Snow particles: count 1500 ok; size 0.085 -> two layers (near 300 @0.11 opacity .95,
  far 1200 @0.05 opacity .6), drift x by wind -0.4 m/s + sway; depthWrite false already.
- Light shafts/dust: skip volumetrics; fake with 2–3 additive gradient planes from sun side
  opacity 0.05–0.09 only in hero shot — test, delete if visible as planes.
- Birds/distant smoke: 5–9 tiny dark "v" sprites drifting at z 40–60, chimney smoke = 12
  soft sprites rising+expanding opacity 0.18. Motion in bg = alive, near-free.
- Water sparkle: 40 streak planes exist; make them additive, opacity by sin(t*3+i), colour
  `#ffe2b0` at dawn (sun glitter path aligned under sun azimuth).

### R12. City/river specific — ★★★ / S–M
- City: 8 pointLights -> 4 nearest-to-actor (others emissive only), intensity 14 distance 12
  decay 2 (physical falloff: intensity ~ candela, 6 was dim), colour `#ffd9a0`; window
  emissive planes on buildings (instanced, 30% lit, intensity 1.8–2.6 variation) — buildings
  currently unlit slabs; add sidewalk instanced trees (Kenney, tinted dark) + parked Mint SUV
  silhouettes x2 (static wheels fine parked) for scale.
- River: banks = terrain vertex colour wet band (dark `#4a5a4c` near waterline), reeds =
  instanced crossed planes 150, boat wake = 2 fading foam strips + bow spray points;
  reflection fake: mirrored boat silhouette plane opacity 0.18 under hull (cheap, no reflector).

### R13. Anti-patterns / do NOT do
- No transmission glass, no Reflector water, no N8AO/SSAO, no DOF, no MSAA 4/8, no
  shadow-casting point/spot lights on swangle (cube = 6 passes).
- No new saturated props; no pure white `#ffffff` snow or pure black shadows; no grey
  `#808080` anything (always warm/cool tinted).
- No uniform scatter, no identical scale/rotation clones, no floating yBase guesses —
  sample heightAt everywhere.
- No `flat`, no `linear`, no solid background, no fog colour != horizon.
- Don't chase photoreal: commit stylised — palette + light + layers. Mixed realism
  (textured Mint + flat terrain) must be unified by palette tint + fog + grade.

## 4. Swangle budget (1080x1920, per frame, planning numbers)
- Tri budget total visible: **<= 260k** (SUV 22k + hero pines 12x20k=240k already busts it ->
  hero pines 8 max OR decimate Mint pine to ~8k tris in Blender/gltf-transform free, then
  14 hero + instanced Kenney far). Decimation is the unlock for density.
- Draw calls: <= 120 (instancing for forest/rocks/reeds/windows; clones only hero band).
- Lights: 1 shadow dir + 1 rim dir + 1 hemi + env; point <=4 no shadow.
- Post in-engine: SMAA+bloom+vignette+noise ≈ +80–160% frame time (benchmark-scaled);
  ffmpeg grade ≈ +seconds total. Default ffmpeg; in-engine only if still-test passes and
  10 s render stays within agreed minutes (measure 30 frames, extrapolate, report).
- Render settings: `--gl=swangle --concurrency=1` (config) or 2 if RAM allows, PNG frames,
  crf 17 final. Concurrency >2 on software GL thrashes CPU (benchmark: swangle saturates cores).

## 5. Proof protocol for the build that follows (not this task)
1. One mountain still frame 150 before/after each of R1, R2+R3, R5, R7 (4 stills) — isolate wins.
2. Palette grep: no hex outside palette table. Squint/greyscale check: fg/mid/bg value steps.
3. Stills at progress 0/0.25/0.5/0.75/1.0 all 3 stories: fg/mid/bg present, no crop, no void quadrant.
4. Timing: 30-frame swangle render ms/frame before/after; tri + draw-call count from renderer.info.
5. Only then 10 s renders + ffmpeg grade; QC clipped-highlight % and blank-frame scan as before.

## Sources
- R3F canvas docs (flat/NoToneMapping, shadows): https://github.com/pmndrs/react-three-fiber/blob/HEAD/docs/API/canvas.mdx
- Tone mapping/shadows r18x: https://www.zachsimms.com/typescript/three-js/lights-shadows/ ; https://iodiot.github.io/3d-tutorial/part-3-models-shadows-environment/
- Low-poly premium principles: https://www.partii.games/docs/build/shaders-and-look ; https://vi3w.in/guides/low-poly-game-art-style ; https://arcadegnt.com/articles/procedural-art ; https://www.hertiv.com/blog/low-poly-game-art-trends ; https://skilldb.dev/skills/concept-art-styles/concept-art-low-poly-stylized-3d
- AO grounding: https://www.waitheregames.com/game-dev-wisdom/blender-model-in-unity
- HDRI/environmentIntensity: https://www.cosmiclearn.com/threejs/environment-maps.php ; https://paprika3d.com/docs/guides/threejs-hdri-environment
- Sky params: https://angularthree.org/reference/soba/staging/sky/ ; https://github.com/mrdoob/three.js/blob/master/examples/webgl_shaders_sky.html
- Post chain/SMAA/bloom threshold/costs: https://docsearch.algolia.com/mcp/docs/repo/pmndrs/react-postprocessing ; https://svilenkovic.com/3d/r3f-postprocessing
- Remotion swangle benchmark + gl options: http://dev.to/zaferavci1/benchmarking-remotion-4-threejs-headless-rendering-ubuntu-linux-vulkanegl-vs-apple-m3-2g8 ; https://www.remotion.dev/docs/gl-options ; Remotion+postprocessing caution (UNVERIFIED): https://sokolinski.com/skille/en/s/motion-design-replication-af51ff
- ffmpeg grade/grain/vignette/halation: https://domer.io/blog/ffmpeg-cinematic-effects-fast-video-clips ; https://www.recharm.com/effects/35mm-film-look
- Instancing: https://readmefeed.com/articles/instancedmesh-in-three-js-batching-thousands-of-identical-objects-e755764d ; https://www.agskills.dev/PlayableIntelligence/game-creator/threejs-perf?file=instancing-static.md
- PBR recipes: https://www.agskills.dev/majidmanzarpour/threejs-game-skills/threejs-aaa-graphics-builder?file=references%2Fshader-cookbook.md ; https://docs.mint.gg/guides/threejs-lighting-shadows-pbr-environment-maps-and-postprocessing-guide
- Local: research/RESEARCH_REPORT.md, research/ASSET_RESEARCH.md, src/* (values cited inline), out/mountain-150.png, out/gate-still-final.png
