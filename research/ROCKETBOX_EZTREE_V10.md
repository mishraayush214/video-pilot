# Rocketbox One-Character + EZ-Tree — V10 Feasibility (Research/Test Only)

Date: 2026-12-28. No spending. No Muse video generation. `src/` not edited. Nothing pushed.
Downloads in this task: GitHub/npm **metadata only** for Rocketbox (no character downloaded),
plus EZ-Tree library source (~75 KB) fetched to `/tmp/eztest` and executed against the repo's
three 0.187 for triangle counts. Nothing >100 MB downloaded.
Labels: **[measured]** = run here, **[API]** = GitHub/npm API primary metadata,
**[primary]** = project README/licence/source, **[estimate]** = not measured, **[unverified]** = could not confirm.

## Verdict up front

1. **Rocketbox one character: FEASIBLE, and smaller than feared.** One adult with facial
   blendshapes + all textures = **94.4 MB** [API], and only **~69 MB** if specular maps are
   skipped, **~44 MB** with colour+opacity only. No need to clone the ~4.1 GB repo:
   sparse/partial clone or per-file download gets exactly one character.
2. **Best conversion route: Blender headless on GitHub Actions** (free runner, apt Blender
   4.0.2 on Ubuntu 24.04), one-time, scripted: relink TGA textures by filename, rebuild
   PBR materials, downscale 2048→1024/512, prune blendshapes, export GLB, upload artifact.
   FBX2glTF (5.6 MB binary) is a cheap first try locally but unmaintained and its
   TGA/material handling on Rocketbox files is **[unverified]**. Assimp glTF export is
   "partial" by its own docs — last resort. three.js FBXLoader at runtime works in
   principle (skinning + morphs + TGA handler) but means committing ~94 MB of FBX+TGA
   to the public repo and paying parse cost every render — proof-of-concept only.
3. **EZ-Tree: FEASIBLE and licence-clean, but NOT drop-in for the 480-tree forest.**
   npm `@dgreenheck/ez-tree@1.1.0`, MIT, peer `three >=0.167` (repo has 0.187 — tested,
   generation works [measured]). BUT: (a) the library does **not** load its own textures —
   caller must supply bark/leaf maps; (b) a default Pine Medium is **19,872 triangles**
   [measured] vs ~168 for the current own-code v10 pine — 480 of them instanced would be
   ~9.5M tris/frame before shadows. Use EZ-Tree for **hero pines** and/or a **reduced
   preset + `createGeometry()` LOD geometry instanced** (~892 tris/tree [measured]),
   keep cheap geometry for the far forest.
4. **Texture licence inside EZ-Tree is documented** [primary]: bark = ambientCG CC0,
   leaf textures = project's own MIT. That closes the v9 open question.

---

## 1. Rocketbox — one character

### 1.1 Exact repo structure and size [API + primary]

- Repo: https://github.com/microsoft/Microsoft-Rocketbox — public, **archived**,
  default branch `master`, last push 2022-10-02, licence MIT (GitHub API + `LICENSE.md`:
  "Copyright (c) 2020 Microsoft", notice must be included in copies).
- Repo size per GitHub API: **4,110,641 KB ≈ 4.1 GB**. Note: the "~10 GB" figure in v9
  (secondary sources) does **not** match the API size; trust 4.1 GB for the git repo.
  No `.gitattributes` at root → assets are regular git blobs, **not Git LFS**.
- Structure: `Assets/Avatars/{Adults,Children,Professions}/<Name>/{Export,Textures}` +
  a preview `<Name>.png`; `Assets/Animations/all_animations_max_motextr_{static,xy,xyz}/`;
  `Assets/Animals`, `Assets/Editor` (Unity import fix script), `Docs`, `Source`,
  `Tools/Unreal/Import`.
- Adults = 41 folders (Female_Adult_01–17, Female_Party_01–02, Male_Adult_01–21) [API listing].
  Professions = 73 folders. README: 115 rigged avatars, 417 animations in
  `Assets/Animations`, facial blendshapes (15 visemes, 48 FACS, Vive set, ARKit added 2022) [primary].

### 1.2 One character, byte-exact examples [API]

