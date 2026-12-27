# Camera Research — Cinematic Vehicle Angles for Vertical 1080×1920

Research only. Engine read: `src/core/StoryScene.tsx`, `src/core/types.ts`,
`src/components/Actors.tsx`, `src/components/Environments.tsx`,
`stories/mountain-jeep/story.json` (same camera pattern in city/river stories).
Context: Navya rated camera angle −800. This file gives exact, code-ready
preset specs to replace the current ones.

---

## 1. Diagnosis: why the current camera fails (measured from code)

Current `hero-arc` (StoryScene.tsx:16-22), lead-relative offsets, lookAt
`[leadX, 0.95, leadZ+0.4]`, vehicle scale 0.58:

| Shot | Offset | Dist | Height | Pitch | vFOV | hFOV @9:16 | Vehicle height in frame |
|---|---|---|---|---|---|---|---|
| 1 | [6.8, 2.7, −12.5] | 14.3 | 2.7 | 7.0° down | 40 | 23.1° | ~11% |
| 2 | [13.5, 2.5, 0.6] | 13.6 | 2.5 | 6.5° down | 38 | 21.9° | ~12% |
| 3 | [8.4, 3.3, 14.5] | 16.9 | 3.3 | 8.0° down | 40 | 23.1° | ~9% |
| 4 | [−12.5, 6.8, −15] | 20.4 | 6.8 | 16.7° down | 44 | 25.6° | ~7% |

(Vehicle ≈ 2.9 long × 1.16 wide × 1.1 high at scale 0.58; see §2.
hFOV = 2·atan(tan(vFOV/2)·9/16) — Three.js `fov` is the **vertical** FOV [3].)

Five compounding faults:

1. **Too far + too high = toy/drone look.** Camera sits 2.3–6× the vehicle's
   height, always looking *down* 6–17°. Hero vehicle work is the opposite:
   camera at headlight/beltline height (~0.5–1.1 m on a real car), looking
   level or slightly *up*; chest height or above "flattens shape, shows roof —
   avoid for hero" [5][6]. A low angle (below the subject's eyeline, pointing
   up) is what makes a hero read powerful/grand [7].
2. **Vehicle is a thin band in a tall frame.** It fills only 7–12% of frame
   height; ~85% of the 1920 px is empty sky/road. The code comment claims
   "35–55% frame width" — that is a landscape intuition. In 9:16 the width is
   the scarce dimension and height is abundant, so framing must be budgeted
   in **frame-height % and deliberate width crop**, not whole-car width (§3).
3. **No movement inside a shot.** Despite the name `hero-arc`, the offset is
   constant per shot — the camera is rigidly glued to the lead actor. The only
   motion is background passing + a 11 Hz, 0.015-unit sine shake (invisible at
   14 units, and single-axis). Real automotive shots are defined by the move:
   low 3/4 front → skim fender → trailing rear, or a locked-speed parallel
   track [1][2]. A static offset + hard cut reads as a slideshow with jumps.
4. **Dead-centre framing, no look/lead room.** lookAt is the vehicle centre
   every shot, so the vehicle sits mid-frame with equal empty space fore/aft.
   Composition basics: subject on a third, open space in the direction of
   travel/look (lead room), horizon off the middle [8][9].
5. **Shot lengths are narration-length, not edit-length.** 3.0/2.5/2.5/2.0 s
   static holds. Adverts/short films average a new shot every ~2.3–2.9 s and
   short social ads far faster (median mean shot 0.83 s in one 48-ad corpus);
   ad shots typically run 1–3 s with a 1.5–2 s final hold [10][11][12]. Four
   *static* angles in 10 s is slow; six *moving* shots is not.

Adjacent faults found while reading (not camera, but they sabotage it):

- **Vehicle scale 0.58 vs a metre-scale environment.** The GLB is already
  real-size (wheel centres x ±0.87, y 0.44; bumpers z ≈ ±2.49; doors x ±1.0 →
  ≈5.0 long × 2.0 wide × 1.85 high). Road tracks are at x ±0.85, cabins
  2.4 wide, streetlights 4.4 high — all metre scale. At 0.58 the SUV is a
  1.1 m toy on a 3.6 m road and its wheels don't sit in the tracks.
  **All specs below are in metres at actor scale 1.0.** If scale stays 0.58,
  multiply every radius/height/look offset by 0.58 — but fix the scale.
- **Nose direction check (P0).** Model front is +Z (front doors z +1.10,
  front wheels z +1.54), story sets `rotationY: π` and path moves +Z — that
  points the nose −Z while travelling +Z, i.e. possibly driving in reverse.
  Verify on a still before implementing; specs below assume **forward = +Z**
  (direction of travel), rear chase camera at −Z, front camera at +Z. If the
  nose really is −Z, fix rotationY, don't flip the camera spec.
