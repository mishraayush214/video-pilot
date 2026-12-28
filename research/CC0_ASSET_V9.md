# CC0 / Licence-Clean Asset Search — V9 (Research Only)

Date: 2026-12-28. No assets downloaded. No spending. No build.
Constraint applied to every row: **free-only + commercial monetised YouTube + raw asset file may be committed to public GitHub repo `mishraayush214/video-pilot` and redistributed to anyone who clones it.** That last clause kills Mixamo, Ready Player Me, Sketchfab Standard, and Quaternius QAL packs even though all of them allow commercial *rendered* use.

> Not legal advice. Licence must be re-read on the exact pack/model page on download day and the licence file saved beside the asset in repo. Several sources changed terms in 2026 (Quaternius QAL, Ready Player Me shutdown).

## Verdict up front

1. **Realistic-ish human with face IS possible free + public-repo-clean: Microsoft Rocketbox (MIT).** 115 rigged adults/professions, facial blendshapes, 417 animations. Catch: source is FBX + TGA textures (~10 GB whole library), so one-time Blender conversion of 1–3 chosen characters to GLB is required. Do not commit the whole library.
2. **Fastest stylised-but-real-face route: Quaternius Universal Base Characters + Universal Animation Library (CC0 per pack page)** — IF the pack page + included License.txt still say CC0 on download day. Quaternius introduced QAL in Aug 2026 for newer packs; QAL = NO public repo. This is the single biggest trap in this report.
3. **Realistic environment: Poly Haven (CC0) + ambientCG (CC0) for textures/props/HDRI, but Poly Haven full trees are unusable raw** (Fir Tree 01: ~7.85M triangles, ~487 MB at 1k). For mountain pines use **EZ-Tree (MIT, procedural, code-only)** with CC0 bark/leaf textures instead of cone pines.
4. **Realistic vehicles/buildings/boat free + CC0 + GLB: no clean bulk source found.** Stylised KayKit/Kenney/Quaternius, or per-model Sketchfab CC0/CC-BY hunting. AI-generated "CC0" libraries (Mint) exist but provenance is unverified and they clash with the team's generated-asset caution — not recommended.

---

## A. Characters — ranked shortlist (actually usable)

### 1. Microsoft Rocketbox — BEST realistic option
- Source: https://github.com/microsoft/Microsoft-Rocketbox
- Licence: **MIT** (repo licence + README "12/2020: Updated license to MIT", "The library of avatars is now released under MIT License"). Verified on primary repo 2026-12-28.
- Commercial: **Yes.** Redistribution in public repo: **Yes**, condition = keep MIT copyright/permission notice with copies (commit `LICENSE` text beside GLBs).
- Contents: 115 fully rigged avatars (adults, professions — business/medical/police/fire/construction/pilot/sports etc., plus children — avoid children), facial blendshapes (15 visemes, 48 FACS, ARKit set added 2022), 417 animations in `Assets/Animations` (added 4/2022). Animations under same root MIT — no separate licence file found; secondary sources confirm, mark animation licence **MIT per repo root, not separately documented**.
- Format: **FBX + TGA textures, not GLB.** Whole library ~10 GB (secondary). Per-character converted GLB size: **unverified** (third-party conversions exist; convert our own from Microsoft source rather than trusting repacks).
- Style: realistic-ish, textured, real faces/hands/clothing. Dated (2010s VR research) — not photoreal, but a different league from low-poly toy. Relatively low-poly meshes per README, good for Remotion render speed.
- Traps: repo archived (read-only, no fixes); FBX texture paths point to original author's machine — relink textures by filename in Blender; T-pose; hair alpha handling. Conversion effort is the price. Specific Indian-looking avatar availability: **unverified** — diversity claimed, must eyeball catalogue before promising Navya.

