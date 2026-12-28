# ENV V11 — environment perfect / viral-reel compare loop

Date: 2026-12-28 | Free only, no Muse video gen, images repo ke bahar (out/ local)
Scope: sirf `src/components/Environments.tsx` (+ ye report). Stories/audio/workflows/Actors/StoryScene untouched.
Method: v9 dense sheets + v10 local stills (out/v10/*-150.png) dekhe, phir local
`remotion still --gl=swangle` baseline (out/v11-before/, scale 0.5, frames 45/150/270
teeno stories), faults list, code fix, wahi frames dobara (out/v11-after/), khud dekha.

## Viral bar (research/VIRAL_REEL_RESEARCH.md §6 + VISUAL_RESEARCH.md §2)
Full frame, foreground/mid/background layers har shot me, hero sabse bada +
sabse bright/warm, ek palette, strong light direction, atmosphere/depth,
khaali sky/ground ka bada hissa = empty = scroll-past. Low-poly chalega,
"toy/sasta" nahi chalega.

## Faults — v9 sheets + v10 stills me jo dikha (before)

### Teeno me common
1. **Bottom ~35% foreground void.** Camera low hai, isliye frame ka neeche
   wala teesra hissa sirf ground plane hai — snow speckle / brown-green
   bank bands / bade pavement slabs. Near-camera occluder/parallax layer
   nahi hai, isliye depth flat lagta hai. Viral bar ka sabse bada miss.
2. **Sky khaali.** Top ~30% flat peach/cream gradient; clouds ya to dikhte
   nahi ya safed pancake ellipse (v9) bante hain. Sun glow frame me aata
   hi nahi (sun azimuth camera ke peeche/side). Birds kaale floating
   tick/artifact jaise dikhte hain (v10 mountain-150 top-right).
3. **Hero shade me kaala, background hero se bright.** Sun side-back hai,
   camera-facing side par sirf hemi 0.48-0.56 + env 0.32-0.4 — jeep/boat
   lagbhag silhouette. Viral bar: hero warm/bright, background peeche.
4. **Fog bahut door se shuru** (near 28-34 m) — tree rows ke beech aerial
   perspective nahi, saari rows ek hi value par chipki hui, depth layers
   alag nahi padhte.
5. **Ground texture = ganda speckle.** noiseTexture ke 2px high-contrast
   dots snow par grey gandagi, pavement par daag jaise padhte hain;
   pavement grid tile 4.6 m ka hai isliye foreground me giant slab lines.

### Mountain (Gulmarg snow)
6. Procedural pines olive/khaki, upar barf bilkul nahi — snow scene me
   sookhe ped; silhouette ab bhi repetitive pointed cone rows, trunk
   dikhta nahi (sink + patla bark), ped horizon line par chipke hue.
7. Snow mounds safed pancake ellipse banke foreground me tairte hain.
8. Road/tracks snow me ghul gaye — leading line nahi, jeep kis par hai
   padha nahi jaata. Long safed shadow streaks foreground par ajeeb.

### River (Varanasi dawn)
9. Tracking shot bottom 40% = do flat horizontal bands (brown dirt path +
   green bank), hard ruler edges. Ghat steps gap segment me frame se
   bahar, isliye v10 ka main fix is shot me dikha hi nahi.
10. Grass tufts ab bhi sparse toy pyramids; bushes flat blobs.
11. Water kaala band — dawn reflection/glitter padha nahi jaata, boat ke
    neeche contact kamzor. Pine forest Varanasi ke liye story-wrong bhi
    hai (species badalna is loop ke scope se bada hai, note kiya).

### City (Delhi dusk)
12. Foreground pavement giant slabs + speckle; curb/road marking frame
    ke neeche wale hisse me hai hi nahi.
13. Buildings murky orange-brown/grey slabs, dusk hai par ek bhi lit
    window nahi, streetlight glow frame me nahi — sheher "band" lagta
    hai. Lamp pole left edge par vertical wipe.
14. Overall value murky brown-grey, contrast kam, hero aur background
    ek hi dark value me ghule hue.

## Fixes — sirf Environments.tsx (v11)
1. **Light:** hemi 0.48-0.56 -> 0.62-0.68, env 0.32-0.4 -> 0.42-0.5,
   sun +0.2-0.3, naya low cool bounce-fill opposite sun (snow/water
   bounce) — hero ka shade side black se upar. Zenith gehra
   (golden #5d84b8, dawn #6390bc, dusk #3d4c78), sky shader me warm
   horizon band + wider sun glow.
2. **Fog/depth:** fogNear 28-34 -> 18-22, fogFar 95-115 -> 80-92 —
   tree rows ab value layers me alag padhti hain.
3. **Sky:** sphere-pancake clouds hata kar 16 soft radial-gradient
   sprites (opacity 0.13-0.26, haze/cloud band); birds chhote
   (0.88 -> 0.55 m wing), halke rang, unche — artifact nahi lagte.
4. **Ground texture:** 2px high-contrast speckle -> soft bade blotches
   + faint grain (noise/pavement/water teeno). Pavement repeat 26 -> 64
   (~0.94 m slabs, giant grid khatm), joint alpha 0.34 -> 0.20.
5. **Pines:** vertex colours baked — deep green tiers, dark underside,
   mountain variant me tier-tops par patchy snow dusting. Instance
   colour ab sirf brightness/distance-cool multiplier. Bark mota
   (0.035/0.075 -> 0.05/0.11), sink 0.7 -> 0.35, scale/lean variance
   zyada. Mountain me hero pines + forest 260 -> 300, snow-pine GLB
   8 -> 5 chhote (cauliflower kam).
6. **Foreground depth (main):** naya instanced ShrubBand (mountain
   snow-loaded shrubs, river bank, city hedges), DryGrass snow me
   340 tufts, snow drifts elongated/sunk/blue-tint (pancake khatm),
   road snow-berms leading lines, rocks sunk/flattened/chhote
   (gem-look khatm), city puddles (glossy dusk reflection) + road
   edge lines.
7. **River:** ghat steps low profile (top ~0.64 -> ~0.37 m) + stone
   texture + wet bottom step + posts patle/chhote; dirt path brown
   stripe -> worn-grass, patla; grass tufts 2600 -> 4200 unche/gahre;
   reeds 60 -> 110 lambe; water #0a4258 rough 0.65 env 0.06 ->
   #17607a rough 0.34 env 0.55 clearcoat 0.3 (teal + sky reflection);
   glitter 40 -> 64 zyada visible; diya flame chhota (egg-yolk khatm).
8. **City:** procedural facade mid-rise blocks dono side (diffuse +
   emissive lit windows ~38%, balcony slabs, rooftop water tanks) —
   GLB apartments peeche far skyline (minX 14 -> 25) halke cool tint;
   streetlight halo sprite; ground/road rang gehre, contrast zyada.

## Iteration 2 — pehle after-stills khud dekhe, naye faults fix kiye
Pehli after round (out/v11-after/) me khud pakde gaye regressions:
- Pine snow zyada: ped safed/sunehre banded cone, green gayab ->
  snow sirf tier-top par patchy (threshold 0.74, max 0.55).
- Dry grass sunehre spikes, shrubs bade boulder/cushion, grass tufts
  phir toy pyramids (camera ke paas wale giant) -> sab chhote, patle,
  camera corridor se door band me cap kiye.
- Ghat slab tracking shot me boat ko block kar raha tha -> steps aur
  neeche/bahar, stone texture noise (pavement repeat dense grid tha).
- Water front shot me grey mirror slab -> env 0.55 -> 0.3, rough upar.
- Bark mota narangi -> patla, gehra. Facade windows bade/blown ->
  chhote, dense, emissive kam.

## Navya ka verdict (2026-12-28, loop ke beech me aaya)
**Ekdam realistic nahi chahiye. 2.5D visual — cartoon dikhe to bhi
achha dikhe, vector polishing, sharpness sab achhe se. Hamara output
bahut faded aur cheap lag raha hai.**
Matlab bar realistic nahi, **sharp polished 2.5D** hai: saturation,
contrast, sharp edges, clean shapes; faded wash khatm. Viral 2.5D
compare par judge karo, photo-real par nahi.

## Iteration 3 — faded/cheap khatm (2.5D polish)
- Sky/lighting saturated: zenith gehra neela (golden #3f6fb4, dawn
  #4a86c2, dusk #35477e), mid/horizon garam saturated, sun rang
  #ff9e57/#ffab63/#ff9a5c intensity upar, hemi thoda neeche
  (contrast), HDRI env wash 0.42-0.5 -> 0.32-0.38, fog thoda peeche
  taaki midground ka rang na dhule.
- Palette saturated clean shapes: pine emerald (#1e5c40 family),
  snow/rock/road-track gehre, river bank green + water teal #0a6a8c,
  facade bases gehre garam, windows emissive santulit.
- Sharpness: texture anisotropy 4 -> 8, facade canvas 256x512 ->
  384x768, cloud haze opacity aur kam (wash kam).
- Boat contact: story path y=0.3 par boat paani se upar float kar
  raha tha — water level 0.06 -> 0.18 uthaya (foam/diya/pads/glitter
  saath), ghat ab paani ke hisaab se neeche padhta hai.
- City tracking foreground: hedges/puddles camera-road beech wale
  band me laye, hedges aur flat.

## Final stills khud dekhe — verdict (plain, bada claim nahi)
Stills: out/v11-before/ (baseline 45/150/270), out/v11-after/,
out/v11-after2/, out/v11-final/ + out/v11-final2/ (final code).
Sab scale 0.5, --gl=swangle, local hi — repo me images nahi gayi.
Typecheck: `npx tsc --noEmit` PASS har iteration par.
Push nahi kiya — parent karega. Sirf Environments.tsx + ye report badle;
stories/audio/workflows/Actors/StoryScene untouched.

Jo sach me behtar hua (before -> final, same frames):
- Faded wash kam: sky ab gehra neela -> garam narangi gradient hai,
  pines emerald saaf shapes, city dusk me lit windows + lamp glow,
  saturation/contrast teeno scenes me upar. 2.5D clean-shape direction
  sahi hai, realistic banne ki koshish nahi ki.
- Foreground void kam: snow berms/drifts/shrubs, river bank texture,
  city hedges/puddles/crosswalk — bottom-third ab har frame me kuch
  padhta hai, pehle jaisa khaali plane nahi.
- Ground speckle/gandagi khatm, pavement giant grid khatm, cloud
  pancake khatm, bird artifact chhota, boat paani par baitha hai.

Jo ab bhi perfect NAHI hai (Navya ko yehi dikhega):
1. Hero (jeep) shade side ab bhi gehra kaala — paint Actors.tsx me hai,
   environment light se itna hi utha; background hero se bright hai.
2. River tracking foreground ab bhi band-band hai (ghat slab neeche
   hua par dark strip bacha hai), front shot me paani grey-blue slab
   padhta hai, Varanasi me pine forest story-wrong hai.
3. City facade windows grid zyada bada/narangi dominate karta hai,
   tracking foreground pavement ab bhi plain hai.
4. Mountain snow foreground lavender-smooth hai, texture kam hai.
Verdict: v10 se saaf behtar, faded-cheap kam hua, par "environment
perfect / viral-ready" ab bhi NAHI bol sakte. Agla loop: hero light/
paint (Actors scope), river bank redesign camera-height ke hisaab se,
facade window scale, snow foreground texture.