- **Speed.** Path is 13 units/10 s = 1.3 m/s ≈ walking pace at scale 1.0;
  wheel spin `t*3.4` rad/s doesn't match travel speed either
  (ω should be v/r = 1.3/0.44 ≈ 3.0, and v itself should rise). Camera moves
  below create parallax, but a longer path (35–50 m over 10 s; road is 52 long)
  is what sells speed. Builder's call — flagged, not specced here.

---

## 2. Lens / FOV equivalents for 9:16 (do this maths once, correctly)

Three.js `PerspectiveCamera.fov` is vertical FOV; horizontal follows from
aspect [3]: `hFOV = 2·atan(tan(vFOV/2) · aspect)`, aspect = 0.5625.

Equivalent focal length, stated convention: **full-frame sensor in portrait,
cropped to 9:16** (20.25 × 36 mm used), so `f_eq = 18 / tan(vFOV/2)` mm.
(Rectilinear angle-of-view formula `2·atan(d/2f)` per [4].)

| Three.js vFOV | hFOV @9:16 | f_eq (portrait FF crop) | Feel / use |
|---|---|---|---|
| 32 | 18.3° | 63 mm | Tele compression, side track variant |
| 36 | 20.7° | 55 mm | Mild tele, clean profile |
| 42 | 24.4° | 47 mm | Wheel/detail, hero |
| 46 | 26.9° | 42 mm | Side tracking (default below) |
| 48 | 28.1° | 40 mm | Front 3/4 hero, wide reveal |
| 50 | 29.4° | 39 mm | Front 3/4 arc |
| 52 | 30.7° | 37 mm | Low rear chase (speed, leading lines) |
| 55 | 32.6° | 35 mm | Widest sane; beyond this nose balloons |
| 60+ | 36°+ | ≤31 mm | Action-cam distortion — avoid for hero |

Key points:

- Current vFOV 38–44 is **not** the problem by itself; the distance paired
  with it is. FOV + distance together set subject size; FOV alone sets
  perspective compression. An 85 mm landscape hero [1][5] becomes vFOV ≈ 24°
  in portrait crop and needs ~2× the distance for the same framing — in this
  CG corridor (|x| < 14 clear) that pushes the camera into the scatter.
  vFOV 42–52 (≈37–47 mm eq) at 7–9 m gives the same subject size with more
  background parallax and speed. Reserve vFOV 32–36 for a deliberate
  compressed side-track variant at r ≈ 13–15 m.
- Never change FOV mid-shot by more than ~2° (slow zoom creep only); cut
  between FOVs instead. Zooming is not a substitute for the dolly/arc move.

## 3. Hero framing rules, translated to a vehicle in 9:16

Evidence base: thirds/headroom/lead-room [8][9], vertical stacking and
safe zones [9], automotive hero geometry [1][5][6].

1. **Stack, don't spread.** 9:16 negative space lives above/below. Compose
   three horizontal bands: sky/mountains (top ~30%), vehicle (middle),
   road foreground + captions (bottom). Horizon on the upper-third line
   (~33% from top), never dead middle [8][9].
2. **Vehicle screen budget (hero shots):** roofline at 30–40% from top,
   wheels/contact patch at 58–68%, vehicle height 23–30% of frame height.
   Caption block currently occupies roughly y 71–81% (paddingBottom 360) and
   platform UI eats the bottom 15–20% / top 8–10% [9] — wheels must clear
   ~70%. Achieve placement with lookAt height 0.70–0.80 m (below vehicle
   centre), **not** 0.95; verify on stills (§6).
3. **Crop is mandatory, budget it.** A whole 5 m car side-on at 80% frame
   width needs visible width 6.25 m → at vFOV 46 that's r ≈ 13 m and the car
   is ~13% of frame height: the current failure. Cinematic vertical instead
   crops: front 3/4 and side shots run **105–135% of frame width** (tail or
   far end exits frame; nose + front wheel never crop), rear chase 70–85%,
   and only the wide reveal shows the whole vehicle (45–60% width, 11–15%
   height — small *on purpose*, environment is the subject) [1: wide
   environmental = vehicle 10–20% of frame].
4. **Lead room:** lookAt offset 0.6–1.2 m ahead of the vehicle centre along
   +Z shifts the vehicle back in frame, leaving open road in the travel
   direction [8]. In side tracking the leading edge sits near a vertical
   third [1]. Check on stills which screen side travel reads toward; flip
   the look Z sign if the space ends up behind the vehicle.