`Male_Adult_04`:
| File | Bytes |
|---|---|
| `Export/Male_Adult_04.fbx` (no facial) | 571,296 |
| `Export/Male_Adult_04_facial.fbx` | 2,173,840 |
| `Textures/m006_{body,head}_{color,normal,specular}.tga` (6 ×) | 12,582,956 each |
| `Textures/m006_opacity_color.tga` | 16,777,260 |
| `Male_Adult_04.png` preview | 511,910 |

- Texture maths: 12,582,956 = 2048×2048×3 + 44-byte header → **2048² RGB TGA, uncompressed**.
  Opacity 16,777,260 = 2048²×4 + 44 → 2048² RGBA. (Some characters differ:
  `Business_Male_01` opacity is 4,194,348 = 1024² RGBA; its facial FBX is 1,942,752,
  textures total 79,692,084.)
- **Facial FBX + all 7 textures = 94,448,836 B ≈ 94.4 MB (90.1 MiB)** for Male_Adult_04;
  Female_Adult_07 is near-identical (facial 2,136,864; same texture total 92,274,996).
- Trimmed downloads (specular maps are the easiest drop — glTF PBR has no direct
  specular-map slot in the core metallic-roughness workflow):
  - facial + colour + normal + opacity = **≈69.3 MB**
  - facial + colour + opacity only = **≈44.1 MB**
- One animation clip (separate FBX, e.g. in `..._static/`): examples range
  ~1.0–11.4 MB, most ~2–6 MB [API listing of 326 files in the static set, total
  1,154,662,128 B]. So character + 2–4 chosen clips ≈ **+5–20 MB**, still one-time.
  Whether animation FBXs contain mesh or skeleton-only: **[unverified]** (not downloaded);
  size suggests dense baked keys. Merging a clip onto the character is a Blender-side
  retarget/copy step either way — budget for it, do not assume plug-and-play.

### 1.3 Getting exactly one character (no full clone)

All three routes are standard git/GitHub behaviour; commands below are **[unverified]**
in this task (nothing was cloned, per research-only scope):

1. **Per-file download (simplest, exact):** download the 5–8 chosen files individually
   from the repo (raw file URLs / Contents API `download_url`). Zero git overhead,
   exact byte control (skip specular/preview/non-facial FBX). Recommended.
2. **Partial + sparse clone:** `git clone --filter=blob:none --sparse --depth 1 <repo>`
   then `git sparse-checkout set Assets/Avatars/Adults/Male_Adult_04` (cone mode).
   Downloads blobs only for that folder (~95 MB incl. preview + non-facial FBX).
   To exclude specular/preview files inside the folder, non-cone patterns are needed
   (`git sparse-checkout set --no-cone '<patterns>'`) — more fiddly, test before relying.
3. **Full clone: NO.** ~4.1 GB for one character is waste; also pointless on the
   local box (RAM available was ~1.6 GiB at check time [measured `free -m`]; disk is fine).

### 1.4 Conversion routes compared

#### A. Blender headless on GitHub Actions — RECOMMENDED
- Why: only route that can fix the known Rocketbox problems in one scripted pass:
  texture paths inside the FBX point at the original artist's machine (secondary
  report + v9; relink by basename), 3ds Max materials → Principled BSDF rebuild
  (colour→Base Color sRGB, normal→Normal Map, opacity→Alpha with alpha-clip for
  hair/eyelashes, specular dropped or approximated into roughness), TGA→PNG/JPEG
  downscale 2048→1024 (head) / 512 (body) **[estimate]**, blendshape pruning
  (secondary count: ~174 shape keys on a facial FBX — keeping all of them bloats
  the GLB and morph upload; keep visemes + needed ARKit subset), scale/orientation
  fix (FBX is centimetre-based; verify final height in metres), GLB export with
  skin + morphs + chosen clips.
- Runner cost: free for public repos. Ubuntu 24.04 apt Blender is **4.0.2**
  [primary: packages.ubuntu.com noble]; `.deb` sizes seen on Ubuntu pool mirrors:
  `blender` ~24 MB + `blender-data` ~34 MB, plus dependencies **[estimate: total
  download well under ~300 MB; apt install time ~1–3 min — not measured]**.
  Alternative: `bradyajohnston/setup-blender` action or official Blender tarball —
  note its README warns download.blender.org sometimes 403s GitHub runners [primary].
  apt is the boring, reliable choice; pin `ubuntu-24.04`, not `ubuntu-latest`.
