# Engine v15 research — v14 faults root cause + fix plan (2026-12-28)

Method: v14 dense 20-frame sheets khud judge (city/mountain/river) +
code/geometry inspection. Free only, no Muse video generation, no new
external asset, audio unchanged (Chatterbox Hindi ex0.7, emotion Navya
ke sunne par pending — claim nahi).
Navya visual target: polished sharp 2.5D, faded/cheap nahi; detailed
geometry, PBR textures, reflections, emission/glow use karo taaki real
lage. Fully realistic zaroori nahi.

## 1. City car boxy + hatch flap/ramp (priority 1)
Root cause (sheet + Actors.tsx Car): cabin ek bada glass BOX hai
(1.54w x 0.78h x 2.30, vertical sides), roof flat slab, aur hatch alag
panel rot -0.55 jo boot ke upar flap/ramp jaisa tairta hai. Silhouette
me koi taper/curve nahi — chaukor cabin + flat bonnet = boxy toy.
Fix: car body ko lofted geometry banao (boat hull jaisa section loft):
- Lower body loft: sections z 2.2 (nose, neecha) -> 1.5 bonnet ->
  0.9 beltline -> -1.9 tail; har section half-profile (bottom, side,
  shoulder, top edge) mirrored ring; width/height profile se bonnet
  slope, shoulder crease, tail taper continuous — koi alag flap nahi.
- Cabin glass loft: beltline y~1.0 se roof y~1.78, upar jaate hue
  width taper (1.50 -> 1.24), windshield slope z 0.95->0.45, hatch
  slope roof peeche z -0.9 se tail z -1.95 tak ek hi continuous
  surface (glass), pillars usi slope par thin paint strips.
- Roof panel loft ki top strip (paint) glass ke upar, kinare rounded
  profile se. PBR: paint clearcoat 0.65 + env 0.85, glass clearcoat 1
  env 1.2 opacity 0.46 (driver dikhe), chrome trim strip emissive
  halka, headlight/taillight emission + glow sprite (pehle se hai,
  taillight glow add).
- Wheel arch dark discs + fender lip torus rakho; door outline/handle
  nayi width par adjust.

## 2. Signal-caption sync aadha (priority 1)
Root cause (timing maths): caption "Phir signal hara..." chunk start
5.0 s, end 6.3 s (captionChunkStarts ASR-measured). Us window me
camera detail shot (5.2-6.6 s, front-side close) hai — signal gantry
camera ke peeche, frame me geometrically aa hi nahi sakta. Green 6.3 s
par hota hai jab caption "gaadi bhaag nikli!" (6.3-7.2) chal raha hai
aur rear twist shot 6.6 s se aata hai. Sync aadha isliye.
Fix: city shot table me shot 4/5 swap —
- 5.2-6.6 s: rear-three-quarter signal shot (az 18->12, r 10.2->9.8,
  h 2.0->1.85, look +2.2z): signal z14 housing (x2.65,y3.88) lead
  z11.6-15.8 par frame upper-centre me rehta hai (angle ~12 deg above
  axis, half-FOV 24 deg — andar hai); signal z26 bhi frame me.
- 6.6-8.4 s: low front power shot (az 162->152): "gaadi bhaag nikli!"
  caption par car camera ki taraf, driver smile (expression 6.6 s).
- Signal phase: red -> amber 5.5 s -> green 5.85 s, taaki green
  "signal hara" caption window (5.0-6.3) ke andar frame me dikhe.
  Pehle shots (hook/wide/side) me signal red dikhta rahega — story
  "gaadi ruki kyun" ke saath sahi.
Trade-off plain: city ka wheel detail shot jayega (mountain/river me
detail shot rahega). Audio whoosh cuts 5.2/6.6 par hi hain — cut
points nahi badle, sirf shot content swap.

## 3. Mountain bottom snow plain + driver chehra/haath chhota
Root cause: bottom ~40% foreshortened snow; drift ellipses halke,
grass orange spikes (rang saturated, akeli cone), koi reflection/
sparkle layer nahi. Driver scale 1.12, head 1.36 — r~9 m par chehra
chhota; steering wheel r0.205 chhota, haath us par saaf nahi.
Fix (corridor-safe: flat ya 0.3 m se neecha):
- Ice patches: flat glossy ellipses (roughness 0.12, env 1.3,
  halka blue) — reflection layer, wipe impossible.