### 2. Quaternius Universal Base Characters + Universal Animation Library — best stylised
- Sources: https://quaternius.com/packs/universalbasecharacters.html · https://quaternius.itch.io/universal-base-characters · https://quaternius.itch.io/universal-animation-library
- Licence: **CC0 per pack pages** (multiple independent checks Nov–Dec 2026; 82 of 84 packs CC0, 2 newest QAL). Commercial: Yes. Public repo: **Yes only if CC0 confirmed at download.**
- Contents: 6 base bodies (Superhero/Regular/Teen × M/F), 20 hairstyles, ~13k tris avg, humanoid rig (65 joints, UE5-style names), modular outfits packs exist, UAL 120+ clips (+UAL2 130+), same skeleton = no retargeting.
- Format: FBX/OBJ/**glTF**/Blend. Standard zip reported ~123 MB / 112 files (secondary, unverified) — commit only chosen character + needed clips, converted/packed to GLB.
- Style: stylised low-poly BUT with faces, eyes, brows, hair, normal proportions (Regular). This fixes "no character/face at all" even if not realistic.
- **TRAP — QAL:** Quaternius Asset License v1.0 (28 Aug 2026) on newer packs (e.g. Fantasy Races, Bestiary): commercial use yes, **resell/redistribute assets themselves NO** → public repo NO. Older pack pages still say CC0 and QAL §7 reportedly says version at obtain-time governs. Action: screenshot pack page + save included `License.txt` in repo on download day; if either says QAL, stop, do not commit.

### 3. MakeHuman / MPFB (Blender) — realistic, parametric, CC0 output
- Sources: https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md · https://extensions.blender.org/add-ons/mpfb/
- Licence: tool code GPL/AGPL, **bundled assets + exported output CC0 1.0** (primary LICENSE.md: base mesh, targets, textures, clothes, rigs, poses, expressions CC0; "no limitation on what you can do with this combined output"). Commercial: Yes. Public repo: **Yes for exported GLB.**
- Format: anything Blender exports (GLB yes). Rigged (game-engine ~53 bones / Rigify / Mixamo-style), expressions/visemes, CC0 system clothes/hair/skin; extra community asset packs may be CC-BY — check per pack.
- Style: realistic proportions, customisable age/build/face — can aim Indian features/clothing colours. Risk: uncanny/hand-made skins, more artist time than Rocketbox. No ready animation library (pair with Quaternius UAL/KayKit clips retarget, or own keyframes).

### 4. KayKit Adventurers (+ Skeletons) — instant GLB, chibi fantasy
- Sources: https://kaylousberg.itch.io/kaykit-adventurers · https://kaylousberg.itch.io/kaykit-skeletons
- Licence: **CC0** free tier ("Free for personal and commercial use, no attribution required. (CC0 Licensed)"; polite ask not to resell unmodified — CC0 legally permits redistribution; public repo of a few GLBs inside an engine is normal use, not an asset-pack resale). Paid Extra/Source tiers: do not buy (free-only rule).
- Format: **GLB/glTF + FBX**, rigged, animated (75 clips in old pack; separate KayKit Character Animations 161 clips CC0 FBX/glTF). Character GLB ~3.4 MB example (Mage, secondary), 41 bones, 4–6k tris.
- Style: chibi low-poly, simple faces, fantasy costumes (knight/mage/rogue). Wrong genre for history/current topics; useful only as pipeline proof that rigged character + clips work in R3F/Remotion today.

### 5. Kenney Mini Characters / Animated Characters — fallback proof only
- Sources: https://kenney.nl/assets/mini-characters · https://kenney.nl/assets/animated-characters-protagonists
- Licence: **CC0** all Kenney game assets (support page quoted by multiple checks; logo reserved, do not use). Commercial + public repo: **Yes.**
- Format: GLB/FBX/OBJ; Mini Characters 12 rigged, **7 bones, 32 clips each**, ~273 KB/character, external `Textures/colormap.png` must travel with GLB or be embedded.
- Style: blocky toy — same look already rejected in v8. Only value: zero-risk test asset.

### 6. RobotExpressive (three.js examples) — CC0 but not human
- Source: https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/RobotExpressive/RobotExpressive.glb
- Licence: **CC0** (model by Tomás Laulhé/Quaternius, per three.js example notes). ~464 KB, 14 clips, facial morphs. A robot mascot, not a story character.

