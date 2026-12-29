# TOWN 10 Upgrades — V28 Implementation Plan (read-only audit, 2026-12-29)

Scope: Navya ke 10 town upgrades ko current code par map karna. Free only,
Muse VIDEO banned, token-optimized. **Warning: v27 sibling agent abhi
`Environments.tsx` edit kar raha hai** (snow normal/rough wiring, canvas
256→512, anisotropy 16, facade/ghat 512×1024 already dikhe) — line numbers
shift honge, function names anchor rakho. V28 shuru karne se pehle v27 ka
final diff dekh kar duplicate kaam hatao. Narration/different-story is plan
ke bahar hai (v27 loop me hai).

Stack verified: three 0.187, @react-three/fiber 9, drei 10,
@react-three/postprocessing 3 (N8AO export maujud), Remotion, 1080×1920@30,
`dpr={1}`, `shadows="percentage"`, EffectComposer `multisampling={0}` +
Bloom/HueSat/Contrast/Vignette/ACES/SMAA (`src/core/StoryScene.tsx` Scene3D).

## Current state (verified grep, 2026-12-29)

| # | Upgrade | State | Evidence |
|---|---------|-------|----------|
| 1 | Bevels/chamfers | Aadha | Actors `RBox` (RoundedBox radius≤0.14, smoothness 4), Character `Box` RoundedBox; Environments me **0 RoundedBox, 38 raw boxGeometry** |
| 2 | Modular parts | Aadha | Shopfronts (board/awning/shutters/planters), parapet+tank, MetroLine, TrafficSignal; FacadeBuildings/GhatSkyline = 1 box + painted texture |
| 3 | Procedural textures | Aadha | `noiseTexture/pavementTexture/waterTexture/facadeTextures/ghatTextures` (Environments top + ~1856), `plankTexture` (Actors ~758); **city asphalt = snow wala noiseTexture tinted** (Road `map=noiseTexture([3,40])`), sidewalk/shop wall plain color |
| 4 | Roughness variation | Aadha | Sirf snow `roughnessMap` (useSnowPbr); baaki sab scalar roughness; paint clearcoat hai (Actors paintMat) |
| 5 | Normal/bump | Missing (snow chhod) | normalMap sirf Terrain/Road snowPbr branch; bumpMap/aoMap/onBeforeCompile poore src me **zero** |
| 6 | Street props | Already | CityForeground, StreetLight (+point light budget), TrafficSignal ×2, Puddles, planters, MetroLine |
| 7 | Ambient occlusion | **Bilkul nahi** | No aoMap, no SSAO/N8AO; sirf ContactBlob soft disc + DriftShadows fake |
| 8 | Soft shadows | Already | LightingRig: 1536 map, ±14 m follow-lead snapped, radius 3, bias/normalBias tuned |
| 9 | Weathering/decals | **Bilkul nahi** | Sirf canvas blotches; koi stain/crack/rust/dust layer nahi |
| 10 | Atmospheric depth | Already | fog = horizon colour (LIGHTING presets), SkyDome shader, FogBanks, Ridge layers, bloom+vignette |

Sharpness baseline: v27 ne canvas 512 + anisotropy 16 + facade 512×1024 kar
diya. Bachi hui softness ke karan: dpr 1 par SMAA-only AA, texture repeat
density (pavement repeat 64/120 m), aur normal detail ki kami (flat light =
soft padhta hai). Isiliye P0 = PBR maps, resolution badhana last option.

## Shared foundation (pehle ye, phir sab sasta)

`Environments.tsx` top par ek helper, `canvasTexture` ke paas:

```ts
// Height canvas -> {map?, normalMap, roughnessMap} ek hi draw se.
// CRITICAL: canvasTexture() colorSpace=SRGB set karta hai — normal/rough
// ke liye linear (NoColorSpace) chahiye, warna lighting galat padhegi.
// canvasTexture me `srgb=true` param jodo; data maps srgb=false.
const pbrFromHeight = (drawHeight, repeat, opts) => {
  // 1) height canvas (grayscale) draw karo
  // 2) Sobel se normal canvas banao (wrap-aware sampling, tileable)
  // 3) roughness canvas = height/blotch ka inverted+remapped version
  //    (roughnessMap green channel padhta hai; grayscale chalega)
  // 4) teeno CanvasTexture, anisotropy 16, RepeatWrapping
}
```

- Ek height draw se 3 maps = token/code kam, alignment perfect.
- AO alag map ki jagah **diffuse canvas me bake** karo (neeche gradient,
  khidki ke neeche shadow, joint darkening) — zero runtime cost. Asli
  `aoMap` chahiye to `tex.channel = 0` set karo taaki uv0 reuse ho
  (default channel uv1 mangta hai jo in geometries par hai hi nahi).