5. **Height = attitude.** 0.30–0.45 m (hub height): aggressive, wheels loom
   [1][5]. 0.55–0.80 m (headlight/beltline): hero default [1][5][6].
   2.0–4.5 m: only the wide reveal, and only after low shots have earned it.
   Pitch should be −4°…0° (looking slightly up/level) on every hero shot;
   positive pitch-down >5° outside the reveal = drone/toy, reject.
6. **Azimuth = story.** 30–45° off the front/rear axis shows face + flank in
   one frame (the 3/4 hero) [1][5][6]; ~15–20° off rear axis = chase with
   road leading lines converging ahead; 80–100° = profile/speed; hub-height
   close = detail. Dead-on front/rear and dead profile are punctuation, not
   defaults — none in the 10 s spec below.

## 4. Movement & easing rules

- **Every shot moves.** Minimum: 12–25° azimuth arc *or* 15–25% radius
  push/pull *or* both, over the shot. Arc in polar coordinates (azimuth,
  radius, height), never xyz-lerp (the chord cuts the corner and the distance
  visibly dips mid-move).
- **Easing:** push-ins and arcs ease *out* into the cut or settle
  (fast start, gentle arrival — `Easing.out(Easing.cubic)` character);
  pull-back reveal eases *in-out*; tracking/chase keep near-constant relative
  velocity with only the push component eased — a full ease-in-out on a chase
  makes the camera surge and stall against the vehicle. Linear reads robotic;
  shaped velocity reads physical [13]. No overshoot/bounce on camera, ever.
- **Cut on action/beat**, keep travel direction consistent across cuts, and
  keep the point of interest at a similar screen position between consecutive
  shots so the eye doesn't hunt [12]. Side flips (left-rear → right-front)
  are fine at hard cuts if world travel direction never reverses.
- **Shake:** delete the 11 Hz sine. If texture is wanted: two-axis,
  0.7 Hz + 1.1 Hz, amplitude ≤0.02 m, only on chase/wheel shots, fading out
  over the last 0.3 s before the cut. Gyro-stabilised calm is the commercial
  look [2]; shake is not a substitute for a move.
- No motion blur exists in this renderer; speed comes from parallax
  (foreground road edge / spray / posts passing), wheel spin synced to travel
  (ω = v/r), and background rate — not from shake or FOV pumping.

## 5. Exact preset spec — 10 s, 6 shots, 30 fps (300 frames)

Conventions: forward = +Z; azimuth 0° = directly behind vehicle, +90° = right
side (+X), 180° = directly in front. Offset from lead centre:
`[r·sin(az), h, −r·cos(az)]`. All units metres at actor scale 1.0
(multiply r/h/look by actor scale if scale ≠ 1). look = offset from lead
centre. Occupancy = projected vehicle width / visible width at look distance
(>100% = deliberate crop, §3.3); height % = 1.85 m / visible height.

| # | Time (frames) | Shot | Azimuth | Radius | Height | vFOV | look | Offset start → end | Occ. W / H |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 0.0–1.8 (0–54) | Low rear chase, push-in | −18° → −12° | 7.6 → 6.2 | 0.55 → 0.45 | 52 | [0, 0.70, 1.0] | [−2.35, .55, −7.23] → [−1.29, .45, −6.06] | 73→76% / 22→26% |
| 2 | 1.8–3.6 (54–108) | Front 3/4 hero arc | 138° → 122° | 9.2 → 8.8 | 0.65 → 0.80 | 50 | [0, 0.75, 0.3] | [6.16, .65, 6.84] → [7.46, .80, 4.66] | 103→117% / 22→23% |
| 3 | 3.6–5.2 (108–156) | Side tracking, drift past profile | 78° → 102° | 9.0 → 8.6 | 0.75 → 0.70 | 46 | [0, 0.75, 0.8] | [8.80, .75, −1.87] → [8.41, .70, 1.79] | 121→131% / 24→26% |
| 4 | 5.2–6.4 (156–192) | Wheel close, low push | — (wheel-locked) | 2.76 → 2.12 from wheel | 0.35 → 0.30 | 42 | [0.87, 0.44, 1.54] (front-right hub) | [2.70, .35, 3.60] → [2.30, .30, 3.10] | wheel 74→96% W, 42→54% H |
| 5 | 6.4–8.2 (192–246) | Wide reveal, crane pull-back | −32° → −38° | 13 → 18 | 2.0 → 4.5 | 48 | [0, 0.80, 1.2] | [−6.89, 2.0, −11.02] → [−11.08, 4.5, −14.18] | 62→48% / 15→11% |
| 6 | 8.2–10.0 (246–300) | Front 3/4 hero settle (packshot) | −140° → −134° | 8.8 → 8.2 | 0.55 → 0.50 | 48 | [0, 0.75, 0.4] | [−5.66, .55, 6.74] → [−5.90, .50, 5.70] | 111→126% / 24→26% |

