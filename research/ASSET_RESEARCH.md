# Free GLB Asset Research — Remotion / Three.js Video Engine

Date checked: 2026-12-28 (pages crawled 2026-12-27). Research only: no sign-up, no payment, no large downloads made.
Method: `browser.search` / `browser.open` on source pages. Anything not read on a source page is marked **UNVERIFIED**.

## Executive summary / recommendation

- **Best hero vehicle for real wheel motion: 3DAssets.dev Four Door SUV** — 295.7 KB, CC0, real-world scale, *all four wheels and doors are separate nodes*, ships `open`, `close`, `wheel-roll` clips. This is the only verified asset here with separate wheel nodes in the free plain download.
- **Mint SUVs look more realistic/textured but plain GLB is 1 static mesh** (wheels NOT separate). Mint pages say a *second* rigged file exists with separate turning/steering wheels, free for one library file per visitor without account — **the direct URL/terms for that rigged file were not verified on the page text fetched**; do not assume it is the plain download link.
- **Mint winter**: Snow Covered Pine Tree + Snowy Mountain Peak verified CC0, ~2.4–2.9 MB each, static 1-mesh.
- **Poly Haven**: licence verified CC0 on its own license page, but models are **glTF (.gltf + .bin + separate textures), not single GLB**, and tree models are very heavy. No verified Poly Haven boat or city-building model was found in this pass — marked UNVERIFIED below. Use Poly Haven mainly for terrain/street *textures/props*, Mint/3DAssets for GLB geometry.

---

## 1. Mint (mint.gg) — Rally Raid SUV & Lifted SUV

Mint library claim (on model pages): 9,251 CC0 models, no sign-up for GLB download; custom generation/builds require paid Credits (not needed for library downloads).

### 1a. Rally Raid SUV
- Source: https://mint.gg/free-3d-models/rally-raid-suv
- Direct download (as stated on page): `mint.gg/free-3d-models/download/rally-raid-suv.glb` — page: "opened in a browser, shows this page and starts the 2.2 MB GLB download. No account."
- Licence text (page): "Free under CC0 1.0: no account, no attribution, commercial use allowed." / "Every model in this library is dedicated to the public domain under CC0 1.0 Universal. You can use it for free in personal and commercial projects, modify it, and redistribute it, with no attribution required."
- File: GLB binary glTF 2.0, static, textures embedded; **2.2 MB (2,163,272 bytes)**; 19,978 triangles; 1 mesh, 1 material, 3 textures; bounds 0.867 × 0.953 × 1.89 m (not real-world scale — scale in scene).
- Wheels separate? **No, in plain download** — "The plain download is a static mesh of 1 mesh object, without a skeleton or motions." Page FAQ claims a second rigged GLB exists ("four wheels are parts of their own. They turn in their hubs, the front ones steer, and it has a Drive and a Steer motion. Every visitor may take one such file of the library free on its model's own page, without an account") — **UNVERIFIED: no direct rigged-file URL was captured; verify in browser before relying on it.**

### 1b. Lifted SUV
- Source: https://mint.gg/free-3d-models/lifted-suv
- Direct download (as stated on page): `mint.gg/free-3d-models/download/lifted-suv.glb` — "starts the 2.1 MB GLB download. No account."
- Licence: same CC0 1.0 text as above; page: "free for personal and commercial projects under CC0 1.0: download it without an account, change it and share it again, without crediting anyone."
- File: GLB, static, textures embedded; **2.1 MB (2,067,788 bytes)**; 19,484 triangles; 1 mesh, 1 material, 3 textures; bounds 0.931 × 0.918 × 1.9 m (scale in scene).
- Wheels separate? **No, in plain download** (1 mesh, unrigged in every format). Same unverified rigged-second-file claim as Rally Raid SUV.
- Note: low-poly cut-down versions (e.g. Lifted SUV 638 / 3,198 tris) are described as "Free with a Mint account, CC0" — account-gated, unlike the main GLB.

## 2. 3DAssets — Four Door SUV

Correction: the site found is **3dassets.dev**, not 3dassets.one (no 3dassets.one asset verified).