- Blender 4.0 operator names: `bpy.ops.import_scene.fbx` (the `bpy.ops.wm.fbx_import`
  name is Blender 4.5+). Script must match the installed version — check
  `blender --version` in the workflow and fail loudly on mismatch.
- Headless: `blender -b --factory-startup --python-exit-code 1 -P convert.py -- in.fbx out.glb`.
  No GUI, no GPU needed for import/export. Runner RAM (public repo) is ample for a
  ~10k-tri character **[estimate]**; local box is the constrained one, which is
  exactly why this runs on Actions, not locally.
- Output size **[estimate, unverified]**: facial geometry + pruned morphs + 1024px
  textures in GLB ≈ **2–6 MB**. Must be confirmed by the actual run; do not promise
  Navya a number before that.
- Risks: LOD handling (README's hipoly/midpoly/lowpoly/ultralowpoly selection is done
  by the Unity import script; a secondary Blender import found a single ~9,208-tri
  hipoly mesh — **[unverified]** for the exact character we pick; script should list
  meshes and delete/keep deliberately), hair alpha sorting in three.js, Bip01 bone
  naming (children use Bip02 — avoid children anyway), T-pose bind (animation clip
  or pose fix required before it looks alive), morph-target count limits in
  three.js/WebGL (prune), normal-map green-channel convention (verify visually).

#### B. FBX2glTF — cheap first try, not the plan of record
- Original: facebookincubator/FBX2glTF, **BSD-3-Clause** tool code [primary README];
  last release v0.9.7 (2019) per secondary checks. Godot fork: godotengine/FBX2glTF,
  latest release **v0.13.1, 2023-06-13**, Linux x86_64 zip **5,646,809 B** [API];
  README states it is **no longer actively maintained** (Godot ≥4.3 uses ufbx) [primary].
- Licence catch [primary, Godot fork README]: precompiled binaries include
  **proprietary Autodesk FBX SDK code**; downloading/using the binary means agreeing
  to Autodesk's licence terms. Using it as a one-time converter is normal practice,
  but **do not commit the binary to the public repo**, and note the terms in the
  asset licence file. The converted GLB itself is our MIT-licensed Rocketbox asset;
  the tool licence does not encumber the output **[not legal advice]**.
- Pros: single 5.6 MB download, runs locally, low RAM, uses Autodesk's own FBX reader
  (best FBX parsing fidelity), skinning/blendshapes/animation supported in principle.
- Cons/risks **[unverified on Rocketbox files]**: material model is limited
  (original README: Stingray PBS only); glTF only allows PNG/JPEG textures, so TGA
  handling (convert vs. broken reference) must be tested; broken absolute texture
  paths may need the TGAs placed beside the FBX with matching basenames; no
  texture downscale/pruning/material rebuild control; unmaintained since 2023.
- Verdict: worth a 30-minute spike on one character (download ≈44–69 MB trimmed set +
  5.6 MB tool). If output GLB loads in three with textures+morphs intact, great;
  still expect a Blender pass for size/quality. Do not build the pipeline on it alone.

#### C. Assimp — last resort
- Modified **3-clause BSD** [primary README]; CLI `assimp export in.fbx out.glb`.
- Its own format list marks **glTF 2.0 export "partial"** [primary]. FBX import is a
  reverse-engineered parser (no Autodesk SDK). Morph targets + skinning + baked
  animation fidelity for Rocketbox facial FBX: **[unverified, expect loss]**.
- Only use if A and B both fail; validate bone/morph/clip counts against the FBX.

#### D. three.js FBXLoader at runtime — proof-of-concept only
- Present in repo's three 0.187 (`examples/jsm/loaders/FBXLoader.js`, 113,530 B [measured]).
  Source confirms: `SkinnedMesh`, BlendShape morph parsing, `scene.animations`,
  and TGA only if a TGALoader handler is registered with the LoadingManager
  (otherwise it warns and skips the texture) [measured, local source].
- Blockers for production: committing ~44–94 MB FBX+TGA per character to the public
  repo; absolute texture paths need a URL-modifier basename remap; Phong-ish legacy
  materials, not PBR; parse cost on every Remotion render; 2048² uncompressed TGA
  upload per texture. Fine for a `/tmp` spike to eyeball a character before
  converting; wrong as the shipped format. GLB is the shipped format.

