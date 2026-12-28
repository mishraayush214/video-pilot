# Effects / PBR / Glow research — Navya direction 2026-12-28 22:20 IST

Navya ke words: detail geometry, PBR texture, reflections, emission glow,
alag-alag effects sab use karo jisse real lage. Saath me purani direction:
polished sharp 2.5D, faded cheap nahi, voice cheap fix, story perfect,
environment perfect, character story ke according.

## Industry-ready verdict (v14, current proof)
**NO.** v14 report (~/workspace/video-pilot-proof/engine-v14/REPORT.md):
low-poly toy look, boxy car, bottom 35-40% plain, character face/emotion
industry level nahi, voice emotion Navya ke sunne par pending.
Ye report usi ka next-loop plan hai, naya render claim nahi.

## Code audit — asli gap (verified by grep, 2026-12-28)
1. **Bloom hai hi nahi.** Story data me `effects.bloom: 0.32` hai
   (stories/*/story.json, types.ts:59) lekin src/ me EffectComposer /
   Bloom ka ek bhi use nahi. `@react-three/postprocessing` ^3 aur
   `postprocessing` 6.39.6 package.json me installed hain, unused.
   Isliye saare emissive (diya, lamp, signal, tail-light, window)
   sirf bright colour hain, glow/spill zero — Navya ka "emission glow"
   wala point exactly yahi hai.
2. **PBR maps pade hain, lage nahi.** public/assets me snow-diff.jpg,
   snow-nor.jpg, snow-rough.jpg hain lekin src/ me normalMap /
   roughnessMap / aoMap ka zero use. Ground/road/building sab
   procedural CanvasTexture (flat colour pattern) + roughness scalar.
   Isi se surface faded/flat lagti hai — light padti hai par
   per-pixel detail nahi milti.
3. **Reflections aadhe hain.** HDRI environment hai
   (useAsset.ts useHdriEnvironment, snowy-hillside.hdr, intensity 0.35)
   aur car paint/glass MeshPhysicalMaterial clearcoat hai
   (Actors.tsx:27-58, 96-97). Lekin: envMapIntensity zyada tar
   0.25-0.5 (bahut kam), water clearcoat 0.3 roughness 0.42
   (Environments.tsx:1176) — paani par diya/boat ka reflection nahi,
   wet road reflection nahi, koi reflector/SSR nahi.
4. **Geometry detail kam hai jahan camera close hai.** flatShading
   15 jagah, cone pines, boxy car cabin, lollipop trees (v14 faults).
   Detail wahi chahiye jahan shot close hai: car body panels/wheels,
   boat planks, character face/hands; background simple chalega
   (viral 2.5D me bhi background stylised hota hai, hero sharp).
5. **Tone/colour:** ACES exposure 1.0 hai (StoryScene.tsx:16), par
   koi grade/vignette/grain/SMAA pass nahi. Antialias true hai.
   Faded look ka ek hissa yahi hai: contrast/saturation grade nahi.

## Research findings (sources)
- Bloom sahi tareeka: EffectComposer + Bloom mipmapBlur,
  luminanceThreshold=1, sirf emissiveIntensity>1 + toneMapped=false
  wale pixels glow karein, baaki scene sharp rahe. Composer lagte hi
  renderer tone mapping band ho jata hai, isliye ToneMapping effect
  last me lagana padta hai warna colours washed/faded ho jayenge.
  https://svilenkovic.com/3d/r3f-postprocessing
  https://threejsresources.com/guides/post-processing
- PBR map set: map (sRGB) + normalMap (linear, OpenGL nor_gl) +
  roughnessMap (linear, G channel) + aoMap; roughness scalar 1 rakho
  taaki map decide kare. Poly Haven / ambientCG dono CC0, free.
  https://www.hectal.in/3d-web/topic/phase-6/pbr-texture-maps
  https://docs.mint.gg/guides/poly-haven-ambientcg-and-cc0-pbr-material-presets-wood-concrete-metal-grass-guide
- Version pin sahi hai: postprocessing 6.39.6 three r187 tak support
  karta hai, repo me three 0.187.0 pinned hai — peer conflict nahi.
  (svilenkovic, upar wala link)

## Viral compare (kya alag hai)
Viral 2.5D reels: hero subject sharp + saturated, background simple
par colour-graded, har light source ke aas-paas glow, captions bold,
hook frame 1. Hamara v14: hero aur background ek jaise flat, glow
zero, bottom band plain, grade nahi — isliye "faded cheap" padhta hai.
Fix ka order isiliye: pehle glow+grade (poori frame ka feel), phir
hero PBR/detail, phir environment PBR.

## Implementation plan (next loop, ek-ek karke test)
1. **Post chain (sabse bada asar, sabse kam code):** StoryScene me
   EffectComposer: Bloom (mipmapBlur, threshold 1, intensity story
   data ke effects.bloom se), Vignette halka, HueSaturation/
   BrightnessContrast halka grade, ToneMapping ACES last, SMAA.
   Risk: Remotion preserveDrawingBuffer + composer = blank frame
   risk (purana 177/300 wala bug). Isliye pehle 1 still + 3s test,
   every-frame blank scan zero, tabhi full render. CI swangle par
   render time measure karke report.
2. **Emissive audit:** diya/lamp/signal/headlight/tail-light/window
   emissiveIntensity 2-3 + toneMapped=false (kuch pehle se hain),
   baaki surfaces threshold 1 ke neeche rakho taaki snow/sky glow
   na kare.
3. **PBR wiring (existing assets pehle):** snow ground/road par
   snow-diff + snow-nor + snow-rough, repeat/anisotropy 8, normalScale
   halka. Phir CC0 naye maps (licence file ke saath registry me):
   asphalt (city), wood planks (boat/ghat), stone (ghat steps),
   bark (trees). Har map 1K, taaki CI render slow na ho.
4. **Reflections:** envMapIntensity hero par 0.8-1.1, environment
   par 0.5; water roughness 0.15-0.25 + clearcoat 0.6 taaki diya
   glow paani par dikhe; city road halka wet look (roughness 0.35)
   signal/lamp reflection ke liye. Asli SSR/reflector baad me,
   pehle ye sasta wala test.
5. **Detail geometry (hero only):** car panel lines/door handles/
   wheel arch trim, boat plank geometry + rim, character face/hands
   bada close shot me. Background geometry nahi badhana (render time).
6. **Voice/story/character:** v11 Chatterbox Hindi audio abhi chal
   raha hai, emotion Navya ke sunne par pending — bina sune change
   claim nahi. Story hook/twist/loop structure v6 se hai, end caption
   repeat v14 fault hai, agle loop me end line vary karo.

## Test protocol (har step)
Still A/B pehle (bina/ke saath), phir 3s, phir 10s teeno story.
Every-frame blank scan zero, washed check, loudness, dense frame
sheet se khud judge: industry-ready yes/no plain. Ek step fail to
wahi ruk ke fix, agla step nahi.

## Limits plain
Ye sab mil ke bhi look polished 2.5D hi rahega, photorealistic nahi —
free low-poly assets ki ceiling hai. Glow+PBR+grade se faded/cheap
khatm hoga, toy silhouette poori tarah nahi. Voice emotion agent
sun nahi sakta, Navya ka verdict pending hai.