- Source: https://3dassets.dev/assets/battle-royale-town-and-airfield-suv-four-door-79414f02
- Direct download (public CDN, no sign-up stated): https://cdn.3dassets.dev/assets/28243/v1/model.glb
- Licence (page): "Licence: CC0 1.0 Universal (https://creativecommons.org/publicdomain/zero/1.0/)" — free commercial, no attribution (site-wide claim in search results: "Every asset on the site is CC0 1.0").
- File: **295.7 KB**; 22,268 triangles, 24 meshes, 7 materials, **no image textures** (material colours only — flatter look than Mint); dimensions 2.48 × 2.02 × 5.23 m, real-world scale, +Y up, origin on ground at footprint centre.
- Wheels separate? **Yes — verified on page:** "All four doors and all four wheels are separate nodes." Clips: `open`, `close`, `wheel-roll` (AnimationMixer in three.js). Steering/suspension do not articulate.
- Kit: Battle Royale Town and Airfield (83 models, one scale/palette) — useful for matching town/airfield set dressing.

## 3. Mint winter collection (snow trees / terrain)

Collection pages:
- https://mint.gg/free-3d-models/collection/winter-snow-environment/stylized (18 stylized; full winter/snow collection 107 models)
- https://mint.gg/free-3d-models/collection/winter-snow-environment/low-poly
- https://mint.gg/free-3d-landscape-models (68 landscape models, 644 KB–4.5 MB)
- https://mint.gg/free-3d-mountain-models

Licence for all below: CC0 1.0 Universal, no account, no attribution, commercial use (same Mint text as §1). Low-poly cut-downs may require a Mint account.

### 3a. Snow Covered Pine Tree (verified model page)
- Source: https://mint.gg/free-3d-models/snow-covered-pine-tree
- Direct download (as stated): `mint.gg/free-3d-models/download/snow-covered-pine-tree.glb` — 2.9 MB, no account.
- File: **2.9 MB (2,892,596 bytes)**; 19,950 triangles; 1 mesh/material, 3 textures; 1.46 × 1.91 × 1.46 m; static, no rig.
- Related (listing only, not individually opened): Snow Covered Spruce Tree 18,892 tris · 2.9 MB.

### 3b. Snowy Mountain Peak — terrain tile (verified model page)
- Source: https://mint.gg/free-3d-models/snowy-mountain-peak
- Direct download (as stated): `mint.gg/free-3d-models/download/snowy-mountain-peak.glb` — 2.4 MB, no account.
- File: **2.4 MB (2,375,876 bytes)**; 18,618 triangles; 1 mesh/material, 3 textures; 1.91 × 1.59 × 1.92 m; square terrain tile, snow peaks on green base (note green base may clash with full-winter scenes); static.
- Related terrain (listing only): Winter Mountain With Snowy Trees 29,360 tris · 1.7 MB; Snow Capped Mountain 27,272 tris · 1.4 MB; Low Poly Snowy Mountain 4,930 tris · 584 KB; Alpine Mountain Range 26,190 tris · 1.3 MB. **Individual download URLs for these were not opened — UNVERIFIED, follow the same Mint pattern only after checking each page.**

## 4. Poly Haven (polyhaven.com) — CC0 models