### NOT usable for public repo (commercial render ≠ redistribution)
| Source | Licence | Commercial video | Public repo | Why |
|---|---|---|---|---|
| **Mixamo** https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400 | Adobe royalty-free terms, free Adobe ID | Yes (movies/videos listed) | **NO** | "really the only thing you can't do is distribute the raw character and animation files"; no asset packs/templates/free distribution; team-only sharing; no ML training. Using it = asset lives outside repo, renders not reproducible from clone. Also FBX/DAE only. |
| **Ready Player Me** | Website avatars CC BY-NC-SA 4.0; animation library: no redistribution, RPM avatars only | **NO** (NC) | **NO** | Non-commercial + share-alike; service shut down 31 Jan 2026 (Netflix acquisition, secondary). Dead end, do not use old exports. |
| **three.js Soldier.glb / Xbot.glb / Michelle** | Claimed "MIT" by third-party lists; model-level licence **unverified**, Mixamo-origin rigs reported | Unverified | **NO until verified** | Repo MIT covers code; whether it cleanly covers these models is not documented on the model. Do not commit on a blog's say-so. |
| **Sketchfab Standard / Free Standard / Editorial** https://sketchfab.com/terms | Sketchfab licence agreement | Standard yes / Editorial no | **NO** | Stand-alone file access forbidden — exactly what a public repo is. Only CC0/CC-BY models (below). |
| **Quaternius QAL packs** | QAL v1.0 | Yes | **NO** | See trap above. |

---

## B. Realistic-ish environment — ranked

### 1. Poly Haven — CC0 realistic props/textures/HDRI (trees: handle with care)
- Licence page: https://polyhaven.com/license — all HDRIs/textures/models CC0, any purpose incl. commercial, no credit, **redistribution explicitly allowed**. Site logos/preview renders are NOT CC0.
- Format: glTF + .bin + JPG/PNG textures (1k–8k), also Blend/FBX/USD. Pack to GLB + downscale textures (512–1k) before committing.
- Good for: rocks, plants/shrubs, ground/forest-floor textures, props, HDRI sky lighting (big realism win for mountain/river/city), Pine Forest / Verdant Trail collections.
- **Size trap:** Fir Tree 01 https://polyhaven.com/a/fir_tree_01 ≈ 7.85M tris, ~487 MB at 1k; Pine Tree 01 ~904 MB; Fir Sapling ~433k tris / 25 MB. Raw = repo bloat + Remotion render death. Use decimated LOD / alpha-card branches / textures only, or EZ-Tree below. Per-model sizes must be checked via Poly Haven API before download (metadata only).

### 2. EZ-Tree — procedural trees, code-only, MIT
- Source: https://github.com/dgreenheck/ez-tree (MIT; npm `@dgreenheck/ez-tree`)
- Procedural three.js trees (pine/oak/ash/aspen/bush presets, wind sway, LODs). No big asset files in repo; generate deterministic seeded trees in engine. Pair with CC0 bark/leaf textures (ambientCG LeafSets, Poly Haven twig alpha). This directly replaces cone pines. Texture licence inside ez-tree repo: MIT per secondary checks — verify `public/textures` licence on adoption, or swap in ambientCG CC0 textures to be safe.

### 3. ambientCG — CC0 PBR textures/materials/HDRI
- Licence: https://docs.ambientcg.com/license/ — "All ambientCG assets are provided under CC0 1.0… You can include the raw files in your project." Commercial + public repo: **Yes.**
- Best for: road asphalt, rock/cliff, bark, ground, building facades (apply to own geometry = realistic city without realistic building models). Few 3D models; mainly materials/HDRI. Use 1k JPG sets to keep repo small.

### 4. KayKit Forest Nature + City Builder Bits — stylised but coherent
- Sources: https://kaylousberg.itch.io/kaykit-forest · City Builder Bits (32+ buildings/roads/props)
- CC0 free tier, FBX/glTF/OBJ, single gradient atlas. Forest free tier 100+ trees/rocks/bushes/grass. Still low-poly — better art direction than Kenney, not realistic. Paid tiers excluded by free-only rule.

### 5. Kenney kits (City/Car/Nature) — CC0, known quantity
- CC0, GLB, tiny files. Current v8 look. Keep only where stylised is accepted.

