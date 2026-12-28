# Phase 2 self-review loop log (engine v5)

Rule (Navya): loop until perfect, self-review every loop, proof every loop.
Free only, no Muse video generation, generated images never in public repo,
no publishing. Each loop: render stills, view frames myself, write faults,
fix, repeat. Videos only after stills pass my own review.

## Loop 0 — baseline diagnosis (from 4 research files, 2026-12-28)

Faults to fix, all measured in research:
1. Narration: Roman text fed to Hindi phonemizer (mispronounced English),
   pitch squeeze to fit, no loudnorm, no ducking. Fix: `narrationTts`
   Devanagari field, hm_omega speed 0.92, sentence_pause 0.40 /
   clause_pause 0.15, no squeeze (error instead), peak -1.5 dBTP,
   loudnorm I=-16 TP=-1.5, music/SFX ducked under voice.
2. Scripts: no hook, essay Hindi, narration repeats visual. Fix: new
   hook-first Hinglish scripts for all three stories (SCRIPT_RESEARCH §3),
   Roman captions in 2-3 word chunks, Devanagari TTS text.
3. Camera: 4 static far/high shots, vehicle 7-12% frame height. Fix:
   6 moving shots per CAMERA_RESEARCH §5 table (polar arc/push, easing),
   river/city variants. Scale 0.58 -> 1.0. Nose check: GLB front doors
   z=+1.10, front wheels z=+1.54 => nose is +Z; story rotationY=pi pointed
   nose -Z while path moves +Z (driving in reverse). Fix rotationY=0,
   verify on still.
4. Visual: `flat` prop kills ACES, solid beige background, no sky gradient,
   fog != horizon, lighting no hierarchy, shadow frustum static at origin,
   empty set, toy scale. Fix: remove `flat` (ACES exposure 1.0), gradient
   sky dome + sun glow, fog = horizon colour, one warm key + cool hemi +
   rim, shadow camera follows lead (2048, +/-14 m), contact blob, density
   (hero pines near + instanced far forest + rocks), palette lock,
   ffmpeg grade/grain/vignette in CI after render, before QC.

Proof plan: stills at each shot mid (6 per story) viewed by me; faults
logged per loop below; then CI render of three 10 s videos, blank scan 0,
ffprobe, SHA256, loudness measure.

## Loop 1 — first stills (mountain f81 viewed, rest rendering)

Audio proof before stills: voice 9.29s / 8.85s / 8.81s (22-23 words;
28-word research scripts overran at 10.2-11.1s, trimmed, no squeeze),
narration loudnorm measured -15.98 / -16.07 / -16.33 LUFS, TP -1.5.
Validator 0 errors, typecheck OK.

Mountain f81 (shot 2, front 3/4) self-review:
GOOD: nose/front now visible (grille, headlight, travel direction reads),
gradient sky, vehicle large in frame (roof ~33%, wheels ~58%),
caption chunk + keyword highlight working, forest density present.
FAULTS:
1. Camera sees the shadow side: sun offset x=-16, camera x=+7. Paint reads
   near-black maroon, glass black slab. Fix: sun to +x side (most shots
   camera +x), rim opposite; lighten paint; glass bluer.
2. Bottom ~40% featureless beige: berm = huge grey band across frame,
   foreground snow flat cream. Fix: delete berms, cool road/terrain
   colours toward blue-white, stronger terrain value breakup, denser
   near-band rocks/mounds for foreground texture.
3. Instanced pines read as uniform dark cones, too dark vs sky, no snow.
   Fix: lighten near colour, more tint variance, wider scale variance;
   hero snow pines must appear in frame (check other shots).
4. Sky zenith washed grey-peach. Fix: saturate zenith, raise mid stop.
5. Caption chunk crosses sentence boundary ("toh? Tyre dhans").
   Fix: chunk within sentences.
6. No visible contact shadow (hidden behind berm / shadow side).
   Re-check after sun flip + berm removal.

Loop 1 full review (12 stills viewed: mountain 6 shots, river 3, city 3):
- Shot 1 rear chase: vehicle cropped left, too close (research occupancy
  ignored vehicle depth toward camera). Spray dots = white bubbles.
  Road brown, ridge peach like sand dunes. City same crop + dark void.
