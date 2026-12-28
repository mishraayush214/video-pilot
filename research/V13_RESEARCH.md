# Engine v13 research — v12.1 faults root cause + fix plan (2026-12-28)

Method note: root causes below are from v12.1 dense sheets + code/geometry
inspection (camera corridor maths from StoryScene shot table, prop
placement ranges in Environments.tsx, GLB node/material inspection).
No new external asset, no paid anything, no Muse video generation.
Voice unchanged (Chatterbox Hindi ex0.7, emotion Navya ke sunne par).

## Camera corridor (the maths behind half the faults)
Lead moves z -4 -> 26 (mountain/city), boat z -3 -> 19. Shot table camera
offsets: x in [-8, +10.8], z offset in [-10.2, +9.1], height 0.38-1.85.
Any tall prop with |x| 2.5-11.5 in z -14..35 will eventually sit between
camera and subject or clip the lens. Every v13 placement is checked
against this corridor; tall props go |x| >= 12.4 or stay below 0.6 m.

## Mountain
- Canopy wedge ~8.5-9 s: HeroPines at |x| 6.4-7.9 are dead inside the
  corridor; end shot camera x~6.0, z lead+7 passes under a hero pine,
  unlit DoubleSide canopy underside = black wedge top-right.
  Fix: HeroPines minX 12.4, snow-pine GLB scatter minX 12.6 (was 8).
  Near band keeps shrubs/rocks/grass/saplings (all < 0.9 m).
- Rocks = black oval blobs: detail-0 icosahedron, y-squash 0.42-0.75,
  sunk, blue-grey in shade side. Fix: jittered detail-1 geometry,
  vertex-colour snow cap, lighter warm grey, less squash, env up.
- Jeep = boxy van: suv-four-door GLB is a long slab-sided SUV; no
  procedural tweak fixes its silhouette. Fix: own procedural open-top
  jeep (short bonnet, upright windshield, roll bar, spare wheel,
  headlights, grille, wheel arches). Open top also solves driver
  visibility: torso + head above door line, steering wheel prop.
- Driver chhota: only head/shoulders in window band at r~9 m.
  Fix: head scale 1.13 -> 1.30 (2.5D stylised), bigger eyes/brows,
  build up, saturated jacket, steering wheel + seat/headrest.
- Bottom snow plain: drifts too subtle. Fix: stronger blue-shadow
  drifts, snow saplings x 3.2-5.2, denser/taller dry grass, light rocks,
  darker tyre tracks; look height 1.0 -> 1.12 shrinks ground share.

## River
- Boat = motorboat: boat.glb is a wooden runabout (windshield, deck).
  Fix: own procedural row-boat — lofted plank hull, gunwale rim,
  3 benches, bow/stern decks, painted stripe, two oars on oarlocks
  animated on the same 2.4 s cycle as the character row pose
  (reach/pull), blade splash rings. Boatman seated on bench
  (followLead y was +0.35 = standing on deck; correct seated offset
  computed from bench height).
- Ghat = apartment blocks: city facade texture (lit window grid) reused
  on sandstone boxes. Fix: ghat facade texture (arched dark windows,
  cornices, few warm lit), broad stone steps x 5.0-9.4 rising to 1.75 m
  promenade, chhatri pavilions, diya rows on step edges, small people
  figures on steps, lamp posts on promenade (|x| 10.6, thin).
- Bank dark void in tracking: camera x~10.5 h0.75 over flat dark bank.
  Fix: river camera table custom — tracking h 2.3 over promenade
  looking down across steps to boat; wide/hook/end heights raised so
  camera never sits inside steps/promenade.
- Lily pads black blobs: dark green circles in shade. Fix: lighter
  greens, notched pad shape, smaller, near bank only, lotus buds.
- Moored boat deck slab foreground (end shot): deck box removed,
  rim + benches only, lower profile.

## City
- Green signal not in twist frame: geometry, not timing. Twist shot
  camera front of car (z lead+9) looking back; right-side signal faces
  -Z (away), far-side signal at x-4.65 z17 is ~28 deg off-axis vs
  ~14.5 deg horizontal half-FOV at 9:16. Fix: city twist shot becomes
  rear-three-quarter looking ahead past the car to the signal
  (az 28->18, h 1.8, look ahead +3) so green lamps face camera in
  frame upper area while caption says "signal hara" (6.3 s chunk,
  green from 6.3 s — sync already correct).
- Lamp wipes: poles x+-5.3 inside corridor + 1.9 m halo sprite.
  Fix: x+-6.6, spacing 14 alternating, halo 1.15 m / opacity 0.22,
  pole slightly thicker so it reads as a pole, not a black slab.
- Car boxy van + driver chhota: same GLB. Fix: own procedural hatchback
  (sloped bonnet/boot, cabin narrower than body, glass band, mirrors,
  headlights/taillights, hubcaps), glass opacity 0.18, driver head up.
- Buildings repetitive: 3 facade variants same grid. Fix: 5 variants
  (base colour + window grid + lit ratio vary), width/height variance,
  shopfront strip at |x| 11.5 with coloured sign boards + awnings,
  planters with shrubs on sidewalk, cones fewer/farther from caption.

## Character (teeno)
Head 1.30 scale, eyes/brows/mouth bigger, expression timeline from
StoryScene (mountain scared -> smile at twist, river/city neutral ->
smile), subtle mouth movement in voice window. Story-wise own-built
characters only (Navya instruction) — no external character asset.

## Acceptance (judge on dense sheets, kamiyan pehle)
1. Mountain end frames: no canopy wedge; rocks light/natural; jeep
   reads jeep not van; driver face/torso readable; bottom has interest.
2. River: row-boat + oars rowing visible in side/detail shots; boatman
   seated; ghat steps/chhatri/diyas read Varanasi; no dark bank void;
   pads green not black.
3. City twist frames (6.6-8.4 s): green signal clearly in frame;
   lamp wipes thin/rare; car reads car; buildings varied.
4. QC: blank 0/300, washed 0, loudness in band (audio unchanged).
Industry-ready verdict plain yes/no after sheets — expected still NO
(toy-adjacent 2.5D), test ko test hi bolna hai.
