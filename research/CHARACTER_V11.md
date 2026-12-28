# CHARACTER_V11 — apna procedural character system (story ke hisaab se)

Navya ki direction (2026-12-28): characters hum khud build karenge, har story
ke hisaab se. Ekdam realistic nahi chahiye — polished 2.5D cartoon: clean
shapes, bold colors, bada readable face/expression, sharp feel, faded cheap
look khatm. Free only; Muse video generation use nahi hua. Koi external
character asset nahi — sab geometry code se banti hai, isliye har story apna
character sirf data se define kar sakti hai.

## Files

- `src/components/Character.tsx` — character builder + animations +
  `CHARACTER_PRESETS` (mountainDriver / riverBoatman / cityDriver).
- `src/core/types.ts` — `CharacterConfig`, `CharacterAnimation`,
  `CharacterSpec` add hue. Voice type parent ka badla hua jaisa tha waisa
  preserve hai; Environments/stories/audio/workflows touch nahi hue.
- Stills: `out/character-test.png` (3 story characters close-up),
  `out/character-poses.png` (steer/walk/row/scared). Temporary test
  composition render ke baad delete kar di gayi; story props me kuch nahi
  ghusaya. Push nahi kiya.

## Config schema (story data)

```ts
interface CharacterConfig {
  skin: string;                       // hex
  hairStyle: 'short' | 'side-part' | 'wavy' | 'bun' | 'bald';
  hairColor: string;
  outfit: 'jacket' | 'kurta' | 'shirt';
  outfitColor: string;
  outfitAccent?: string;              // collar/hem/cuff/pocket trim
  innerColor?: string;                // open jacket ke neeche shirt
  bottom: 'pant' | 'dhoti';
  bottomColor: string;
  headwear: 'none' | 'cap' | 'turban';
  headwearColor?: string;
  height?: number;                    // 1 = ~1.72 m, clamp 0.85–1.12
  build?: number;                     // width, clamp 0.82–1.25
  beard?: boolean; moustache?: boolean; glasses?: boolean;
  shoeColor?: string;
}
interface CharacterSpec {             // story wiring ke liye ready
  config: CharacterConfig;
  animation: CharacterAnimation;
  position?: Vec3; rotationY?: number; scale?: number;
}
```

Usage: `<Character config={...} animation="steer" t={frame / fps}
position={...} rotationY={...} />` — character +Z face karta hai (engine
forward), origin pairon ke neeche ground par. Optional props:
`expression: 'neutral'|'smile'|'scared'`, `mouthOpen: 0..1` (baad me
lip-sync ke liye).

## Character build (capsule-toy nahi)

- Torso lathe profile (waist/chest/shoulder taper, elliptical cross-section)
  + shoulder cap; jacket me open-front inner panel, zipper edges, collar,
  lapels, flap pockets, hem band, cuffs; kurta lamba flare, mandarin collar,
  placket+buttons, hem band, side slits; shirt collar, placket+buttons,
  chest pocket, short sleeves.
- Dhoti wrap + pleat + fold lines + accent hem, sandal straps; pant taper +
  belt/buckle (sirf shirt ke saath), shoes sole+upper+toe+heel.
- Head bada/readable (2.5D): skull+jaw+cheeks+ears, eyes white/iris/pupil/
  highlight, brows, nose, smile/O mouth, optional beard/moustache/glasses.
  Hair dome+side panels+fringe per style; cap dome+brim; turban wraps+knot.
  Headwear ke neeche hair fringe poke nahi hota (loop me fix kiya).
- Arms shoulder→elbow→wrist tapered segments, sleeve fraction outfit ke
  hisaab se (jacket full, kurta 3/4, shirt short); hand palm + 4 tapered
  fingers + thumb, curl grip ke liye. Legs hip→knee→ankle tapered.

## Animations (frame-driven, deterministic, t = frame/fps)

Sab poses `t` (seconds) se pure function hain — koi randomness nahi, har
frame exact repeat hota hai. Blink (~3.4 s cycle) + breathe har animation
me chalta hai.