### 1.5 Licence / repo hygiene (Rocketbox)
- MIT, Copyright (c) 2020 Microsoft [primary `LICENSE.md`]. Commercial monetised
  YouTube: yes. Public-repo redistribution of the converted GLB: yes, **condition =
  include the copyright + permission notice**. Commit `LICENSE-ROCKETBOX.md` beside
  the GLB + a CREDITS entry (source character folder, commit, date, changes:
  converted/downscaled/pruned).
- Animations: no separate licence file in `Assets/Animations` [API listing]; root MIT
  is the only licence in the repo, README presents animations as part of the library.
  Treat as MIT-per-root, record that reasoning in CREDITS. (Secondary: a Rocketbox
  author reportedly confirmed animations are MIT in Nov 2026 — not an official
  Microsoft statement; do not cite it as primary.)
- Do not commit: the FBX2glTF binary (Autodesk SDK terms), the raw TGA set (size),
  or the whole library. Commit: converted GLB(s) + MIT notice + conversion script.

### 1.6 Exact feasible route (one character, end to end)
1. Pick ONE adult (eyeball preview PNGs first — Indian-looking availability still
   **[unverified]**; do not promise Navya a look before seeing previews).
2. Download per-file: `<Name>_facial.fbx` + colour/normal/opacity TGAs (~69 MB)
   + 2–4 animation FBXs (~5–20 MB) to a scratch dir (not committed raw).
3. Optional spike: FBX2glTF v0.13.1 Linux zip (5.6 MB) → GLB → load in three,
   check textures/morphs/bones. Timebox it; failure is expected-possible.
4. Main route: GitHub Actions workflow (manual dispatch) on `ubuntu-24.04`:
   `apt-get install -y blender` (4.0.2) → headless Python convert script
   (relink textures by basename, rebuild Principled materials, alpha-clip hair,
   downscale textures, prune morphs to viseme/ARKit subset, merge chosen clips,
   fix scale to metres, export GLB) → validation step (mesh/tri/bone/morph/clip
   counts, GLB size, height) → upload GLB as artifact.
5. Download artifact, eyeball in existing scene, only then commit GLB + MIT notice
   + CREDITS + convert script to the public repo. No raw FBX/TGA in repo.
6. Acceptance checks before calling it done: face texture correct (not grey),
   hair alpha not black sheets, hands/fingers skinned, morphs move (jaw/viseme),
   one body clip plays without T-pose snap, height ≈1.6–1.8 m, GLB size recorded.

---

## 2. EZ-Tree

### 2.1 Package facts [API + primary]
- npm `@dgreenheck/ez-tree`, latest **1.1.0**; **unpackedSize 23,922,646 B, 93 files**;
  licence MIT; dependencies: none; **peerDependencies: `three >=0.167`** [npm registry].
  Repo three is 0.187 and @react-three/fiber 9 — peer range satisfied; R3F is not
  involved (Tree is a plain `THREE.Group`, mount via `<primitive>`).
- Why 23.9 MB unpacked if the library is tiny: `package.json` `files: ["build","src",...]`
  ships the whole `src/`, including the demo app and its texture folders. The library
  source itself (`src/lib/*.js` + preset JSONs) totals **75,132 B** [measured];
  `tree.js` alone is 40,609 B. Bundle impact **[estimate]**: importing `{ Tree }`
  pulls tree+options+branch+rng+enums+trellis+all 16 preset JSONs (presets are
  statically imported, no per-preset tree-shaking) ≈ tens of KB minified — measure
  with the real bundler before quoting. `node_modules` grows by ~24 MB locally;
  nothing of that is committed (lockfile only).
- Exports [primary `src/lib/index.js`]: `Tree`, `Trellis`, `TreePreset`,
  `Billboard`, `TreeType`. **No texture helpers are exported.**
- Presets [primary]: Ash/Aspen/Oak/Pine × Small/Medium/Large, Bush 1–3, Trellis.
  `Pine Medium`: evergreen, bark type `Bark003`, leaf type `pine`, trunk length 50,
  branch children level-0 = 82, leaves count 30, billboard double, alphaTest 0.3.
  Tree height from geometry ≈ **49.5 units** [measured] — needs scaling to scene
  units (current own pine unit height 2.1).