- Snow sparkle: chhote emissive-white points flat snow par (glitter).
- Road-edge snow banks: lambe low rounded banks x +-3.45, top ~0.28,
  blue-shadow tint — foreground leading line.
- Grass: rang desaturate (#8a7a4a family), unchai kam, cluster feel
  ke liye count wahi par patla.
- Driver scale 1.12 -> 1.20, followLead y 0.16 -> 0.10 (roll bar
  2.02 ke neeche head rahe — still me verify); head scale 1.36 ->
  1.42 teeno; steering wheel r 0.205 -> 0.23, rim mota.

## 4. River oar grip saaf nahi + bottom paani plain
Root cause: oar handle end x ~+-0.35, patla shaft (r0.032), haath
chhote, kurta orange par haath ghul jata hai; shaft rang hull/water
se alag nahi. Bottom paani: glitter road-dash jaisa, koi sun-path
reflection nahi, petals/foam layer nahi.
Fix:
- Handle grip wrap: inner 0.55 m dark wrap cylinder r0.048 — haath
  wahi pakde, contrast saaf. Shaft halka rang (#b08a58), blade par
  painted stripe (teal) taaki blade padhe.
- Row arm pose: shoulder z-spread zyada (hands x ~+-0.34 handle par),
  elbow amplitude wahi cycle sync; haath scale thoda bada (Hand
  group 1.15) teeno characters — grip/steer dono saaf.
- Sun glitter path: warm emissive flat ellipses ki band (x -2..2
  biased), opacity varied — dawn reflection.
- Marigold petals: orange/yellow chhote flat discs clusters me
  drift karte hue; foam streaks hull ke peeche V-wake (flat, animated
  opacity) — bottom layer gehra.
- Water texture glints chhote/zyada contrast; diyas wahi.

## 5. Toy low-poly -> sharp polished 2.5D (teeno)
- Geometry detail: car loft (upar), pine tier segments 9 -> 12,
  character head 1.42 + haath 1.15.
- PBR/reflection: paint env 0.7 -> 0.85, glass env 1.2, ice/puddle
  glossy reflection, water glitter path, wet road puddles env 1.2
  pehle se — count 30 -> 40 city bottom pavement layer ke liye.
- Emission/glow: taillight glow sprite, signal lamp glow pehle se,
  shopfront sign emissive 0.18 -> 0.30, streetlight halo wahi.
- Grade: unsharp 0.7 -> 0.9 (sharpness), saturation 1.22 wahi
  (faded nahi, over-saturated bhi nahi).

## Acceptance (dense sheets par judge, kamiyan pehle)
1. City: car hatchback silhouette continuous (hatch flap nahi),
   "signal hara" caption frames (5.0-6.3 s) me green signal frame
   me; driver chehra close me saaf.
2. Mountain: bottom snow me ice/sparkle/bank layer; driver bada,
   chehra/haath steering par saaf; hook crop nahi.
3. River: haath grip wrap par saaf, blade stripe padhe; bottom
   paani me glitter path + petals + wake layer.
4. QC: 1080x1920 30fps, blank 0/300, washed 0, loudness band me
   (audio unchanged). Industry-ready plain YES/NO — expected ab bhi
   NO (stylised 2.5D, character/voice emotion ceiling), test ko
   test bolna.

## Addendum (Navya v14 verdict, 2026-12-28 raat)
V14 ~50% good, direction sahi. Narration ab bhi unclear (audio is
loop me change nahi — voice emotion/clarity Navya ear-test pending,
claim nahi). Captions colourful viral-style: keyword colour chunk ke
saath rotate (yellow/cyan/pink/green), white base + outline readable.
Headlight + fog effects: headlight beam cones + ground light pool
(jeep/car), ground fog banks mountain/river (river dhundh story ke
saath sync). Next story (Godse what-if 30s) is version ke baad —
is loop me shuru nahi.