| Animation | Pose |
|---|---|
| `idle` | breathe, halka sway, head look, blink |
| `walk` | leg stride + knee bend + counter arm swing + bob + lean |
| `steer` | seated, dono haath wheel rim par (wrists solved: rim centre ~(0,1.0,0.46), radius 0.21), steering sway, head scan, grip curl |
| `row` | seated, 2.4 s cycle: straight-arm reach to oar handle → pull hands to chest, torso rock |
| `wave` | right arm up, forearm wave, smile, head tilt |
| `point` | right arm forward, index straight baaki curled, left hand hip par |
| `scared` | dono haath upar/out palms forward, crouch, lean back, O mouth, brows up, tremble |

Seated seat heights (parent wiring ke liye): `steer` hips ~0.62 m,
`row` hips ~0.54 m — seat/bench wahi rakho, character position ground par
hi rakho (root khud neeche hota hai).

## Story mapping suggestion

| Story | Preset | Config summary | Animation |
|---|---|---|---|
| mountain-jeep | `CHARACTER_PRESETS.mountainDriver` | teal jacket + mustard trim, cream inner, dark pant, rust cap | `steer` |
| river-boat | `CHARACTER_PRESETS.riverBoatman` | orange kurta, cream dhoti, beard+moustache, side-part hair | `row` |
| city-road | `CHARACTER_PRESETS.cityDriver` | blue shirt, dark pant, wavy hair | `steer` (ya `wave`/`point` hook shot me) |

Presets sirf starting point hain — story JSON me config override karke har
character alag skin/hair/outfit/colors le sakta hai, code change bina.

## Loop log (khud dekha, fix kiya — 3 rounds)

1. Pehla still: cap/turban ke neeche hair fringe poke, shoulder pads bade,
   dhoti skirt-apron, kurta dhoti ke andar ghusa, jacket inner panel apron
   jaisa, belt jacket ke neeche gold stripe, face googly, scared T-pose,
   point ka left hand hip par nahi. → sab fix: headwear ke neeche sirf
   side/back hair, cap brim bada, turban wraps contrast, shoulders chhote,
   kurta flare dhoti ke upar, pleat sirf non-kurta, belt sirf shirt, head
   bada + eyes flat + iris bada, bold saturated colors, scared arms upar.
2. Parent feedback: steer haath wheel par nahi, row oar grip door. Wrist
   positions math se solve kiye (steer rim 9/3 o'clock, row reach/pull
   handle targets), grip ke liye hand rotation add kiya, steering sway
   kam kiya taaki haath rim par rahen. Front view me forward arms
   perspective se latke lagte hain, isliye poses still 3/4 view me hai —
   engine camera bhi zyada tar 3/4 hi hai.
3. Final stills dobara dekhe: dono haath rim par, oar shaft grip par,
   walk stride readable, scared expression clear, teeno outfit alag
   pehchane jaate hain. Typecheck (`tsc --noEmit`) clean.

## Limits (honest)

- Ye polished 2.5D cartoon hai, realistic nahi — Navya ki clarification ke
  hisaab se yahi target hai, lekin final verdict Navya ka hoga, stills
  dekh kar. Video me motion kaisa lagega ye abhi test nahi hua (sirf
  stills); story me wire karke ek short render dekhna baki hai.
- Face stylised hai: eyes bade, cheeks halke bulge, beard ke saath mouth
  kam dikhta hai. Outline asli inverted-hull outline nahi hai — sharp feel
  bold colors + dark trims se aata hai; scene lighting faded hogi to
  character bhi faded lagega, isliye environment lighting ke saath ek
  combined still check karna chahiye.
- Dhoti ke neeche shin skin dark tone me boot jaisa pad sakta hai front
  view me; kurta ke saath dhoti zyada tar dhaka rehta hai.
- Haath ke fingers simple hain (ek segment + tip), individual finger
  animation nahi; grip curl + hand rotation se kaam chalta hai.
- Female/child variants, saree, uniform, helmet jaise outfits abhi nahi
  hain — config schema me naye outfit type add karke badhaya ja sakta hai.
- Character abhi kisi story me wire nahi hai (parent ke paas hai wiring);
  vehicle ke andar baithana, seat/wheel/oar props engine side se aayenge.