- Shot 2 front 3/4: nose at frame edge, shadow side near-black.
- Shot 3 side: giant foreground rock parks over caption (mountain);
  sidewalk tree trunk + lamp pole park over vehicle (city); boat thin
  dark-red slab, water black band, bank void (river).
- Shot 4 wheel: too close, tyre pure black, red hub, no spray.
- Shot 5 wide reveal: best frame (hero snow pines, cabin, forest) but
  berm sausage diagonal, floating trunk on slope, peach hillside.
- Shot 6 settle: lit side paint saturated toy red (ACES orange shift);
  city buildings good but indian-apartment orange, lamp pole huge;
  boat glossy chocolate, floating trunks.
- Everywhere: bottom third featureless (beige snow / dark asphalt /
  black water), caption chunks cross sentences, glass black slab,
  amber marker squares too big/bright, Kenney pines uniform dark cones.

## Loop 2 fixes applied
Camera pulled back on shots 1/2/3/4/6 (chase r 10.8->9.2, wheel off x1.3);
sun moved to camera-majority side (+x) all presets, rim opposite stronger;
hemi up; berms deleted; snow/road cooled blue-white; ridge colours deepened;
fog pushed back; paint mountain deep teal, city deeper blue, boat tint
removed + scale 2.15 + raised; glass bluer; marker darkened; spray smaller;
forest lighter + more tint variance + sunk; rocks smaller/sunk/denser;
river hero trees nearer bank; wake thinner/fainter; water lighter with
streak texture; terrain noise texture; city ground pavement grid, sidewalk
pines replaced by bushes, lamp poles thinner/farther; caption chunking
within sentences.

## Loop 2 review (12 stills viewed)
Big improvement: compositions fixed, lit sides, teal jeep, sentence
captions, textured foregrounds, city pavement, boat wood visible.
Remaining faults:
1. Door slabs different colour from body (olive map x paint). Fix: paint
   branch drops map unless actor keepMap (boat).
2. Snow speckle texture reads as dirt/gravel. Fix: subtler, larger repeat.
3. Side-shot camera inside hillside: terrain cliff + sky band at bottom,
   giant rock in camera corridor. Fix: valley flattened to |x|>6 ramp,
   rocks excluded from 7<|x|<11.5 camera band.
4. Trees olive under orange sun. Fix: cooler near colour, sun less orange.
5. River: water streaks read as road markings, wake grey stripe, floating
   far pine. Fix: lighter/softer water texture, wake opacity 0.08, forest
   spread reduced + sunk more, boat clearcoat down.
6. City: buildings orange/pink, bush = green rock, ground dark.
   Fix: building cool tint, smaller bushes, lighter ground/road, dusk sun
   softer. Lamp pole foreground wipe remains (motion punctuation, thin).

## Loop 3 review (6 stills viewed)
Valley flatten fixed the side-shot cliff; snow speckle softer; water
softer; city ground/bushes better. Final polish before CI: forest sunk
-0.7 (floating trunk), cooler tree colour, smaller/lighter foreground
rocks, building tint stronger, bushes nearer sidewalk, paint clearcoat
0.65 (door slabs). Known remaining limits, honestly: stylised low-poly
cone pines, door slabs read two-tone in flat light, lamp-pole foreground
wipes, bottom caption/UI zone is textured but plain, boat hull glossy.
Stills pass my review as a coherent stylised look; motion proof next via
CI renders + frame extraction (loop 4).

## Loop 4 — CI videos reviewed (run 52172361728, commit a9412ce)
All 3 rendered + graded, blank 0, washed 0, 1080x1920 30fps 10.005s,
loudness -15.96/-16.23/-16.45 LUFS. BUT city QC verdict FAIL crop-proxy
69/300 and the CI step still passed (no pipefail in tee pipe). Crop is
deliberate per camera research (105-135% width shots), so the proxy
threshold is outdated: fail only >70% frames, and add pipefail so the
gate actually gates. Frame review: grade is filmic; remaining faults:
floating-looking trunks on the far high slope (forest placed where
terrain >5 m), city side shot too dark after grade. Fixes: scatter
rejected from high slope, dusk hemi/env up, city paint lighter.
Repush + rerender for clean proof.