Per-shot notes:

1. **Rear chase (hook).** Lowest-energy framing that still reads speed: road
   edges converge ahead of the vehicle, spray at the rear wheels, mountains
   stacked above. Push-in eases out; do not arc across the centreline.
2. **Front 3/4 arc.** The face shot: grille/headlight + full flank, arc
   16° toward profile so surfacing light moves. Tail may exit frame right/
   left at the end; nose and front wheel stay in. This replaces the current
   shot 1, which was this angle from twice as far and 2 m too high.
3. **Side tracking.** Camera locked to vehicle speed, drifting 24° through
   profile — background parallax is the speed cue. Foreground occluders
   (city streetlights x ±3.4, snow banks x ±2.15) will wipe through frame:
   welcome as speed punctuation, but check no occluder parks on the vehicle
   at the cut points; shift shot phase if one does.
4. **Wheel close.** Hub-height, parallel-ish to the spoke plane [1]. 1.2 s
   insert only — detail shots die if held. Spray/snow must be visible here;
   if the spray system reads weak, this is the shot that exposes it.
5. **Wide reveal.** The only high/wide shot, placed at 6.4 s after four low
   shots have established the hero — now smallness reads as "vast place",
   not "toy". Ease in-out; height gain (2.0→4.5) matters more than radius.
6. **Hero settle.** Opposite front corner from shot 2 (fresh flank), slow
   push easing out to a near-hold for the last ~0.4 s — the frame Navya
   screenshots / the loop point. Caption-safe: wheels above 70% line.

Cut rhythm: 1.8/1.8/1.6/1.2/1.8/1.8 s — inside the 1–3 s ad band [12],
near the 2.3–2.9 s advert average once movement inside shots is counted
[10], far from the 0.83 s social-ad median [11] because narration must stay
readable. Background/angle visibly changes every ≤1.8 s.

### Implementable shape (drop-in replacement for PRESETS)

```ts
type CamShot = {
  until: number;                 // fraction of scene duration (cut point)
  az: [number, number];          // degrees, 0=behind, 90=right, 180=front
  r: [number, number];           // metres from lead centre (× actor scale)
  h: [number, number];           // camera height, metres (× actor scale)
  look: [number, number, number];// offset from lead centre (× actor scale)
  fov: number;                   // Three.js vertical FOV
  ease: 'out' | 'inOut' | 'track';
  off?: [[number,number,number],[number,number,number]]; // wheel shot override
};
const VEHICLE_10S: CamShot[] = [
  {until: 0.18, az: [-18, -12],  r: [7.6, 6.2],  h: [0.55, 0.45], look: [0, 0.70, 1.0],  fov: 52, ease: 'out'},
  {until: 0.36, az: [138, 122],  r: [9.2, 8.8],  h: [0.65, 0.80], look: [0, 0.75, 0.3],  fov: 50, ease: 'inOut'},
  {until: 0.52, az: [78, 102],   r: [9.0, 8.6],  h: [0.75, 0.70], look: [0, 0.75, 0.8],  fov: 46, ease: 'track'},
  {until: 0.64, az: [0, 0],      r: [0, 0],      h: [0.35, 0.30], look: [0.87, 0.44, 1.54], fov: 42, ease: 'out',
   off: [[2.70, 0.35, 3.60], [2.30, 0.30, 3.10]]},
  {until: 0.82, az: [-32, -38],  r: [13, 18],    h: [2.0, 4.5],   look: [0, 0.80, 1.2],  fov: 48, ease: 'inOut'},
  {until: 1.01, az: [-140, -134],r: [8.8, 8.2],  h: [0.55, 0.50], look: [0, 0.75, 0.4],  fov: 48, ease: 'out'},
];
// per frame: local = (progress - shotStart) / (shot.until - shotStart)
// k = ease(local)  // out: 1-(1-x)^3 ; inOut: x*x*(3-2x) ; track: 0.35x + 0.65*(1-(1-x)^3)
// az/r/h = lerp(start, end, k); off = [r*sin(az), h, -r*cos(az)] (or lerp shot.off)
// cam = lead + off*scale ; lookAt = lead + look*scale   (scale = actor scale, target 1.0)
```