- `onBeforeCompile` sirf ek jagah justify hota hai: vehicle dust (neeche
  #9). Baaki sab texture maps se — shader patch har material program
  alag compile karta hai, swangle par risk/benefit kharab.

## Per-upgrade exact changes

### 1. Bevels — Environments me RoundedBox lao (drei already dep hai)
- Import `RoundedBox` (Actors/Character jaisa). Sirf **near-camera hero
  props**: CityForeground bollard/crate/barrier blocks, Shopfronts
  board+awning edge, FacadeBuildings parapet slab, GhatSteps step nosing
  (sirf front row), Cabin walls/roof, City sidewalk curb (lambi box —
  radius 0.03, smoothness 2).
- Radius 0.02–0.06, smoothness 2–3 (Actors ka 4 env ke liye mehenga).
- Far/instanced (PineForest, Rocks, DryGrass, GlbScatter) bilkul mat chhuo.
- Risk: RoundedBox har size par alag geometry; ~40 props = theek, 400 = nahi.

### 2. Modular facade parts — texture-painted ko asli geometry banao
- `FacadeBuildings`: per building balcony slab + AC unit + cornice band +
  ground-floor plinth. Draw calls bachane ke liye `mergeGeometries`
  (already imported hai) se **per-side ek merged mesh** (sab buildings ke
  parts ek geometry, ek material) ya InstancedMesh. Alag-alag mesh = +100
  draw call, mat karo.
- `GhatSkyline`: chhatri/shikhara already modular; cornice + balcony rail
  ko merged geometry me badlo jahan camera paas hai.
- `Shopfronts`: already modular; sirf perpendicular hanging sign + shutter
  slat normal map (#5) jodo.
- Camera corridor rule yaad rakho: |x|≤~10.5 side-tracking camera path hai
  (planters wala v15/v16 fault) — naye parts facade line par hi rakho.

### 3. Procedural textures — missing surfaces
- **Asphalt (sabse bada gap)**: naya `asphaltTexture` — dark base, fine
  aggregate speckle, tar patch rectangles, crack lines. `Road` me `wet`
  branch ke liye alag map prop; abhi city road snow-noise tinted hai,
  isiliye "texture perfect nahi" padhta hai.
- **Concrete**: City sidewalk curb + ground plane edge ke liye
  `concreteTexture` (pavement se alag: expansion joints lambi direction me).
- **Shop wall / plaster**: Shopfronts wall plain color hai — plaster
  blotch + halki vertical streak wala map.
- **Stone**: GhatSteps `stoneMap=noiseTexture([6,40])` reuse hai — asli
  stone block courses wala map (horizontal band + offset vertical joint).
- Repeat density audit: har map ka texel/m roughly barabar rakho
  (~512px per 2–4 m near camera); pavement 64 repeat/120 m = 1.9 m/tile theek.

### 4. Roughness variation — pbrFromHeight se free me
- Asphalt: patchy wet (dark = low rough 0.25, dry = 0.7) — Puddles ke saath
  milega, lamp reflection streak padhega. Road wet branch roughness scalar
  0.45 hata kar map + roughness=1.
- Pavement: slab centre polished (low), joint rough (high).
- Facade: roughness canvas facade draw ke saath banao — khidki glass dark
  (0.15), deewar 0.9, AC/balcony beech. Ek material me glass chamkega.
- Actors: tyre sidewall vs tread, boat planks (wet waterline low rough),
  jeep/car paint par halka roughness noise (clearcoat ke neeche).
- Character: skin/cloth scalar hi rakho — close-up face par map risk zyada,
  fayda kam. Sirf kapde par bahut halka bump (#5) optional.

### 5. Normal/bump — snow ke aage badhao
- Normal (pbrFromHeight Sobel): asphalt, pavement, facade (khidki recess +
  pier), ghat stone, ghat steps, boat planks.
- Bump (sasta, derivative-based, `bumpScale` chhota): shutter slats,
  shop plaster, cabin wood, tyre tread area, character cloth.
- normalScale 0.35–0.7 se shuru; zyada = plastic/crunchy, Navya ko sharp
  chahiye lekin cartoon-simple nahi. Still par judge karo.
- Terrain river branch (snowPbr=false) ko bhi normal do — bank/mud detail.

### 6. Street props — already strong, sirf gap bharo
- Missing pehchan wale: overhead wires (catenary line segments, 2–3 spans),
  manhole + drain grate (decal #9 se sasta), parked scooter/bicycle
  silhouette (merged low-poly, facade line par), dustbin, poster wall,
  chai-stall crates. Har prop merged/instanced, castShadow sirf near wale.
- Budget: +≤15 draw calls total. Point lights bilkul nahi badhane
  (StreetLight ka nearest-only rule bana rahe).

### 7. AO — teen tier, saste se mehenga
1. **Baked-in-canvas (P0, zero cost)**: facade/ghat canvas me building base
   gradient dark, khidki sill ke neeche soft shadow, floor band ke neeche
   line; pavement joint darkening (already hai, gehra karo); shopfront
   awning ke neeche wall gradient.
2. **Vertex AO (P1)**: Terrain vertexColors me valley/crevice darkening
   (heightAt slope se already rockW hai — usi me AO term jodo); merged
   facade parts ke neeche ContactBlob-style gradient plane.
3. **N8AO post (P2, test-first)**: `@react-three/postprocessing` me N8AO
   maujud hai. StoryScene EffectComposer me Bloom se pehle, `halfRes`,
   quality low/medium, aoRadius chhota. **Risk: full-frame pass swangle
   par sabse mehenga item hoga** — pehle 1 still ka frame-time measure,
   >25% slow to drop, tier 1+2 hi kaafi hai. SSAO (three examples) N8AO
   se kharab+mehenga, mat use karo.

### 8. Soft shadows — tune, rebuild nahi
- Current: `shadows="percentage"` (PCF), radius 3 kaam karta hai.
  `shadows="soft"` = PCFSoft — radius ignore hota hai, edge quality alag.
  Dono ka 1-1 still compare karo, jo sharp+soft lage rakho. VSM mat lao
  (light bleed + sab casters ko receiveShadow chahiye, acne/bleed risk).
- Shadow map 1536→2048 = 1.78× texels; sirf tab jab frame-time headroom
  ho. ±14 m frustum chhota karna (lead-follow already hai) free sharpness hai.
- ContactBlob opacity/scale hero actors ke neeche bana rahe — AO ka sasta
  saathi hai.

### 9. Weathering/decals — bilkul missing, bada visual fayda
- **Bake into canvas (pehle)**: facade par khidki ke neeche rain streaks,
  base par splash-dark band, kuch khidkiyon par AC drip stain; ghat par
  paani ki line + algae tint; asphalt par oil stain + tar crack + patch.
- **Decal planes (dusra)**: transparent canvas-alpha planes,
  `polygonOffset polygonOffsetFactor={-1}`, `depthWrite={false}`,
  renderOrder 1–2: road manhole/drain/paint-worn marking, pavement gum/
  stain spots, shop shutter rust streak, poster. Z-fighting se bachne ke
  liye surface se 0.01–0.02 m upar.
- **Vehicle dust**: Actors paintMat par ek `onBeforeCompile` — world/local
  Y ke hisaab se neeche dust colour mix + roughness badhao. Ye ekmatra
  justified shader patch hai; customProgramCacheKey set karo taaki program
  share ho. Boat: waterline algae band decal plane hull par.
- Weathering halka rakho — zyada = ganda/cheap, Navya ka bar polished 2.5D hai.

### 10. Atmospheric depth — already hai, polish only
- Fog near/far presets theek hain; city ke liye halki dust-haze: FogBanks
  ko city me reuse (warm tint, y=1.2, bahut kam opacity) — depth layers badhenge.
- Height fog onBeforeCompile se mumkin hai lekin har material patch =
  program explosion; **mat karo**, FogBanks planes wahi kaam saste me karte hain.
- DepthOfField bilkul nahi — sharpness complaint ke ulta hai + mehenga.
- Far buildings ka fog me ghulna already hota hai; GlbScatter apartment
  tint fog colour ke paas rakho taaki pop na kare.

## Sharpness (Navya complaint) — alag se
1. PBR normal detail (upar) = perceived sharpness ka sabse sasta source.
2. Finishing grade me ffmpeg `unsharp` halka (CI grade already chalta hai)
   — render cost zero.
3. Render scale 1.25× + downscale = +56% pixels; sirf still timing test ke
   baad, aur sirf agar baaki sab ke baad bhi soft lage. dpr badhana Remotion
   me wahi baat hai — mat karo bina measure kiye.
4. Bloom radius v27 ne kam kiya; threshold 1 bana rahe taaki kinare na ghulein.

## Priority order (v28 loop ke liye)

- **P0** (ek version): `pbrFromHeight` helper + asphalt/pavement/facade
  normal+rough+baked-AO/weathering-in-canvas. Texture+sharpness+AO+
  weathering chaaron complaint ek saath hit.
- **P1**: ghat/stone/planks PBR, decal planes (manhole/stain/poster),
  modular merged facade parts (balcony/AC/cornice), vehicle dust.
- **P2**: bevel near props, vertex AO terrain, N8AO still-test (pass/fail
  frame-time par), shadow soft-vs-percentage still compare.
- **P3**: props gap-fill (wires/scooter/bin), city haze, unsharp grade.

## Render-time risk summary

| Item | Cost | Risk |
|------|------|------|
| Canvas PBR maps (512) | Ek baar generation, phir texture sample | Low — memory ~1 MB/map set |
| Decal planes (~60) | +draw calls | Low-medium — merge karo jahan ho sake |
| Merged modular parts | +1–2 draw call/side | Low |
| RoundedBox near props | Geometry size | Low agar smoothness ≤3, count ≤60 |
| N8AO halfRes | Full-frame pass | **High — measure first, drop-ready** |
| Shadow 2048 / render scale | Texel/pixel ×1.6–1.8 | Medium-high — last resort |
| onBeforeCompile (dust only) | 1 extra program | Low with cache key |

Verification har version: tsc clean, 3 stills (mountain/river/city) pehle,
frame-time pichle version se compare, phir hi full render; zero blank
frames; Navya ko still par hi dikhao taaki token bache.