### 6. Per-model hunting grounds (licence varies — filter hard)
- **Poly Pizza** https://poly.pizza — per-model CC0 or CC-BY (Google Poly archive mostly CC-BY 3.0 = credit required). API can filter `License=1` CC0-only, GLB available. Low-poly. Record author+licence per model in repo CREDITS.
- **Sketchfab** https://sketchfab.com — filter Downloadable + CC0 (best) or CC-BY (credit in repo + video description). Avoid NC/ND/SA/Editorial/Standard. Traps: fan-art/branded models (CC licence only covers what uploader owns), NoAI tags, account needed to download, glTF auto-conversion usually available. This is the only realistic route to a specific jeep/boat/building, one model at a time, each vetted.
- **OpenGameArt** https://opengameart.org — per-asset CC0/CC-BY/CC-BY-SA/OGA-BY/GPL. Use CC0 filter only; GPL/SA = obligations we don't want. Quality/format inconsistent.
- **Smithsonian Open Access** https://3d.si.edu — CC0-marked 3D scans (glTF/GLB/OBJ), museum props/history objects; check CC0 badge per item, name/logo/trademarks not licensed. Good for history-topic props, not characters/vehicles (mostly).
- **Khronos glTF Sample Assets** https://github.com/KhronosGroup/glTF-Sample-Assets — per-model CC0/CC-BY (some mixed/logo/NC — check `metadata.json`). Props/cars are test scenes, not story assets.

### Vehicles / boat / buildings — honest gap
No bulk CC0 realistic vehicle/building library verified. Options ranked: (1) Sketchfab CC0/CC-BY specific model, vetted; (2) Quaternius vehicle/city packs if CC0 on page (stylised); (3) KayKit/Kenney stylised; (4) own geometry + ambientCG PBR (buildings/road). **Mint (mint.gg) "CC0 realistic cars/trees"**: GLB ~1.9 MB, CC0 claimed, but models are AI-generated (Mint Modeler) — provenance/copyright cleanliness **unverified**, and generated assets sit badly with team rules. Flagged, not recommended; if ever used, Navya/Rio decision first.

---

## C. Licence traps — plain list
1. "Free download" ≠ free redistribution. Mixamo/RPM/Sketchfab Standard/QAL all fail public repo.
2. Quaternius changed licence in 2026 — pack-by-pack check, save proof.
3. CC-BY is usable (commercial + repo) but credit is mandatory: author, title, licence link, changes — in repo CREDITS + video description. CC-BY-SA adds share-alike on modified asset; NC/ND/Editorial = never.
4. CC0 does not clear trademarks/likeness: branded car logos, fan-art characters, real-person scans stay risky even if file says CC0.
5. MIT (Rocketbox/EZ-Tree) requires keeping copyright+licence notice with copies — commit the notice file.
6. Preview renders/logos on Poly Haven/Kenney sites are not CC0 even when assets are.
7. AI-generated "CC0" libraries: licence claim by generator ≠ verified clean title. Unverified.
8. File-size trap is a licence-independent blocker: Poly Haven trees, Rocketbox full library, Quaternius full zips must never be committed whole — chosen, converted, downscaled files only, with CREDITS/licence beside them.

## D. Recommended V9 asset plan (for Rio/Navya decision, not built)
- Character: test **one Rocketbox adult** (converted GLB + MIT notice) vs **Quaternius Regular + UAL** (if CC0 confirmed) side-by-side in existing jeep scene; Navya picks realistic vs stylised-with-face.
- Mountain: EZ-Tree pines + ambientCG rock/ground + Poly Haven HDRI + a few Poly Haven rocks/plants (decimated).
- River/city: ambientCG road/water-adjacent PBR + Poly Haven props; vehicle/boat/buildings via vetted Sketchfab CC0/CC-BY or accept stylised KayKit.
- Repo hygiene: `assets/CREDITS.md` + licence file per asset, download date, source URL, changes made.

## Sources (verbatim URLs used)
- https://github.com/microsoft/Microsoft-Rocketbox
- https://quaternius.com/packs/universalbasecharacters.html
- https://quaternius.itch.io/universal-base-characters
- https://quaternius.itch.io/universal-animation-library
- https://github.com/makehumancommunity/mpfb2/blob/master/LICENSE.md
- https://extensions.blender.org/add-ons/mpfb/
- https://kaylousberg.itch.io/kaykit-adventurers
- https://kaylousberg.itch.io/kaykit-forest
- https://kenney.nl/assets/mini-characters
- https://polyhaven.com/license
- https://polyhaven.com/a/fir_tree_01
- https://docs.ambientcg.com/license/
- https://github.com/dgreenheck/ez-tree
- https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400
- https://sketchfab.com/terms
- https://vibegamer.io/blog/free-low-poly-3d-models (licence checks dated 26 Nov 2026, secondary)
- https://lucky.graphics/learn/free-3d-models-commercial-use-guide-2026/ (QAL summary, secondary)