Variants (same table, retune only): **river/boat** — keep azimuths, raise
h by +0.3, r ×1.15, drop wheel shot for a bow/wake close; **city** — vFOV
−4 per shot (compression against buildings), r ×1.1, watch streetlight
occlusion in shot 3; **tele side-track** — shot 3 at vFOV 34, r 13.5→13.

## 6. Verification checklist for the builder (stills before render)

Render one still at each shot's start/mid/end (18 stills) and check:

- [ ] Nose points +Z (travel direction); if not, fix rotationY first.
- [ ] Actor scale 1.0 (or all offsets × scale); wheels sit in road tracks.
- [ ] Roofline 30–40% from top, wheels 58–68%, nothing key below 70%
      (caption/UI zone) on shots 1–4, 6.
- [ ] Pitch ≤0° (level/up) on shots 1–4, 6; only shot 5 looks down.
- [ ] Crop budget honoured: nose + front wheel always in frame; only tail/
      far end exits. Wheel fills ≥70% frame width by shot 4 end.
- [ ] Lead room: open road visible ahead of the vehicle in shots 1, 3, 5.
- [ ] No scatter/cabin/streetlight intersects the camera path or parks on
      the vehicle at a cut; camera |x| stays inside the clear corridor.
- [ ] Mid-shot still differs visibly from start still (arc/push happened);
      last 0.4 s of shot 6 is a near-hold, not a freeze-frame jump.
- [ ] Horizon near upper third, not through the roofline/mirrors.

## Sources

1. Saud Rakabi, *Professional Shot Angles* (automotive cinematography:
   front 3/4 at 30–45°, beltline ~1.1 m; tracking 35–50 mm at ~1.0 m, leading
   edge on third; wheel close at hub ~0.4 m; wide environmental vehicle
   10–20% of frame) — https://saudrakabi.com/shot-angles
2. DFI Rentals, *How Are Car Commercials Filmed?* (Russian-arm move: low 3/4
   front → fender skim → trailing rear, gyro-stabilised calm) —
   https://www.dfirentals.com/news/how-are-car-commercials-filmed-russian-arm-bolt-cinebot-robotic-camera-rigs
3. Three.js PerspectiveCamera fov is vertical; hFOV formula —
   https://wejn.org/2020/12/cracking-the-threejs-object-fitting-nut/ and
   https://camerafit.dev/threejs-fov-calculator/
4. Angle of view `2·atan(d/2f)`, full-frame lens table —
   https://fovcalculator.net/guides/focal-length-fov-chart/
5. *The Hero Angle in Car Photography* (front 3/4, headlight height, 50–85 mm,
   chest-height-or-above flattens) — https://fastphotoediting.com/car-photo-hero-angle/
6. Éire Motor Company, *How to Photograph a Car* (45° 3/4, get low, eye-level
   above roofline is least flattering) — https://eiremotorcompany.com/articles/how-to-photograph-a-car/
7. StudioBinder, *Low Angle Shot* (below eyeline pointing up = power/heroism,
   slight is enough) — https://www.studiobinder.com/blog/low-angle-shot-camera-movement-angle/
8. *Composition for video: rule of thirds, headroom, lead room* —
   https://www.apovedam.com/en/free-video-editing-course/composition-for-video.html
9. *Vertical Video Composition: Framing for 9:16* (horizontal thirds do the
   work, look room, safe zones) — https://www.dumblit.com/journal/vertical-video-composition
10. *How Long Should a Shot Be? We Counted Every Cut* (adverts/short films:
    new shot every 2.3–2.9 s; car launch 4.2 s) —
    https://whiteequidim.company/guides/how-long-should-a-shot-be/
11. Sutra Haus, *How a Short Video Ad Is Built* (48 short ads, median mean
    shot 0.83 s — small-sample, one studio; used as fast bound only) —
    https://sutrahaus.com/blog/how-a-15-second-ad-is-built/
12. Semen Klenov, *Editing and Sound for Advertising* (ad shots 1–3 s,
    packshot hold 1.5–2 s, cut on action, eye-trace, continuity) —
    https://semenklenov.com/journal/editing-and-sound-for-advertising/
13. Remotion timing/easing guidance (interpolate + Easing.bezier, ease-out
    entrances, inOut for camera-like pans, linear reads robotic) —
    https://raw.githubusercontent.com/remotion-dev/skills/main/skills/remotion-markup/timing.md

Evidence quality: [1][5][6] are practitioner sources, not peer-reviewed;
[10][11] are small counted samples. The geometry (§1–3, §5 occupancy) is
computed from the actual code/GLB and the FOV formulae, not taken on trust.