- API [primary README + source]: `new Tree()`, `tree.loadPreset('Pine Medium')`
  (note: `loadPreset` itself calls `generate()`), mutate `tree.options.*`
  (seed, trunk/branch/leaves…), `tree.generate()` after any change,
  `tree.generateLODs()` (default levels switch at 100/250 units, ~40%/~20% tris),
  `tree.createGeometry(detail)` → raw `{branches, leaves}` BufferGeometries for
  custom instancing, `tree.update(elapsedTime)` drives leaf wind shader.
  Deterministic per seed (own RNG). `structuredClone` used in preset loading —
  fine in Chromium/Node 24.
- Import style caveat [measured]: library source uses extensionless imports and
  bare JSON imports — raw Node ESM fails (`ERR_MODULE_NOT_FOUND`); a bundler
  (Remotion/webpack/vite) handles it. The published `build/ez-tree.es.js` is the
  entry point (`exports.import`), so normal npm use is fine; only direct `src/`
  imports would hit this.

### 2.2 Textures — the part that is NOT drop-in
- In 1.1.0 the library does **not** load textures: `options.bark.maps.{color,ao,normal,roughness}`
  and `options.leaves.map` are caller-supplied `THREE.Texture | null`; null = tint
  colour fallback [primary `options.js`/`tree.js`]. Verified [measured]: generated
  Pine Medium has `barkMap=false, leafMap=false` out of the box — untextured.
- The demo app's `src/app/textures.js` (`applyTreeTextures`, `loadPresetWithTextures`)
  shows the intended wiring but is **not part of the package exports**; adapt/copy
  that logic (MIT) into our code and host the texture files ourselves
  (e.g. Remotion `public/textures/...`), loading only what's needed:
  Bark003 colour/normal/roughness (1K JPG) + `pine.png` leaf. Exact byte sizes of
  those files: **[unverified]** (Git LFS pointers in repo; estimate <2 MB total).
  Do not import textures out of `node_modules/.../src/app/public` — fragile.
- Texture licence [primary `src/app/public/textures/LICENSE.md`]: bark textures are
  ambientCG, **CC0 1.0** (Bark001…Bark015 folders listed with source URLs);
  leaf textures "licensed under the project's own license" = **MIT**
  (Copyright (c) 2024 Daniel Greenheck). Both fine for commercial video + public
  repo; keep the MIT notice + ambientCG courtesy credit in CREDITS.
- Colour space: bark colour + leaf maps must be sRGB, normal/roughness linear;
  leaf texture `premultiplyAlpha = true` in the app loader — copy that behaviour.

### 2.3 Measured geometry cost (three 0.187, Node, this box) [measured]

| Preset (default options) | Branch tris | Leaf tris | Total | Height |
|---|---|---|---|---|
| Pine Small | 11,112 | 7,644 | **18,756** | ~39 |
| Pine Medium | 10,032 | 9,840 | **19,872** | ~49.5 |
| Pine Large | 12,192 | 7,200 | **19,392** | ~65 |

- Generation time ~28–73 ms per tree [measured] — fine at scene setup, not per frame.
- `createGeometry` detail reductions on Pine Medium [measured]:
  stride2/segment0.5/leafStride2/single-billboard = **4,968** tris;
  stride3/0.4/leaf3/single = **3,632**; stride4/0.34/leaf4/single = **2,724**.
- Reduced-options Pine Medium (children 82→40, leaves 30→15, fewer sections/segments)
  [measured]: **4,060** tris full; with detail reductions **1,338 / 892 / 792** tris.
- Context: current own-code v10 pine ≈ **168 tris** [measured from geometry params];
  forest counts in `Environments.tsx` are 260 + 220 instanced + 7 hero.
  - 480 × default EZ pine = **~9.5M tris** — not viable for CPU/swangle rendering,
    and shadow pass doubles it. **Do not do this.**
  - 480 × reduced-LOD EZ pine (892) = **~428k tris** — plausible **[estimate]**,
    still ~5× current forest cost; alphaTest leaf cards add overdraw.
  - 7 hero × default (19,872) = **~139k tris** — fine **[estimate]**.
  - 7 hero × reduced full (4,060) = ~28k — trivial.