### Licence (verified on source page)
- Source: https://polyhaven.com/license
- Text: "Our assets are all licensed as CC0, which is effectively Public Domain… You can use our assets for any purpose, including commercial work. You do not need to give credit or attribution when using them (although it is appreciated). You can redistribute them… or even in a product you sell."
- Caveat: CC0 covers assets only — logos, example renders, site text are protected. Website ToS forbids scraping; use the public API.
- Format caveat: models are glTF (.gltf + .bin + separate texture images at 1K–8K), FBX, USD, Blend — **not single-file GLB**. For Remotion/Three.js, fetch via API `https://api.polyhaven.com/files/{asset_id}` (returns every file URL, size, MD5; no key/sign-up per Poly Haven llms.txt at https://polyhaven.com/llms.txt), then convert glTF→GLB locally (e.g. gltf-transform) if a single file is needed. API use requires crediting Poly Haven in your interface (per API terms summaries — **verify exact API terms before shipping an API-driven pipeline**; downloaded assets themselves need no attribution).

### 4a. Pine / fir trees
- Fir Tree 01: https://polyhaven.com/a/fir_tree_01 (page opened; published 2023-06-16; three tall firs, many bark/trunk/twig maps). Licence CC0 per §4.
- Pine Tree 01: referenced in third-party credits as a Poly Haven model (Rob Tuytel / Rico Cilliers) — **asset page not opened in this pass: UNVERIFIED slug/size.**
- Size warning (secondary source, UNVERIFIED): a render-service note reported fir_tree_01 ≈456 MB and pine_tree_01 ≈904 MB at full resolution, and another reported fir_tree_01 at ~8M triangles. Even at 1K these are likely far too heavy for a video engine without decimation/LOD. **Recommendation: prefer Mint snow pine (2.9 MB) for scenes; use Poly Haven trees only after checking `/files/{id}` sizes and decimating.**

### 4b. Boat
- **UNVERIFIED / not found:** no Poly Haven boat model page was verified. A third-party library lists a "Wooden Boat" from a "Poly Haven Props" pack (CC0, GLB 3.5 MB, described as a large galleon) at https://terraintale.com/library/polyhaven-props/wooden-boat — this is not Poly Haven's own page; do not treat as verified Poly Haven provenance.
- Verified alternative (Mint, CC0): Classic Wooden Runabout — https://mint.gg/free-3d-models/classic-wooden-runabout — direct `mint.gg/free-3d-models/download/classic-wooden-runabout.glb`, 2 MB (2,000,240 bytes), 19,880 tris, static 1 mesh. Related Mint boats in listing: Red Speedboat 1.6 MB, Small Motor Boat 1.7 MB.

### 4c. City buildings / street
- **UNVERIFIED for buildings:** no Poly Haven city-building model page verified in this pass; Poly Haven's catalogue is mainly props/plants/rocks/furniture, not building kits.
- Street props (secondary credits, slugs consistent): Street Lamp 01 — https://polyhaven.com/a/street_lamp_01 ; Street Lamp 02, Metal Trash Can, Coffee Cart 01, Wooden Crate 01, Modular Electricity Poles, Modular Street Seating, Fire Hydrant were listed in third-party CC0 credits. **Individual pages/sizes not opened — verify via API before use.** All would be CC0 glTF+textures per §4 licence.
- For actual city geometry, 3DAssets.dev kits (e.g. Battle Royale Town and Airfield, Car Park and Road Vehicle Fleet — CC0 GLB, §2) or Mint building models are the verified GLB route; specific Mint building pages were not opened in this pass.

### 4d. Terrain
- Poly Haven terrain is mainly **PBR texture sets** (Ground and Terrain category: soil/grass/gravel/rocky terrain, 1K–8K, seamless), not terrain meshes. Examples referenced in credits: https://polyhaven.com/a/rocky_terrain_03 , https://polyhaven.com/a/aerial_rocks_04 , https://polyhaven.com/a/aerial_grass_rock , https://polyhaven.com/a/rock_face_03 — **pages not opened: UNVERIFIED individually**, licence CC0 per §4 if they are Poly Haven assets.
- Use: apply 1K–2K diffuse/normal/roughness to a procedural plane/heightfield in Three.js; check exact file sizes via `https://api.polyhaven.com/files/{asset_id}` first.
- Terrain *mesh* alternative verified: Mint Snowy Mountain Peak (§3b).

## Practical notes for the engine

1. Wheel spin/steer without extra work → 3DAssets Four Door SUV (separate nodes + wheel-roll clip, 295.7 KB, real scale). Trade-off: no textures, olive-drab military look.
2. Realistic textured SUV, camera-move only → Mint Rally Raid / Lifted (2.1–2.2 MB), but wheels are baked into 1 mesh; spinning wheels would need mesh splitting in Blender or the unverified rigged file. Mint bounds are ~1.9 m long — scale ×~2.5 for real SUV size and re-ground.
3. Winter scene kit (all CC0, no sign-up): Mint Snow Covered Pine Tree (2.9 MB, instance it) + Snowy Mountain Peak / Winter Mountain With Snowy Trees terrain + 3DAssets SUV.
4. Poly Haven: treat as texture/HDRI source, not GLB model source; always query `/files/{id}` for size before downloading; decimate trees if used.
5. Keep a licence log per asset (source URL + date + CC0 text) even though attribution is not required.

## Unverified list (plainly)

- Mint rigged/wheel-separate second files for Rally Raid & Lifted SUV: claimed in FAQ, direct URL/terms not captured.
- Mint related-model download URLs other than the four pages opened (Rally Raid, Lifted, Snow Pine, Snowy Peak).
- 3dassets.one (task guess): not found; verified site is 3dassets.dev.
- Poly Haven boat model and city-building model: not verified to exist.
- Poly Haven Pine Tree 01, street props, terrain texture slugs/sizes: secondary references only, pages not opened.
- Poly Haven tree file sizes/triangle counts: secondary reports only.
