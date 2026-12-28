# Engine v14 research — v13 faults root cause + fix plan (2026-12-28)

Method: v13 dense sheets khud judge + code/geometry inspection.
Free only, no Muse video generation, no new external asset.
Voice unchanged (Chatterbox Hindi ex0.7, emotion Navya ke sunne par pending).

## Camera corridor maths (root cause, sabse bada fault)
Lead z -4 -> 26 (mountain/city), boat z -3 -> 19. Shot table se camera
x bands (lead ke relative): hook/payoff x +5.3..+5.9, h 0.50-0.55;
wide x -8.0..-5.5, h 1.35-1.7; side tracking x +10.3..+10.8, h 0.55-0.6;
detail off x +4.9..+5.3, h 0.8-0.95; city twist x +2.0..+3.2, h 1.85-2.0;
vehicle twist x +2.8..+3.9, h 0.42-0.48.
Rule v14: corridor (|x| 2-11, z -14..35) me koi prop 0.6 m se uncha
nahi, aur camera x bands (4.8-6.2, 10.0-11.0) me 0.35 m se uncha nahi.
Tall props |x| >= 12.4 hi rahenge (v13 rule continue).

## 1. City end block (priority 1)
Root cause: Shopfronts planters x +-5.7 (hook/payoff camera band
5.3-5.9 ke andar), box 0.52 m + shrub centre 0.72 m scale-y 0.30 =>
top ~1.02 m, camera h 0.55. End shot me lead z ~24, camera
(5.8, 0.55, ~30.5); planter i=8 z ~30.8+rand — camera shrub ke andar,
~9.6 s frame pura kaala-hara (sheet last frame verify).
Fix: planters x +-7.9 (camera bands ke beech ka free band), box
height 0.52 -> 0.34, shrub scale [0.42,0.30,0.68] -> [0.30,0.16,0.48],
top ~0.58 m, phool dots. Cones x +-3.55 h 0.52 camera-car beech me
giant bante the: x +-4.45, h 0.38, count 8 -> 6. Street lamps
x +-6.6 -> +-7.4 (hook camera band se bahar, pole patla hi hai).

## 2. City car boxy jeep/pickup + driver chhota
Root cause sheet se saaf: cabin glass opacity 0.20, rang halka —
glass dikhta hi nahi, roof patli slab hawa me tairti lagti hai,
isliye open-top pickup/jeep padhti hai. Bonnet/boot flat slabs.
Fix: glass opacity 0.48, gehra teal-blue #6fa8bc; cabin uncha
(tall hatchback: glass y 1.36 h 0.78, roof y 1.82 moti 0.14),
sloped windshield + sloped rear hatch panel (paint), bonnet slope
zyada, side skirt + door crease, swept headlight boxes.
Driver: roof uncha hone se scale 1.0 -> 1.10, followLead y 0.04 —
head top roof ke neeche rahe (v12 cap-through-roof fault repeat nahi).

## 3. Mountain bottom snow plain + driver chehra/haath
Bottom ~40% foreshortened snow hai; drifts halke, grass chhoti.
Fix corridor-safe: SnowMounds 72 -> 110, neele shadow tint gehre;
flat drift-shadow ellipses (0 m unchai, wipe impossible);
DryGrass 560 -> 900, unchai 0.09-0.22 (patli, wipe-safe);
saplings x band 3.15-5.45 camera band 4.8-6.2 ko chhoota tha —
ab do band 3.0-4.3 / 6.9-8.7, scale chhota 0.16-0.28.
Driver: cap #b8542e + jacket #e06a1e dono orange — chehra cap/jacket
me ghul jata hai, animal-jaisa lagta hai. Cap gehra teal #14524e,
driver scale 1.05 -> 1.12 (open-top, roll bar 2.02 ke neeche).
Head scale 1.30 -> 1.36 teeno characters (2.5D read).

## 4. River oars static, bottom paani plain, end boat-rim
Oar sweep +-0.40 rad, dip chhota, blade flat horizontal box
[0.62,0.035,0.17] — side se blade dikhta hi nahi, shaft horizontal
stick lagta hai. Fix: sweep +-0.60, dip -0.10..+0.12, blade
vertical [0.72,0.20,0.035], shaft mota, splash ring bada/gahra;
character row lean amplitude 0.17 -> 0.22, arm amplitude zyada —
haath-oar sync cycle saaf dikhe.
Bottom paani: glitter 95 -> 160, ripple rings flat paani par,
diyas 26 -> 36 bade, lily pads 30 -> 44 centre ke paas.
Moored boats x +-4.52 scale 0.62 — end camera (x ~5.7, z ~25.5)
ke paas rim foreground banta tha. Fix: x +-4.9 (bank se chipka),
scale 0.52, y 0.08, rim tube patla.

## 5. Toy low-poly -> sharp polished 2.5D (realistic nahi)
Facade bug: bases array 5 rang, code variant % 3 — 2 rang kabhi
use hi nahi hue; % 5 karo, buildings varied. Paint clearcoat
0.5 -> 0.65, env 0.55 -> 0.7 (sharp highlight, faded kam).
Hook/payoff camera r 9.2/9.0 -> 9.8/9.6: jeep/car left edge crop
khatm, subject pura frame me (occupancy thoda kam, crop se behtar).

## Acceptance (dense sheets par judge, kamiyan pehle)
1. City end 9.35-10.0 s: koi frame block nahi, car + caption saaf;
   shrub/cone foreground giant nahi; car hatchback padhe, driver bada.
2. Mountain: bottom me drift/grass/sapling layer; driver chehra
   cap-jacket contrast se saaf; hook me jeep crop nahi.
3. River: oar cycle strips me saaf (blade paani me/hawa me alag
   position), bottom paani me glitter/ripple/diya layer, end me
   moored rim foreground block nahi.
4. QC: 1080x1920 30fps, blank 0/300, washed 0, loudness band me
   (audio unchanged). Industry-ready plain YES/NO — expected ab bhi
   NO (stylised 2.5D, character emotion ceiling), test ko test bolna.