- Materials: `MeshStandardMaterial` for both meshes, leaf `alphaTest` from preset
  (0.3), DoubleSide, wind via `onBeforeCompile` vertex-shader patch [primary source].
  Wind + `InstancedMesh`: the custom shader chunk rewrites `mvPosition` — interaction
  with `instanceMatrix` is **[unverified]**; assume instanced forest = static
  (no wind) until tested, hero trees (regular meshes) get wind via
  `tree.update(frame / fps)` — deterministic frame time, never wall clock, for Remotion.

### 2.4 Integration sketch (replacing cone/own pines, no src change made here)
1. `npm i @dgreenheck/ez-tree@1.1.0` (pin exact; peer three ≥0.167 satisfied by 0.187).
2. Copy needed textures into `public/textures/ez-tree/` (Bark003 1K colour/normal/
   roughness + pine leaf PNG) + licence/CREDITS entries (ambientCG CC0, EZ-Tree MIT).
3. Small wrapper module (own code): load textures once (sRGB/linear correctly),
   `makePineGeometry(seed, detail)` → `Tree` + `loadPreset('Pine Medium')` +
   reduced options + assign `options.bark.maps`/`options.leaves.map` **before**
   `generate()` → `createGeometry(detail)` for instancing, or the `Tree` group
   itself for hero trees. Cache 3 seeded variants in `useMemo`, dispose on unmount.
4. Forest: keep existing placement/scale data; swap geometry source to
   3 reduced-LOD variants (~892 tris) as 2 InstancedMeshes per variant
   (branches + leaves) = 6 draw calls, same as now. Scale: EZ pine height ~49.5
   units → scale factor ≈ desiredHeight/49.5; re-check footprint/width vs current
   0.68-wide unit pine before reusing placement blindly.
5. Hero pines (7): full or reduced `Tree` groups with textures + wind
   `update(frame/fps)`; castShadow on branches+leaves.
6. Validate: render one still + short clip, compare frame time vs current forest;
   check leaf alpha edges against sky/snow (alphaTest 0.3, premultiply), bark
   texture repeat (textureScale baked into UVs), and that far forest still reads
   as pines, not blobs. If frame time blows up, drop forest to own-code pines and
   keep EZ-Tree hero-only — that fallback is already the current state.

### 2.5 EZ-Tree risks, plainly
- Default preset cost is the trap: it looks like "just trees" and is ~100× the
  current pine. Reduced options + LOD geometry are mandatory for counts >~50.
- Textures are bring-your-own; forgetting = grey/tint trees (exactly the failure
  mode of past tests). Wrapper must assert maps are set before generate.
- npm package is 23.9 MB unpacked (demo app + textures inside `src/`); harmless
  for repo (lockfile), noticeable in CI install time/cache.
- Version 1.1.0 is recent and the API changed across versions (texture handling
  moved to caller); pin exact version, re-read README on upgrade.
- Leaf-card look at close range is still cards — hero pines will look better than
  cones, not photoreal. Navya judges; do not oversell.

---

## Sources
- https://github.com/microsoft/Microsoft-Rocketbox (README, LICENSE.md, Contents API listings/sizes, 2026-12-28)
- https://github.com/dgreenheck/ez-tree (README, LICENSE, package.json, src/lib source, src/app/textures.js, src/app/public/textures/LICENSE.md, 2026-12-28)
- npm registry metadata: `@dgreenheck/ez-tree@1.1.0` (unpackedSize, fileCount, peerDependencies)
- https://github.com/godotengine/FBX2glTF (README licence/maintenance notes; Releases API v0.13.1 asset sizes)
- https://github.com/assimp/assimp (README licence + glTF export "partial")
- https://packages.ubuntu.com/source/noble/blender (Blender 4.0.2 on Ubuntu 24.04)
- Local: repo `package.json` (three 0.187, @react-three/fiber 9), three 0.187 FBXLoader source, `src/components/Environments.tsx` pine counts (read-only), EZ-Tree generation test in `/tmp/eztest` against three 0.187
- Prior: `~/workspace/video-pilot-work/research/CC0_ASSET_V9.md`

*Not legal advice. Re-read licences on download/adoption day and save licence files beside assets in repo.*