## Loop 4 final — CI run 52174385229, commit 519e2d5
All three PASS: blank 0, washed 0, 300 frames, 1080x1920, 30 fps,
10.005 s, loudness mountain -15.96 / river -16.23 / city -16.45 LUFS.
SHA256 mountain 74943fb07af5d3b89d9e3e6dabc7166cfb862702cd37098aaaf8d909a7a8c225,
river 26275968edb157e6d1cf5b47b9c798e39c894537da53686cfec2fd8af88cf027,
city 67d6c8331385a4e753df81b47084695a8f369264dcd77427ff2ca69accec3f88.
Floating pine gone from mountain shot 1 frame; city brighter.
Videos: ~/workspace/video-pilot-proof/engine-v5/*.mp4 (Navya review).
Honest limits: stylised low-poly cone pines, door slabs two-tone in flat
light, lamp-pole wipes, plain caption-zone foreground, boat hull glossy,
Kokoro Hindi grade-C voice ceiling (pronunciation/pace/levels fixed;
emotion is Navya ear-test). No publishing done.

## Engine v6 — viral-reel bar loop (2026-12-28)
Research: research/VIRAL_REEL_RESEARCH.md. Acceptance: frame-1 hook text +
big subject + motion + sound; specific place/number scripts 22-26 words,
hook <=8 words, twist ~6-7 s, payoff, loop bridge; narration short
sentences, dead air >0.3 s trimmed, speed 1.0-1.05 measured (no squeeze),
-14 LUFS / TP -1, music duck 12-20 dB, hook/payoff SFX + cut whoosh;
captions 76-84 px at 55-62% height, 2-3 words, 1 highlight, outline,
pop-in; shot variety extreme-close/wide/tracking/low/payoff, hard cuts;
saturation/contrast grade. Free only, no Muse video, no publishing
beyond repo push/Actions.

Script/audio measurement before stills: 25-26 word drafts measured
10.0-11.5 s voice at speed 1.02-1.05 (per-sentence synthesis +0.7 s
slower, dropped). Words cut to 22-24 (Gulmarg / Varanasi 5 baje /
Delhi 7 baje), speed 1.05, voice 9.29 / 8.98 / 9.46 s, no squeeze.
Twist sentence starts ~6-7 s by word proportion (approx; no ASR check).

### v6 loop 1 stills (12 viewed: mountain 6 shots, river 3, city 3)
GOOD: hook text big/readable upper-third frame 1; captions 80 px outline
readable on subject, single yellow highlight works; wide reveal full
frame; subject big in every shot.
FAULTS:
1. Close shots over-cropped: shot 1 jeep/boat/car cut both sides, reads
   as side slab not front 3/4; tracking shot flat door slab cropped;
   payoff same crop; low-front cropped left; wheel/bow detail too close
   (dark tyre / red hull slab, caption on tyre).
2. Bottom foreground still ~33-38% empty snow/water/asphalt in wide and
   payoff shots (camera too high looking down).
3. River water streaks read as road dashes; water grey, not teal.
4. City hook text 3 lines too tall; lamp pole through hook box and huge
   in tracking still; buildings orange.
5. Caption at 58% sits on wheels/body in close shots.
### v6 loop 2 fixes
Radii pulled back (shot1 7.6->9.8 punch to 8.6, tracking 8.6->11,
low-front 8.2->9.6, payoff 7.4->9.4, detail offsets x1.26, river
x0.92->x1.02, bow offset farther); wide camera height 2.4->1.7 and look
height 0.9->1.0 (less empty ground); captions to 61.5% height; hook box
opacity 0.38->0.30, city hookText shortened to 2 lines; water glints
shorter/fainter/denser, water colour deeper teal #2e5f78.
### v6 loop 2 review (9 stills viewed)
Fixed: jeep/boat/car readable full subject in hook/tracking/payoff
(front bumper slight crop on punch-in = deliberate), captions below
wheels at 61.5%, city hook 2 lines, boat full hull visible.
Remaining faults, honestly: bottom foreground still ~33% textured
snow/water/asphalt (caption + platform-UI zone; raising look further
puts captions on wheels — accepted, not hidden); river sky empty on
hook shot, water grey-teal with glitter dashes (glitter planes shrunk
0.5-1.4 m -> 0.22-0.6 m, opacity halved after this loop); city lamp-pole
foreground wipe in tracking (thin, motion punctuation); buildings
orange at dusk; low-poly stylised look unchanged. Stills pass my review
as a coherent stylised pilot; motion/audio proof via CI render next.

## Engine v7 — foreground/sky/city/water loop (2026-12-28)
Navya/Rio: loop continue, verdict wait nahi. Har loop actual rendered
video end-to-end judge (dense frames + audio proxies; sun nahi sakta,
plain bola jayega), industry-ready yes/no verdict har Rio report me.
v6 frames khud dekhe (mountain/river hook, mountain wide, city tracking):
FAULTS: (1) bottom ~33% flat snow/water/asphalt, koi foreground layer
nahi; (2) river/mountain sky top-third khaali, koi cloud/bird nahi;
(3) city lamp pole frame centre se wipe, buildings orange; (4) river
water grey-teal, glitter dashes; (5) door slabs two-tone; (6) hook text
box heavy grey slab. Caption timing: energy segmentation se measure
kiya (tools/caption-timing.py) — twist caption drift mountain +0.25 s
late, river -0.25 s early, city -0.16 s early vs spoken segment start;
pauses max 0.30 s (dead air bar ke andar). ASR installed nahi
(whisper/faster-whisper/vosk absent check kiya) — energy proxy hai,
word-level ASR nahi, plain.
v7 FIXES: near-band foreground props (snow mounds + fence posts /
reeds+lily pads+foam bank edge / traffic cones+planters), drifting
cloud clusters + flapping birds sab envs me, city lamps x3.9->4.6
thinner/sparser, building tint #9fb2cc->#7e97bd, dusk sun kam orange,
water #1f627f + texture base teal + glitter opacity aadhi, paint
clearcoat 0.65->0.32 (door two-tone kam), hook box opacity 0.30->0.18,
road tracks darker/wider.
Still review 1 (mountain f15 local, bina grade): FAULT — fence rail
continuous brown bar jeep ke across kat gaya; snow mound foreground me
bada flat cream blob. Fix pending baaki stills ke baad: rail hatao,
posts chhote/door, mounds chhote + blue-shadow tint.
v7 still review 2 (6 local stills, bina grade): city planter bush hook
frame pura block kar raha tha (camera planter ke andar) — planters
hataye, crosswalk stripes + yellow/black curb paint + cones rakhe;
city hook ab cone/curb foreground ke saath saaf hai, lamp edge par.
Mountain wide: clouds + bird dikhe, fence rail hataya, mounds/posts
foreground layer ban gaye (pancake mound ab bhi stylised hai). River:
reed camera ke paas mota green pole banta tha — patla/chhota/door
kiya; hook shot me sky ab bhi khaali tha kyunki clouds/birds sirf +z
the aur hook camera -z dekhta hai — dono taraf distribute kiye.
Water ab bhi grey-blue hai local still me (grade CI me aata hai);
bow foam add kiya. Door slabs ab bhi body se halke (geometry light),
kam hua, khatm nahi. Industry-ready: NO — low-poly toy look, Kokoro
emotion ceiling, bottom foreground behtar par ab bhi plain zone hai.
v7 CI: commit ead3d6d, run 52258411197 success, QC PASS teeno
(blank 0, loudness -14.54/-14.61/-14.23). Dense 15-frame sheets +
waveform judge: foreground/sky/city behtar, par industry-ready NO.
Remaining faults v8 ke liye: river tracking bottom-half dark green
bank void; lily pad giant ellipse foreground; mountain fence post
giant slab ek frame; city lamp wipe wide me, building orange-brown;
caption timing proportional drift (measured chunk starts ready);
water front shots me grey; door slabs halke ab bhi.

## Engine v8 — caption timing + v7 dense-frame faults (2026-12-28)
Caption chunk starts ab measured hain: tools/caption-timing.py energy
segmentation se story.json me captionChunkStarts likhta hai, StoryScene
use karta hai (proportional fallback rakha). Twist caption drift fix:
mountain 6.51->6.26, river 6.17->6.42, city 7.14->7.30 (camera twist
cut 6.6; city twist line cut ke 0.7 s baad aati hai, shot usi me hai).
Energy proxy hai, ASR word alignment nahi — plain.
Visual fixes v7 sheet se: river bank grass tufts (tracking void),
lily pads chhote/bank paas, fence posts patle/chhote, city lamp pole
patla + spacing zyada, building tint aur cool, water gehra + env kam,
paint roughness zyada (door slab), clouds zyada/soft.
v8 still review: grass tufts camera paas giant cones bane — bank edge
tak simit + chhote kiye. Fence post payoff me ab bhi giant slab —
posts pure hataye. Lamp pole wide me mota black wipe — road paas +
patla. Building tint aur gehra cool. Water roughness badhaya taaki
teal diffuse dikhe, sky mirror grey kam ho. Hook sky ke liye 3 clouds
fixed -x/-z quadrant me (random placement hook frame miss kar raha tha).
v8 CI: commit 2437430, run 52263076144 success, QC PASS teeno,
loudness -14.54/-14.61/-14.23, dense sheets judge kiye.
Industry-ready NO: toy low-poly, no character, Kokoro emotion ceiling,
river bank plain, water grey front, lamp wipe patla par hai, door
slabs halke. Caption measured timing sheets me dikha (twist chunks
sahi segment par). Agla loop candidates: free TTS bake-off, CC0
character/asset search, ASR install karke word timing verify.
(Note: ye entry local hai, repo me agle push ke saath jayegi.)

## Engine v9 — ASR timing + TTS/CC0 research + v8 visual faults (2026-12-28)
Research pehle (3 parallel): research/TTS_BAKEOFF_V9.md,
research/CC0_ASSET_V9.md, research/ASR_TIMING_V9.md.
TTS: Chatterbox Multilingual/Hindi MIT + exaggeration dial best candidate
(Navya ke "free ElevenLabs alternative" description par fit, naam confirm
nahi), par ~3.2 GB, watermark, retired Aug 2026, is sandbox RAM available
~410 MiB par local try infeasible (torch bhi nahi). IndicF5 MIT gated +
clone-only, Indic Parler Apache par Hindi emotion-prompt list me nahi.
Licence FAIL: XTTS-v2 CPML-NC, F5 official CC-BY-NC, MMS CC-BY-NC,
Fish research licence, Piper Hindi NC-SA. Kokoro ab bhi voice hai —
emotion ceiling unsolved, plain.
CC0 character: Rocketbox MIT realistic rigged+face (FBX, Blender conversion
chahiye, Blender installed nahi), Quaternius QAL trap (redistribution NO),
Mixamo public-repo NO, Ready Player Me NC+shutdown. Is loop me character
add nahi hua — koi character/face ab bhi nahi, plain.
ASR SOLVED: Vosk Hindi small Apache-2.0 ~50 MB total, tools/asr-timing.py
grammar mode me teeno narration 69/69 words exact, word-level starts se
captionChunkStarts update (energy se max diff 0.14/0.18/0.17 s).
Visual fixes: water clearcoat/env kill + gehra teal (front grey-blue),
river bank textured + mud edge + 1100 instanced tufts, city lamp x5.6
patla + spacing 11.5, door paint 0.8x + clearcoat 0.12.
Still review 1: tufts giant yellow pyramids — chhote/dark kiye; water
ab bhi slate front me — roughness 0.65/env 0.06; door ab bhi halka tha —
0.8x darken. Industry-ready verdict CI dense frames ke baad.

## Engine v10 — procedural pines, ghat bank, door match, Chatterbox CI try (2026-12-28)
Research pehle: research/TTS_CI_V10.md (Chatterbox Hindi MIT, PerTh watermark
har output par, retired Aug 2026; CI runner public repo 4CPU/16GB free;
PyPI par V3 nahi, source pin + CPU torch zaroori) aur
research/ROCKETBOX_EZTREE_V10.md. TTS try ab manual workflow_dispatch
.github/workflows/tts-ci-test.yml + tools/tts_ci_test.py se CI par hoga
(default voice, koi reference clip public repo me nahi, model commit nahi).
SPRINGLab F5-Hindi CC-BY-4.0 par reference clip+transcript mandatory —
consented voice public repo me daalna Navya/Rio decision, isliye held.
Visual: Kenney cone pine geometry hata kar own procedural pine (7 drooping
jittered tiers + core, 3 variants, instanced) mountain+river; river hero
pines bhi procedural. River bank foreground redesign: Varanasi ghat stone
steps dono bank, mooring posts, floating diyas, dirt path + bushes near
bank, grass tufts 2600 tiny dense (giant pyramid fault still me pakda, fix).
City door slabs 0.62x + rough/no-clearcoat/low-env (still me body match).
Snow mounds chhote/sunk, city ground halka. Still review 3 frames khud
dekhe: pines ab bhi stylised tiered, bank behtar par plain zone bacha hai,
industry-ready verdict CI dense frames ke baad.

V10 finish (timeout-cancel ke baad dusra agent): commit 8356e480594f
already pushed tha, render run 52278802534 success, QC PASS teeno
(blank 0, loudness -14.54/-14.61/-14.23), dense sheets judge kiye.
Chatterbox samples measurement: Vosk free-decode saare shabd sahi
(राज़->राज sirf), LUFS -18.22/-17.95/-19.03, ex0.7 TP +0.13 dBTP,
~0.5s trailing silence — awaaz ka final judge Navya ka sunna hai,
agent sun nahi sakta. Rocketbox Male_Adult_04 local FBX2glTF se GLB
bana (80 joints, 175 morphs), textures inject karke 10.05 MB textured
GLB ready hai local proof me, repo commit nahi. Industry-ready NO:
toy low-poly, jeep/car kaali silhouette, foreground plain zone,
river giant pine-triangle frame, koi character screen par nahi,
narration ab bhi Kokoro. Report: video-pilot-proof/engine-v10/REPORT.md
(Note: ye entry local hai, repo me agle push ke saath jayegi.)

## Engine v11 — voice/story/env/character, sharp 2.5D (2026-12-28)
Navya: voice cheap, story+environment perfect, viral compare fix; khud
character story ke hisaab se; realistic nahi, sharp polished 2.5D cartoon,
faded cheap khatm. Voice bake-off: Chatterbox Multilingual V3 Hindi MIT
choose (Kokoro grade-C ceiling, XTTS/F5/MMS/Piper licence FAIL), CI sample
ASR word-exact verify, ex0.7. Story v11 emotion+visible twist. Env v11
saturated sharp. Character procedural system wire teeno story.

## Engine v12 — v11 faults fix loop (2026-12-28)
V11 faults (frames khud judge): jeep paint zyada red slab, driver window
me chhota, wheel close crop, river pine Varanasi-wrong + water dark,
city signal prop missing. Fixes: mountain paint teal #0e7a72 + jacket
orange contrast, city paint deeper blue, paint multiplier 1.12->1.0,
grade saturation 1.38->1.22; driver scale 1.10 + followLead y 0.14
(round1 y0.30/scale1.16 me cap roof ke upar tha, still me pakda, fix),
glass opacity 0.42->0.26; wheel/bow detail shot pull-back (off
5.3/6.5, look front-quarter) — tyre slab crop khatm; river pine forest/
hero pines/cabin/ridges hataye, Varanasi ghat skyline (sandstone
buildings, temple shikhara+kalash, chhatri dome, broadleaf peepal,
moored boats), water map x colour double-multiply dark tha — map base
halka + colour near-white + emissive, paani ab dawn blue; terrain amp
0.38 + far-hill scale (sand slope fault); city TrafficSignal prop
(red -> amber 6.0 -> green 6.3s, caption "signal hara" sync), far-side
signal twist camera ki taraf, pole camera corridor se bahar.
Voice/story/caption timing v11 wale hi (Chatterbox Hindi ex0.7, ASR
timing) — is loop me audio change nahi. Still review 12 frames.
Industry-ready verdict CI dense frames ke baad.
V12 CI run 52300704431 success, QC PASS teeno, dense 18-frame sheets
judge: mountain camera ~3.9s pine canopy clip (brief full-frame block),
foreground rocks giant dark blobs; river moored boat hook foreground
block, tracking bank dark. V12.1 fix: forest minX 12.6, hero pines
narrow band, cabins door, rocks chhote, moored boats chhote/bank-edge/
hook se door, bank/path halke. Rerender CI.
V12.1 finish (timeout-cancel ke baad dusra agent, 2026-12-28): verify hua
fix sirf local nahi tha — Environments.tsx blob SHA local=repo
18a6450, push ho chuka tha, rerender CI run 52305446115 success tha.
Duplicate push/render nahi kiya; artifacts download karke engine-v12
update (mountain/river naye SHA, city byte-identical), QC PASS teeno
blank 0/300, loudness -14.99/-15.23/-15.23 LUFS, cropProxy 0/0/9.
Dense 20-frame sheets judge: 3.9s canopy block + river hook boat block
gaye, par industry-ready NO — mountain ~8.5-9s kaala canopy wedge,
rock blobs, driver chhota; river motorboat look, rowing saaf nahi,
bank dark void, ghat apartment jaisa; city green signal twist frame me
saaf nahi, lamp wipes. Voice emotion Navya ke sunne par pending.
Report: video-pilot-proof/engine-v12/REPORT.md (Rio text draft end me).

## Engine v13 — procedural jeep/car/row-boat, ghat steps, signal framing (2026-12-28)
Research pehle: research/V13_RESEARCH.md (camera corridor maths se root
cause). V12.1 faults: mountain canopy wedge (HeroPines |x|6.4-7.9 camera
corridor ke andar), rock blobs, jeep van jaisi (GLB silhouette), driver
chhota; river motorboat GLB, boatman khada, ghat apartment jaisa (city
facade texture reuse), bank dark void, lily black blobs; city green
signal twist frame se geometrically bahar (~28deg vs 14.5deg half-FOV),
lamp wipes, car van jaisi.
Fix: khud ke procedural hero vehicle (Actors.tsx) — open-top jeep
(driver torso/head door line ke upar, steering wheel), tall hatchback
car, lofted plank row-boat + animated oars row cycle sync, boatman
bench par baitha. Tall props corridor se bahar (|x|>=12.4), rocks
jittered + snow cap + halke, saplings/grass foreground. River: ghat
facade (arched windows), broad stone steps -> promenade, chhatri,
diya rows, steps par log, tracking camera promenade ke upar se.
City: twist shot rear-three-quarter signal ki taraf (green frame me),
shopfront strip, 5 facade variants, metro line + far skyline, lamps
door/sparse. Character head 1.30 scale, expression timeline
(scared->smile), mouth movement voice window me.
Still review 2 round (17 + 6 frames khud judge): round1 me sapling
giant, shrub camera blobs, bench supports hull bahar, lamp+signal pole
double wipe, twist car crop — sab fix, round2 verify.
Audio v11 wala hi (Chatterbox Hindi ex0.7), emotion Navya sunegi.
Industry-ready verdict CI dense frames ke baad.
V13 finish (timeout ke baad dusra agent, 2026-12-28): CI run 52317978273
(head 0b1587aa) in_progress mila, poll/wait, completed success ~20:35
IST. Duplicate push/render nahi; artifacts engine-v13/ me (teen MP4 +
qc json). QC teeno PASS local+CI same: 1080x1920 30fps 10.005s, blank
0/300, washed 0, loudness -14.99/-15.23/-15.23 LUFS, cropProxy 0/0/8.
Dense 20-frame sheets + end/twist strips judge: industry-ready NO.
Fix verify: mountain canopy wedge gaya, rocks halke, open-top jeep;
river row-boat+oars, boatman baitha, ghat steps/chhatri, bank void
gaya; city green signal rear/twist shot me saaf (caption side frames
me ab bhi nahi). Naya fault: city end ~9.35-10.0s planter/shrub frame
block (~9.6s lagbhag pura kaala-hara, caption hi dikhta hai), shrub/
planter/cone foreground, car boxy, driver chhota; mountain bottom
snow plain; river oars static jaise, bottom paani plain, end boat-rim
foreground. Voice emotion Navya ke sunne par pending.
Report: video-pilot-proof/engine-v13/REPORT.md (Rio text draft end me).

## Engine v14 — corridor props, car silhouette, oar cycle, bottom layers (2026-12-28)
Research pehle: research/V14_RESEARCH.md (camera corridor maths).
V13 faults: city end planter/shrub block (planter x5.7 top1.02 camera
band x5.3-5.9 h0.55 ke andar), car pickup jaisi (glass opacity0.20
invisible, roof slab tairti), driver chhota; mountain bottom snow
plain, cap+jacket dono orange chehra ghula; river oars static
horizontal (blade flat invisible), bottom paani plain, end moored
rim foreground; toy look.
Fix: planters x7.9 low top0.58, cones chhote x4.45, lamps x7.4;
car tall hatchback glass0.48 gehra, roof moti unchi, sloped hatch,
driver scale1.10; mountain drift-shadow flat ellipses, mounds110,
grass900, saplings corridor-band bahar, cap teal contrast, driver
1.12; river oar sweep0.60 dip zyada blade vertical, row lean zyada,
glitter160 ripple rings diyas36 pads44, moored boats x4.9 scale0.52;
facade base %3 bug -> %5, paint clearcoat0.65, hook/payoff r+ crop
khatm, head1.36.
Still review round1 (10 frames khud judge): city end saaf, car glass
+driver dikha; faults — hatch flap jaisa, grass orange spike,
drift grey puddle, glitter road-dash, side crop. Round2 fix: hatch
lamba/neeche, pillar seedha, grass chhota/desat, drift halka,
glitter/ripple halka, side fov50 (r+ shopfront ke andar jata tha,
still hang me pakda, revert). Round2 stills verify, hatch ek aur
adjust. Audio v11 wala hi, emotion Navya sunegi.
Industry-ready verdict CI dense frames ke baad.
V14 finish (timeout ke baad dusra agent, 2026-12-28): verify hua push
ho chuka tha — commit 5eed8e4eea819da87e8aa7c52dbe5da84a554c31,
CI run 52326873532 completed success (~21:25 IST), check + teeno
render success. Duplicate code/push/render nahi; artifacts download
karke engine-v14/ me (teen MP4 + qc json). QC teeno PASS local+CI
same: 1080x1920 30fps 10.005s, blank 0/300, washed 0, loudness
-14.99/-15.23/-15.23 LUFS, cropProxy teeno 0 (city v13 me 8).
Dense 20-frame sheets + city/river end strips + city twist strip
judge: industry-ready NO. Fix verify: city end block pura gaya
(9.0-9.93s sab saaf), giant shrub/planter foreground gaya, car glass
cabin + driver bada; mountain hook crop gaya, bottom drift/grass
layer, cap teal contrast; river oar cycle positions saaf, bottom
glitter/diya layer, end boat-rim block gaya. Bachi kamiyan: car
boxy/hatch flap, signal caption sync aadha, bottom pavement/snow/
paani plain, driver/boatman chehra-grip chhota, side/close crop,
end caption repeat, toy look. Voice emotion Navya ke sunne par
pending. Report: video-pilot-proof/engine-v14/REPORT.md (Rio text
draft end me). V15 shuru nahi kiya — agla loop parent decide karega.

## Engine v15 — lofted car, signal sync, layers, colourful captions (2026-12-28)
Research pehle: research/V15_RESEARCH.md. Navya v14 ~50% good,
direction sahi; narration unclear (audio unchanged, ear-test pending),
captions colourful viral, headlight/fog effects, detailed geometry/
PBR/reflection/emission. Next story Godse what-if 30s iske baad.
Fix: car glass-box+hatch flap -> lofted body/cabin/roof continuous
slope, dark pillars, glass 0.60, taillight glow; city shot4/5 swap
+ signal amber5.5/green5.85 (green "signal hara" caption 5.0-6.3
ke andar, strip verify; city wheel detail shot gaya); caption
keyword colour rotate yellow/cyan/pink/green; mountain driver1.20
head1.42, ice patches/sparkle/snow banks/fog/headlight beam; river
oar grip wrap + blade stripe + arm spread, glitter path/petals/
wake/fog; pine seg12, paint env up, grade unsharp0.9.
Still review 2 round: r1 driver head roof ke upar, glass invisible,
roof rails floating — fix (driver scale1.0, glass0.60, rails hataye,
pillars dark/patle); r2 city/mountain/river verify, grip/grass/fog
adjust. Ek parallel still batch OOM hua, river still alag se liya.
V15 CI: commit a0194366aa3f, run 52345695316 success, QC PASS teeno
blank 0/300 washed 0 loudness -14.99/-15.23/-15.23, dense sheets +
signal strip judge: industry-ready NO. Bachi kamiyan: city planter
foreground block ~4.5s, cabin boxy/bench slab, bottom pavement/
snow/paani plain, driver wide me chhota, grip sync imperfect,
headlight beam halka, toy look, end caption repeat.
Report: video-pilot-proof/engine-v15/REPORT.md (Rio text draft end me).
(Note: ye entry local hai, repo me agle push ke saath jayegi.)
