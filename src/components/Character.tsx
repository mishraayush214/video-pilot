// Procedural parametric character system (v11, research/CHARACTER_V11.md).
//
// Navya's direction: build our own characters per story instead of relying
// on external character assets. A story supplies a CharacterConfig (skin,
// hair, outfit, bottom, headwear, height/build) plus an animation name;
// this component builds the person from tapered/lathe geometry with
// clothes layers, hair, face, hands with fingers and shoes, and poses it
// deterministically from t (seconds = frame / fps). No randomness, no
// external asset, no capsule-toy limbs: every limb segment tapers, joints
// have volume, and outfits have collars, plackets, pockets, cuffs, hems.
//
// Character faces +Z (engine forward), origin at the ground under the
// feet, ~1.72 m tall at height 1. Seated animations (steer/row) lower the
// root so the hips sit at ~0.62 m / ~0.54 m; place a seat/bench there.
import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBox} from '@react-three/drei';
import {CharacterAnimation, CharacterConfig, Vec3} from '../core/types';

export const CHARACTER_PRESETS: Record<string, CharacterConfig> = {
  mountainDriver: {
    skin: '#b07a52', hairStyle: 'short', hairColor: '#1c1512',
    outfit: 'jacket', outfitColor: '#17635c', outfitAccent: '#d9a441',
    innerColor: '#e8ddc8', bottom: 'pant', bottomColor: '#3a3f4a',
    headwear: 'cap', headwearColor: '#b8542e', shoeColor: '#4a3423',
  },
  riverBoatman: {
    skin: '#8a5a38', hairStyle: 'side-part', hairColor: '#2a2320',
    outfit: 'kurta', outfitColor: '#d96f26', outfitAccent: '#7a3b1e',
    bottom: 'dhoti', bottomColor: '#f0e6d2', headwear: 'none',
    beard: true, moustache: true, build: 1.06,
  },
  cityDriver: {
    skin: '#c08a5e', hairStyle: 'wavy', hairColor: '#17120f',
    outfit: 'shirt', outfitColor: '#2f6fb8', outfitAccent: '#dfe8f2',
    bottom: 'pant', bottomColor: '#2e3440', headwear: 'none',
    shoeColor: '#26221f',
  },
};

type V3 = [number, number, number];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

const Mat: React.FC<{color: string; roughness?: number}> = ({color, roughness = 0.72}) => (
  <meshStandardMaterial color={color} roughness={roughness} metalness={0} envMapIntensity={0.5} />
);

// Ellipsoid from a unit sphere: pos + radii.
const Ball: React.FC<{pos: V3; radii: V3; color: string; roughness?: number;
  rotation?: V3}> = ({pos, radii, color, roughness, rotation}) => (
  <mesh castShadow position={pos} scale={radii} rotation={rotation}>
    <sphereGeometry args={[1, 28, 20]} />
    <Mat color={color} roughness={roughness} />
  </mesh>
);

const Box: React.FC<{pos: V3; size: V3; color: string; radius?: number;
  rotation?: V3; roughness?: number}> = ({pos, size, color, radius = 0.012, rotation, roughness}) => (
  <RoundedBox castShadow args={size} radius={Math.min(radius, Math.min(...size) / 2.05)}
    smoothness={3} position={pos} rotation={rotation}>
    <Mat color={color} roughness={roughness} />
  </RoundedBox>
);

// Tapered limb segment hanging from its joint (group origin) down -Y.
// sleeveFrac of the length (from the joint) wears sleeveColor, the rest
// skinColor; a cuff band sits at the sleeve end when cuffColor is given.
const Segment: React.FC<{
  len: number; rTop: number; rBottom: number;
  sleeveColor: string; skinColor: string; sleeveFrac?: number; cuffColor?: string;
  children?: React.ReactNode;
}> = ({len, rTop, rBottom, sleeveColor, skinColor, sleeveFrac = 1, cuffColor, children}) => {
  const rAt = (f: number) => rTop + (rBottom - rTop) * f;
  const sleeveLen = len * sleeveFrac;
  return (
    <group>
      {sleeveFrac > 0 ? (
        <mesh castShadow position={[0, -sleeveLen / 2, 0]}>
          <cylinderGeometry args={[rTop, rAt(sleeveFrac), sleeveLen, 20]} />
          <Mat color={sleeveColor} />
        </mesh>
      ) : null}
      {sleeveFrac < 1 ? (
        <mesh castShadow position={[0, -(sleeveLen + (len - sleeveLen) / 2), 0]}>
          <cylinderGeometry args={[rAt(sleeveFrac), rBottom, len - sleeveLen, 20]} />
          <Mat color={skinColor} roughness={0.55} />
        </mesh>
      ) : null}
      {cuffColor ? (
        <mesh castShadow position={[0, -sleeveLen + 0.018, 0]}>
          <cylinderGeometry args={[rAt(sleeveFrac) + 0.008, rAt(sleeveFrac) + 0.01, 0.04, 20]} />
          <Mat color={cuffColor} />
        </mesh>
      ) : null}
      <group position={[0, -len, 0]}>{children}</group>
    </group>
  );
};

// Palm + four tapered fingers + thumb. curl 0 = open, 1 = grip fist;
// pointIndex keeps the index finger straight (point animation).
const Hand: React.FC<{side: number; skin: string; curl: number; pointIndex?: boolean}> =
({side, skin, curl, pointIndex}) => {
  const fingers = [
    {x: -0.028, len: 0.052}, {x: -0.0095, len: 0.062},
    {x: 0.0095, len: 0.057}, {x: 0.028, len: 0.044},
  ];
  return (
    <group>
      <Box pos={[0, -0.042, 0]} size={[0.074, 0.09, 0.034]} color={skin} radius={0.016} roughness={0.55} />
      <Ball pos={[0, -0.012, 0]} radii={[0.034, 0.03, 0.02]} color={skin} roughness={0.55} />
      {fingers.map((f, i) => {
        const c = pointIndex && i === 1 ? 0.04 : curl;
        return (
          <group key={i} position={[f.x, -0.084, 0.002]} rotation={[c * 1.95, 0, (i - 1.5) * 0.05]}>
            <mesh castShadow position={[0, -f.len / 2, 0]}>
              <cylinderGeometry args={[0.0088, 0.0072, f.len, 10]} />
              <Mat color={skin} roughness={0.55} />
            </mesh>
            <Ball pos={[0, -f.len, 0]} radii={[0.0074, 0.008, 0.0074]} color={skin} roughness={0.55} />
          </group>
        );
      })}
      <group position={[-side * 0.038, -0.038, 0.008]} rotation={[curl * 0.9, 0, side * 0.75]}>
        <mesh castShadow position={[0, -0.024, 0]}>
          <cylinderGeometry args={[0.0095, 0.008, 0.048, 10]} />
          <Mat color={skin} roughness={0.55} />
        </mesh>
        <Ball pos={[0, -0.048, 0]} radii={[0.008, 0.0086, 0.008]} color={skin} roughness={0.55} />
      </group>
    </group>
  );
};

interface ArmPose {shoulder: V3; elbow: V3; curl: number; pointIndex?: boolean; handRotX?: number}
interface LegPose {hip: number; knee: number; ankle: number}
interface Pose {
  rootY: number; rootX: number; lean: number; torsoY: number;
  head: V3; armL: ArmPose; armR: ArmPose; legL: LegPose; legR: LegPose;
}

// Deterministic pose per animation. Rotation conventions: shoulder/hip
// rotation.x negative swings the limb forward (+Z); shoulder rotation.z
// = side * positive raises the arm out/up; elbow rotation.x negative
// bends the forearm forward; knee rotation.x positive bends the shin back.
const poseFor = (anim: CharacterAnimation, t: number): Pose => {
  const idleArm = (side: number): ArmPose => ({
    shoulder: [0.02 + Math.sin(t * 1.7 + side) * 0.02, 0, side * 0.13],
    elbow: [-0.34, 0, 0], curl: 0.22,
  });
  const standLeg: LegPose = {hip: 0, knee: 0.03, ankle: 0};
  const base: Pose = {
    rootY: 0, rootX: 0, lean: 0.02, torsoY: 0,
    head: [0, Math.sin(t * 0.55) * 0.09, 0],
    armL: idleArm(-1), armR: idleArm(1), legL: standLeg, legR: standLeg,
  };
  switch (anim) {
    case 'walk': {
      const w = t * 5.6; // ~0.9 stride cycles/s
      const leg = (ph: number): LegPose => {
        const s = Math.sin(w + ph);
        const knee = 0.1 + 0.6 * Math.max(0, Math.cos(w + ph));
        return {hip: -0.62 * s, knee, ankle: -(-0.62 * s + knee) * 0.55};
      };
      const arm = (side: number, ph: number): ArmPose => ({
        shoulder: [0.65 * Math.sin(w + ph), 0, side * 0.1],
        elbow: [-0.65 - 0.3 * Math.max(0, Math.sin(w + ph)), 0, 0], curl: 0.3,
      });
      return {...base, rootY: Math.abs(Math.sin(w)) * 0.032 - 0.018, lean: 0.09,
        head: [0.03, Math.sin(w) * 0.05, 0],
        legL: leg(0), legR: leg(Math.PI), armL: arm(-1, Math.PI), armR: arm(1, 0)};
    }
    case 'steer': {
      const s = Math.sin(t * 0.9); // steering corrections
      const arm = (side: number): ArmPose => ({
        shoulder: [-0.84 + side * s * 0.12, 0, side * 0.04],
        elbow: [-0.88 - side * s * 0.08, 0, 0], curl: 0.92, handRotX: 0.85,
      });
      const leg: LegPose = {hip: -1.32, knee: 1.28, ankle: 0.1};
      // v18 head acting: camera side (+X) halka turn + tilt, hook/twist
      // front shots me chehra camera ki taraf padhe.
      return {...base, rootY: -0.26, lean: 0.07, torsoY: s * 0.06,
        head: [0.02, 0.17 + s * 0.13, 0.045], armL: arm(-1), armR: arm(1), legL: leg, legR: leg};
    }
    case 'row': {
      const p = Math.sin(t * (Math.PI * 2 / 2.4)); // reach (p=1) / pull (p=-1)
      const arm = (side: number): ArmPose => ({
        shoulder: [-0.67 - 0.50 * p, 0, side * (0.10 - 0.05 * p)], // v15 hands out to oar grips
        elbow: [-1.14 + 0.80 * p, 0, 0], curl: 0.92, handRotX: 0.7,
      });
      const leg: LegPose = {hip: -1.18, knee: 1.05, ankle: 0.15};
      return {...base, rootY: -0.34, lean: 0.2 + 0.22 * p, torsoY: 0,
        head: [0.06 + 0.05 * p, 0.13, -0.035 + 0.02 * p],
        armL: arm(-1), armR: arm(1), legL: leg, legR: leg};
    }
    case 'wave': {
      return {...base, head: [0, 0.06, -0.09],
        armR: {shoulder: [-0.18, 0, 2.58], elbow: [-0.12, 0, Math.sin(t * 8.5) * 0.42], curl: 0.05}};
    }
    case 'point': {
      return {...base, lean: 0.05, torsoY: -0.14, head: [0, 0.12, 0],
        armR: {shoulder: [-1.46, 0, 0.14], elbow: [-0.05, 0, 0], curl: 0.95, pointIndex: true},
        armL: {shoulder: [0.12, 0, -0.78], elbow: [-0.18, 0, 1.42], curl: 0.5}};
    }
    case 'scared': {
      const arm = (side: number): ArmPose => ({
        shoulder: [-0.55, 0, side * 2.42], elbow: [-0.45, 0, -side * 0.55], curl: 0.12,
      });
      const leg: LegPose = {hip: -0.28, knee: 0.42, ankle: -0.14};
      return {...base, rootY: -0.075, rootX: Math.sin(t * 36) * 0.004, lean: -0.13,
        head: [-0.14, 0.10, 0.05], armL: arm(-1), armR: arm(1), legL: leg, legR: leg};
    }
    default:
      return base;
  }
};

const lathePts = (profile: [number, number][]) =>
  profile.map(([r, y]) => new THREE.Vector2(r, y));

// Torso shell: lathe profile (waist/chest/shoulder taper) squashed in Z to
// an elliptical cross-section. Jacket/kurta/shirt differ in profile and
// layered detail (inner panel, placket, collar, pockets, hem).
const Torso: React.FC<{cfg: CharacterConfig; breathe: number}> = ({cfg, breathe}) => {
  const accent = cfg.outfitAccent ?? cfg.outfitColor;
  const profile: [number, number][] = cfg.outfit === 'kurta'
    ? [[0.218, 0.68], [0.208, 0.8], [0.184, 0.94], [0.168, 1.07], [0.182, 1.2],
       [0.191, 1.33], [0.186, 1.42], [0.132, 1.475], [0.066, 1.5]]
    : [[0.146, 0.845], [0.162, 0.94], [0.15, 1.05], [0.174, 1.18],
       [0.191, 1.32], [0.186, 1.42], [0.132, 1.475], [0.066, 1.5]];
  const shell = useMemo(() => lathePts(profile), [cfg.outfit]); // eslint-disable-line
  const panel = useMemo(() => lathePts(profile.map(([r, y]) => [r + 0.007, y] as [number, number])), [cfg.outfit]); // eslint-disable-line
  const frontZ = (y: number) => { // torso front surface z at height y
    let best = profile[0];
    for (const p of profile) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p;
    return best[0] * 0.74;
  };
  return (
    <group scale={[1 + 0.014 * breathe, 1, 1 + 0.02 * breathe]}>
      <mesh castShadow scale={[1, 1, 0.74]}>
        <latheGeometry args={[shell, 36]} />
        <Mat color={cfg.outfitColor} />
      </mesh>
      {/* Shoulder cap blends torso into the arm joints. */}
      <Ball pos={[0, 1.43, 0]} radii={[0.184, 0.07, 0.13]} color={cfg.outfitColor} />
      {cfg.outfit === 'jacket' ? (
        <>
          {/* Open front: inner shirt panel + zipper edges. */}
          <mesh castShadow scale={[1, 1, 0.74]}>
            <latheGeometry args={[panel, 12, -0.31, 0.62]} />
            <Mat color={cfg.innerColor ?? '#e8ddc8'} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} castShadow scale={[1, 1, 0.74]}>
              <latheGeometry args={[panel, 4, s * 0.31 - 0.03, 0.06]} />
              <Mat color={accent} />
            </mesh>
          ))}
          {/* Collar + lapels + hem band + flap pockets. */}
          <mesh castShadow position={[0, 1.485, -0.005]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.8, 1]}>
            <torusGeometry args={[0.088, 0.03, 12, 28]} />
            <Mat color={accent} />
          </mesh>
          {[-1, 1].map((s) => (
            <Box key={s} pos={[s * 0.068, 1.41, frontZ(1.4) - 0.012]} size={[0.055, 0.13, 0.018]}
              color={accent} rotation={[0.15, -s * 0.5, s * 0.35]} />
          ))}
          <mesh castShadow position={[0, 0.875, 0]} scale={[1, 1, 0.74]}>
            <cylinderGeometry args={[0.163, 0.158, 0.055, 32]} />
            <Mat color={cfg.outfitColor} />
          </mesh>
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box pos={[s * 0.115, 1.0, frontZ(1.0) - 0.025]} size={[0.095, 0.11, 0.028]}
                color={cfg.outfitColor} rotation={[0, -s * 0.42, 0]} />
              <Box pos={[s * 0.115, 1.062, frontZ(1.0) - 0.02]} size={[0.1, 0.032, 0.032]}
                color={accent} rotation={[0, -s * 0.42, 0]} />
            </group>
          ))}
        </>
      ) : (
        <>
          {/* Shirt/kurta placket strip + buttons down the front. */}
          <mesh castShadow scale={[1, 1, 0.74]}>
            <latheGeometry args={[panel, 4, -0.085, 0.17]} />
            <Mat color={accent} />
          </mesh>
          {[1.42, 1.31, 1.2, 1.09, 0.98].map((y) => (
            <Ball key={y} pos={[0, y, frontZ(y) + 0.008]} radii={[0.011, 0.011, 0.007]}
              color="#2b2320" roughness={0.4} />
          ))}
          {cfg.outfit === 'shirt' ? (
            <>
              {[-1, 1].map((s) => (
                <Box key={s} pos={[s * 0.045, 1.475, 0.055]} size={[0.075, 0.1, 0.018]}
                  color={accent} rotation={[0.35, -s * 0.35, s * 0.55]} />
              ))}
              <Box pos={[-0.095, 1.27, frontZ(1.27) - 0.03]} size={[0.085, 0.095, 0.024]}
                color={cfg.outfitColor} rotation={[0, 0.38, 0]} />
              <Box pos={[-0.095, 1.325, frontZ(1.27) - 0.026]} size={[0.088, 0.026, 0.028]}
                color={accent} rotation={[0, 0.38, 0]} />
            </>
          ) : (
            <>
              {/* Kurta mandarin collar, hem band, side slits. */}
              <mesh castShadow position={[0, 1.49, 0]} scale={[1, 1, 0.8]}>
                <cylinderGeometry args={[0.078, 0.084, 0.045, 24, 1, true]} />
                <Mat color={accent} />
              </mesh>
              <mesh castShadow position={[0, 0.705, 0]} scale={[1, 1, 0.74]}>
                <cylinderGeometry args={[0.22, 0.222, 0.04, 32, 1, true]} />
                <Mat color={accent} />
              </mesh>
              {[-1, 1].map((s) => (
                <Box key={s} pos={[s * 0.21, 0.77, 0]} size={[0.012, 0.17, 0.05]}
                  color="#3a2a20" rotation={[0, 0, s * 0.06]} />
              ))}
            </>
          )}
        </>
      )}
    </group>
  );
};

const Head: React.FC<{cfg: CharacterConfig; blink: number; expression: string;
  mouthOpen: number}> = ({cfg, blink, expression, mouthOpen}) => {
  const scared = expression === 'scared';
  const smile = expression === 'smile';
  const eyeScaleY = (scared ? 1.42 : smile ? 0.72 : 1) * (1 - 0.92 * blink); // v22 farak aur bada
  // v18 eyelid height: smile me lid thoda band (cheek raise ke saath),
  // scared me lid upar (aankh khuli), neutral beech me.
  const lidY = scared ? 0.052 : smile ? 0.030 : 0.042; // v35 lid upar: aadhi-band droopy aankh kam // v20 smile lid aur band // v18 tune: heavy-lidded kam
  const skinShade = new THREE.Color(cfg.skin).multiplyScalar(0.80).getStyle();
  const skinDeep = new THREE.Color(cfg.skin).multiplyScalar(0.66).getStyle();
  const hair = cfg.hairColor;
  const hairSoft = new THREE.Color(hair).lerp(new THREE.Color('#6b4a33'), 0.40).getStyle(); // v55 strand tone saaf alag: kala helmet-mass toote
  const headwear = cfg.headwearColor ?? cfg.outfitAccent ?? '#8a4a2a';
  return (
    <group position={[0, 0.13, 0]} scale={2.04}>{/* v25: chehra aur bada, side/wide me saaf padhe */}
      {/* Skull + jaw + cheeks + ears: a head, not a ball on a stick. */}
      {/* v37 proportions: khopdi lambi, jabda sankra/aage — side
          profile gol ball kam, brow ridge se aankh baithi lage. */}
      <Ball pos={[0, 0.012, -0.002]} radii={[0.100, 0.132, 0.110]} color={cfg.skin} roughness={0.52} />
      <Ball pos={[0, -0.058, 0.018]} radii={[0.076, 0.078, 0.082]} color={cfg.skin} roughness={0.52} />
      <Ball pos={[0, 0.052, 0.092]} radii={[0.082, 0.020, 0.026]} color={skinShade} roughness={0.55} />
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* v18 cheek raise smile me: gaal upar + bada, blush upar. */}
          <Ball pos={[s * 0.054, smile ? -0.020 : scared ? -0.042 : -0.036, 0.056]}
            radii={smile ? [0.036, 0.032, 0.032] : [0.03, 0.026, 0.028]}
            color={cfg.skin} roughness={0.52} />
          <Ball pos={[s * 0.104, -0.012, -0.004]} radii={[0.020, 0.036, 0.029]} color={cfg.skin} roughness={0.52} /> {/* v26 kaan profile me saaf */}
          <Ball pos={[s * 0.118, -0.010, -0.002]} radii={[0.008, 0.020, 0.016]} color={skinShade} roughness={0.6} />
          {cfg.hairStyle !== 'bald' ? (
            /* v33 sideburn tapered: upar chauda hair se juda, neeche
               patla nok — v32 ka seedha kala Box patch gaya. */
            <group>
              <Ball pos={[s * 0.100, 0.048, 0.016]} radii={[0.012, 0.030, 0.017]}
                color={hairSoft} roughness={0.68} rotation={[0.16, 0, s * 0.05]} />
              <Ball pos={[s * 0.099, 0.010, 0.022]} radii={[0.009, 0.019, 0.011]}
                color={hairSoft} roughness={0.68} rotation={[0.10, 0, s * 0.04]} />
            </group>
          ) : null}
          <mesh position={[s * 0.062, smile ? -0.042 : -0.052, 0.078]} scale={[0.022, 0.013, 0.010]}>
            <sphereGeometry args={[1, 14, 10]} />
            <meshStandardMaterial color="#c96a4a" roughness={0.7} transparent
              opacity={smile ? 0.24 : 0.12} />{/* v55 blush halka */}
          </mesh>
        </group>
      ))}
      {/* Eyes with iris/pupil/highlight; blink scales the eye group. */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.044, 0.014, 0.096]} scale={[1, eyeScaleY, 1]}>
          <Ball pos={[0, 0, 0]} radii={[0.0172, 0.0192, 0.010]} color="#f6f1e8" roughness={0.25} /> // v57 aankh sankri, googly kam
          <Ball pos={[0, 0.001, 0.006]} radii={[0.0104, 0.0122, 0.006]} color="#3a2417" roughness={0.2} />
          <Ball pos={[0, 0.001, 0.01]} radii={[0.0064, 0.0076, 0.003]} color="#120c09" roughness={0.15} />
          <Ball pos={[0.005, 0.008, 0.012]} radii={[0.004, 0.004, 0.002]} color="#ffffff" roughness={0.1} />
        </group>
      ))}
      {/* v18 upper eyelids: skin dome aankh ke upar + dark lash arc.
          Lid height expression se (smile band-ish, scared khula). */}
      {[-1, 1].map((s) => (
        <group key={`lid${s}`}>
          <Ball pos={[s * 0.040, 0.014 + lidY, 0.099]} radii={[0.034, 0.025, 0.010]}
            color={skinShade} roughness={0.55} />
          <mesh position={[s * 0.040, 0.014 + lidY - 0.013, 0.107]}
            rotation={[0, 0, Math.PI / 2 - 1.0]} scale={[1, 1.12, 1]}>
            <torusGeometry args={[0.029, 0.005, 8, 20, 2.0]} />
            <Mat color={hair} roughness={0.6} />
          </mesh>
          {/* v19 eyelid crease (lid ke upar patli line) + lower-lid
              line: aankh cartoon dot se aage badhe. */}
          <mesh position={[s * 0.040, 0.014 + lidY + 0.012, 0.104]}
            rotation={[0, 0, Math.PI / 2 - 0.85]} scale={[1, 1.12, 1]}>
            <torusGeometry args={[0.033, 0.0034, 6, 20, 1.7]} />
            <Mat color={skinDeep} roughness={0.6} />
          </mesh>
          <mesh position={[s * 0.040, 0.014 - 0.034, 0.102]}
            rotation={[0, 0, -Math.PI / 2 - 0.8]} scale={[1, 1.05, 1]}>
            <torusGeometry args={[0.029, 0.003, 6, 18, 1.6]} />
            <Mat color={skinDeep} roughness={0.6} />
          </mesh>
        </group>
      ))}
      {/* v19 scared forehead lines: brows ke beech/ upar tension. */}
      {scared ? [-1, 1].map((s) => (
        <Box key={`fw${s}`} pos={[s * 0.016, 0.096, 0.098]}
          size={[0.006, 0.030, 0.005]} color={skinDeep} radius={0.002}
          rotation={[0.1, -s * 0.2, s * 0.35]} roughness={0.6} />
      )) : null}
      {/* Brows expression shape: scared inner-up saaf, smile relaxed
          halka upar, neutral seedha. */}
      {[-1, 1].map((s) => (
        // v35 brow tapered: andar mota, bahar patla nok — slab nahi.
        <group key={s}>
          <Box pos={[s * 0.028, scared ? 0.084 : smile ? 0.068 : 0.058, 0.102]}
            size={[0.034, 0.0105, 0.013]} color={hair} radius={0.004} // v57 brow aur patli
            rotation={[0, -s * 0.14, s * (scared ? -0.62 : smile ? -0.16 : -0.04)]}
            roughness={0.7} />
          <Box pos={[s * 0.058, scared ? 0.072 : smile ? 0.066 : 0.060, 0.098]}
            size={[0.032, 0.009, 0.012]} color={hair} radius={0.0035}
            rotation={[0, -s * 0.30, s * (scared ? -0.30 : smile ? -0.34 : -0.18)]}
            roughness={0.7} />
        </group>
      ))}
      {/* v32 profile naak: tirchhi bridge haddi + aage nok + neeche
          nostril shadow — side-shot me silhouette seedha ball nahi. */}
      <Ball pos={[0, -0.010, 0.103]} radii={[0.012, 0.044, 0.019]} color={cfg.skin}
        roughness={0.52} rotation={[0.38, 0, 0]} />
      <Ball pos={[0, -0.046, 0.128]} radii={[0.016, 0.016, 0.018]} color={cfg.skin} roughness={0.52} />
      <Ball pos={[0, -0.062, 0.108]} radii={[0.028, 0.011, 0.016]} color={cfg.skin} roughness={0.52} />
      <Ball pos={[0, -0.066, 0.116]} radii={[0.020, 0.006, 0.010]} color={skinDeep} roughness={0.6} />
      {/* v32 chin aage + jabda: profile me munh ke neeche kadam bane,
          gol gaal seedha gale me na ghuse. */}
      <Ball pos={[0, -0.118, 0.048]} radii={[0.042, 0.034, 0.042]} color={cfg.skin} roughness={0.52} />
      {[-1, 1].map((sd) => (
        <group key={`jaw${sd}`}>
          <Ball pos={[sd * 0.062, -0.098, -0.018]} radii={[0.034, 0.040, 0.042]}
            color={cfg.skin} roughness={0.52} />
          <Box pos={[sd * 0.078, -0.104, 0.016]} size={[0.010, 0.014, 0.085]}
            color={skinShade} radius={0.004} rotation={[0.32, 0, 0]} roughness={0.6} />
        </group>
      ))}
      {scared || mouthOpen > 0.55 ? (
        <group position={[0, -0.088, 0.094]}>
          <Ball pos={[0, 0, -0.004]} radii={[0.019, 0.025, 0.009]} color="#4a1f18" roughness={0.6} />
          <mesh castShadow>
            <torusGeometry args={[0.020, 0.006, 10, 24]} />
            <Mat color="#7a3b2e" roughness={0.55} />
          </mesh>
        </group>
      ) : (
        <mesh castShadow position={[0, -0.078, 0.096]} rotation={[0.12, 0, Math.PI]}
          scale={[1.12, expression === 'smile' ? 1.7 : 0.85, 1]}> // v22 smile chauda/gehra
          <torusGeometry args={[expression === 'smile' ? 0.042 : 0.035, 0.0062, 10, 24, Math.PI]} />
          <Mat color="#7a3b2e" roughness={0.55} />
        </mesh>
      )}
      {/* v18 smile lines (nasolabial) + mouth-corner dimples, sirf
          smile me — acting gehra, chehra cartoon-simple hi. */}
      {smile ? [-1, 1].map((s) => (
        <group key={`sl${s}`}>
          {/* v19 smile line do hisso me gehri: naak se munh corner
              tak curve feel + corner dimple bada. */}
          <Box pos={[s * 0.038, -0.052, 0.096]} size={[0.0065, 0.034, 0.005]}
            color={skinDeep} radius={0.002} rotation={[0.1, -s * 0.3, s * 0.30]}
            roughness={0.6} />
          <Box pos={[s * 0.047, -0.072, 0.093]} size={[0.0065, 0.030, 0.005]}
            color={skinDeep} radius={0.002} rotation={[0.1, -s * 0.34, s * 0.62]}
            roughness={0.6} />
          <Ball pos={[s * 0.046, -0.078, 0.095]} radii={[0.009, 0.012, 0.005]}
            color={skinDeep} roughness={0.6} />
        </group>
      )) : null}
      {/* v35 neeche honth ki halki chamak: munh sirf torus line nahi. */}
      {!scared && mouthOpen <= 0.55 ? (
        <Ball pos={[0, -0.096, 0.090]} radii={[0.020, 0.007, 0.008]}
          color="#9a5540" roughness={0.5} />
      ) : null}
      {mouthOpen > 0.05 && mouthOpen <= 0.55 ? (
        <Ball pos={[0, -0.09, 0.092]} radii={[0.02, 0.006 + mouthOpen * 0.02, 0.008]}
          color="#4a1f18" roughness={0.6} />
      ) : null}
      {cfg.moustache ? (
        <group>
          {[-1, 1].map((s) => (
            <Ball key={s} pos={[s * 0.021, -0.07, 0.104]} radii={[0.026, 0.009, 0.012]}
              color={hair} rotation={[0, -s * 0.25, -s * 0.28]} roughness={0.75} />
          ))}
        </group>
      ) : null}
      {cfg.beard ? (
        <Ball pos={[0, -0.108, -0.012]} radii={[0.085, 0.085, 0.082]} color={hair} roughness={0.85} />
      ) : null}
      {cfg.glasses ? (
        <group>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh castShadow position={[s * 0.04, 0.014, 0.112]}>
                <torusGeometry args={[0.033, 0.004, 8, 28]} />
                <Mat color="#2b2320" roughness={0.35} />
              </mesh>
              <Box pos={[s * 0.085, 0.03, 0.045]} size={[0.006, 0.006, 0.13]} color="#2b2320" />
            </group>
          ))}
          <Box pos={[0, 0.026, 0.112]} size={[0.022, 0.005, 0.005]} color="#2b2320" />
        </group>
      ) : null}
      {/* Hair: dome + side panels + fringe, shaped per style. */}
      {cfg.hairStyle !== 'bald' && cfg.headwear === 'none' ? (
        <group>
          {/* v37 baal volume: dome uncha + do sweep ridge — flat
              cap-jaisa kam, baal ki disha padhe. */}
          {/* v39 dome chapta (helmet gumbad kam) + teen strand
              ridge: smooth gola toote, baal ki lakeer padhe. */}
          {/* v45 dome patla/sankra: helmet-mass kam, top unchai lagbhag wahi. */}
          <Ball pos={[0.006, 0.074, -0.052]} radii={[0.074, 0.049, 0.086]} color={hair} roughness={0.72} rotation={[0.10, 0, -0.07]} /> {/* v57 dome sankra/chapta, helmet-mass kam */}
          {/* v53 dome ke upar alag-alag strand clump (gap + tone farak):
              ek smooth helmet-mass ki jagah baal ke guchhe padhen. */}
          {[[-0.058, 0.128, 0.030, 0.30], [-0.020, 0.144, 0.012, 0.10],
            [0.022, 0.140, -0.006, -0.12], [0.060, 0.122, -0.028, -0.32],
            [-0.042, 0.134, -0.058, 0.22], [0.004, 0.148, -0.052, 0.02],
            [0.048, 0.130, -0.072, -0.20]].map(([x, y, z, rz], i) => (
            <Ball key={`clump${i}`} pos={[x, y, z]}
              radii={[0.018, 0.008, 0.038]} color={i % 2 ? hairSoft : hair} // v57 clump patla
              roughness={0.58} rotation={[0.34, x * 1.7, rz]} />
          ))}
          {/* v40 hairline tuft: seedhi band/helmet kinara toote,
              har tuft ki unchai alag, maathe par baal padhe. */}
          {[-0.062, -0.032, 0, 0.032, 0.062].map((x, i) => (
            <Ball key={`tuft${i}`} pos={[x, 0.108 - (i % 2) * 0.012 - Math.abs(i - 2) * 0.004, 0.070]}
              radii={[0.020, 0.015, 0.025]} color={i % 2 ? hairSoft : hair} // v57 tuft chhota
              roughness={0.62} rotation={[0.35, x * 2.2, x * 1.4]} />
          ))}
          {[-0.062, -0.031, 0, 0.031, 0.062].map((x, i) => (
            <Ball key={`strand${i}`} pos={[x, 0.136 - Math.abs(i - 2) * 0.008, -0.010]}
              radii={[0.014, 0.010, 0.082]} color={i % 2 ? hairSoft : hair} // v57 strand patli
              roughness={0.42} rotation={[0.22, x * 1.6, 0]} />
          ))}
          <Ball pos={[-0.034, 0.152, 0.002]} radii={[0.044, 0.020, 0.078]} color={hairSoft} roughness={0.68} rotation={[0.30, 0.32, 0.14]} /> {/* v57 sweep slab patla */}
          <Ball pos={[0.044, 0.138, -0.040]} radii={[0.040, 0.019, 0.070]} color={hair} roughness={0.68} rotation={[0.34, -0.26, -0.12]} />
          {[-1, 1].map((s) => (
            // v26 side hair peeche/chhota: profile me gaal/kaan dhake nahi.
            <Ball key={s} pos={[s * 0.090, 0.040, -0.052]} radii={[0.024, 0.038, 0.046]}
              color={hair} roughness={0.68} />
          ))}
          <Ball pos={[0, 0.048, -0.084]} radii={[0.089, 0.074, 0.040]} color={hair} roughness={0.68} />
          {/* v38 asymmetric sweep: ek taraf uncha, dusri taraf neeche
              dhalaan — helmet gumbad ki gol simetri toote. */}
          <Ball pos={[-0.076, 0.096, 0.014]} radii={[0.022, 0.028, 0.048]} color={hair} roughness={0.68} rotation={[0.18, 0.15, 0.22]} />
          <Ball pos={[0.080, 0.072, -0.010]} radii={[0.020, 0.024, 0.045]} color={hair} roughness={0.68} rotation={[0.24, -0.12, -0.18]} />
          {/* v42 fringe Box band gaya (helmet kinara ki sabse saaf
              nishani): teen sweep clump, beech maang-gap, unchai
              alag — maathe par baal ki disha padhe, patti nahi.
              Brow y 0.058-0.079 se upar hi rahe. */}
          {cfg.hairStyle === 'short' ? (
            <group>
              {[[-0.052, 0.118, 0.30], [0.0, 0.128, 0.06], [0.052, 0.114, -0.22]].map(([x, y, rz], i) => (
                <Ball key={`fr${i}`} pos={[x, y, 0.062]}
                  radii={[0.029, 0.013, 0.030]} color={i === 1 ? hairSoft : hair} // v57 fringe patla
                  roughness={0.72} rotation={[0.42, x * 1.8, rz]} />
              ))}
            </group>
          ) : null}
          {cfg.hairStyle === 'side-part' ? (
            <group>
              {[[-0.058, 0.122, 0.38], [-0.006, 0.134, 0.10], [0.050, 0.126, -0.30]].map(([x, y, rz], i) => (
                <Ball key={`fr${i}`} pos={[x, y, 0.058]}
                  radii={[0.030, 0.012, 0.030]} color={i === 1 ? hairSoft : hair}
                  roughness={0.72} rotation={[0.46, x * 1.8, rz]} />
              ))}
            </group>
          ) : null}
          {cfg.hairStyle === 'wavy' ? (
            <group>
              {[-0.066, -0.033, 0, 0.033, 0.066].map((x, i) => (
                <Ball key={x} pos={[x, 0.114 - Math.abs(i - 2) * 0.008, 0.068]}
                  radii={[0.025, 0.019, 0.029]} color={hair} roughness={0.68} />
              ))}
            </group>
          ) : null}
          {cfg.hairStyle === 'bun' ? (
            <Ball pos={[0, 0.128, -0.085]} radii={[0.045, 0.045, 0.045]} color={hair} roughness={0.68} />
          ) : null}
        </group>
      ) : cfg.hairStyle !== 'bald' ? (
        <group>
          {[-1, 1].map((s) => (
            <Ball key={s} pos={[s * 0.096, 0.005, -0.02]} radii={[0.028, 0.052, 0.075]}
              color={hair} roughness={0.68} />
          ))}
          <Ball pos={[0, 0.03, -0.085]} radii={[0.098, 0.08, 0.042]} color={hair} roughness={0.68} />
        </group>
      ) : (
        <group>
          {[-1, 1].map((s) => (
            <Ball key={s} pos={[s * 0.096, 0.012, -0.02]} radii={[0.026, 0.045, 0.07]}
              color={hair} roughness={0.68} />
          ))}
        </group>
      )}
      {cfg.headwear === 'cap' ? (
        <group>
          <mesh castShadow position={[0, 0.052, -0.008]} scale={[1, 0.92, 1.04]}>
            <sphereGeometry args={[0.12, 28, 16, 0, Math.PI * 2, 0, 1.62]} />
            <Mat color={headwear} roughness={0.75} />
          </mesh>
          <mesh castShadow position={[0, 0.058, 0.122]} rotation={[0.16, 0, 0]} scale={[1.06, 1, 1.22]}>
            <cylinderGeometry args={[0.1, 0.107, 0.014, 28]} />
            <Mat color={headwear} roughness={0.75} />
          </mesh>
          <Ball pos={[0, 0.162, -0.008]} radii={[0.018, 0.012, 0.018]} color={headwear} roughness={0.75} />
        </group>
      ) : null}
      {cfg.headwear === 'turban' ? (
        <group>
          <Ball pos={[0, 0.09, -0.012]} radii={[0.124, 0.106, 0.126]} color={headwear} roughness={0.85} />
          {[0.045, 0.085, 0.12].map((y, i) => (
            <mesh key={y} castShadow position={[0, y, -0.012]}
              rotation={[Math.PI / 2 + (i - 1) * 0.1, 0, (i - 1) * 0.14]} scale={[1, 1.02, 1]}>
              <torusGeometry args={[0.118 - i * 0.013, 0.03, 12, 32]} />
              <Mat color={i === 1 ? (cfg.outfitAccent ?? headwear) : headwear} roughness={0.85} />
            </mesh>
          ))}
          <Ball pos={[0.035, 0.1, 0.1]} radii={[0.034, 0.04, 0.03]} color={headwear} roughness={0.85} />
        </group>
      ) : null}
    </group>
  );
};

const Arm: React.FC<{cfg: CharacterConfig; side: number; pose: ArmPose; shoulderY: number}> =
({cfg, side, pose, shoulderY}) => {
  const accent = cfg.outfitAccent ?? cfg.outfitColor;
  const upperSleeve = cfg.outfit === 'shirt' ? 0.55 : 1;
  const foreSleeve = cfg.outfit === 'jacket' ? 1 : cfg.outfit === 'kurta' ? 0.62 : 0;
  return (
    <group position={[side * 0.208, shoulderY, 0]} rotation={pose.shoulder}>
      <Ball pos={[0, 0.005, 0]} radii={[0.062, 0.066, 0.062]} color={cfg.outfitColor} />
      <Segment len={0.28} rTop={0.06} rBottom={0.047} sleeveColor={cfg.outfitColor}
        skinColor={cfg.skin} sleeveFrac={upperSleeve}
        cuffColor={cfg.outfit === 'shirt' ? accent : undefined}>
        <Ball pos={[0, 0, 0]} radii={[0.048, 0.05, 0.048]}
          color={foreSleeve > 0 ? cfg.outfitColor : cfg.skin} roughness={0.6} />
        <group rotation={pose.elbow}>
          <Segment len={0.25} rTop={0.047} rBottom={0.036} sleeveColor={cfg.outfitColor}
            skinColor={cfg.skin} sleeveFrac={foreSleeve}
            cuffColor={cfg.outfit === 'jacket' ? accent : undefined}>
            <group rotation={[pose.handRotX ?? 0, 0, 0]} scale={1.15}>
              <Hand side={side} skin={cfg.skin} curl={pose.curl} pointIndex={pose.pointIndex} />
            </group>
          </Segment>
        </group>
      </Segment>
    </group>
  );
};

const Leg: React.FC<{cfg: CharacterConfig; side: number; pose: LegPose}> =
({cfg, side, pose}) => {
  const dhoti = cfg.bottom === 'dhoti';
  const shoe = cfg.shoeColor ?? '#3a2c20';
  return (
    <group position={[side * 0.096, 0.88, 0]} rotation={[pose.hip, 0, side * 0.02]}>
      <Segment len={0.4} rTop={dhoti ? 0.092 : 0.088} rBottom={dhoti ? 0.078 : 0.06}
        sleeveColor={cfg.bottomColor} skinColor={cfg.skin} sleeveFrac={1}>
        <Ball pos={[0, 0, 0.004]} radii={[0.058, 0.06, 0.058]} color={cfg.bottomColor} />
        <group rotation={[pose.knee, 0, 0]}>
          <Segment len={0.39} rTop={0.056} rBottom={0.04} sleeveColor={cfg.bottomColor}
            skinColor={cfg.skin} sleeveFrac={dhoti ? 0.16 : 1}
            cuffColor={dhoti ? undefined : cfg.bottomColor}>
            <group rotation={[pose.ankle, 0, 0]}>
              {dhoti ? (
                <group>
                  <Box pos={[0, -0.055, 0.045]} size={[0.082, 0.045, 0.23]} color={cfg.skin}
                    radius={0.02} roughness={0.55} />
                  <Box pos={[0, -0.082, 0.05]} size={[0.096, 0.018, 0.27]} color="#6a4a2c" radius={0.008} />
                  <Box pos={[0, -0.032, 0.1]} size={[0.09, 0.014, 0.05]} color="#6a4a2c"
                    rotation={[0.25, 0, 0]} />
                  <Box pos={[0, -0.038, 0.02]} size={[0.09, 0.014, 0.04]} color="#6a4a2c" />
                </group>
              ) : (
                <group>
                  <Box pos={[0, -0.078, 0.058]} size={[0.104, 0.034, 0.3]} color="#1f1c1a" radius={0.014} />
                  <Box pos={[0, -0.046, 0.042]} size={[0.096, 0.066, 0.26]} color={shoe}
                    radius={0.026} roughness={0.5} />
                  <Ball pos={[0, -0.055, 0.145]} radii={[0.044, 0.036, 0.055]} color={shoe} roughness={0.5} />
                  <Box pos={[0, -0.028, -0.045]} size={[0.082, 0.075, 0.07]} color={shoe}
                    radius={0.02} roughness={0.5} />
                </group>
              )}
            </group>
          </Segment>
        </group>
      </Segment>
    </group>
  );
};

export interface CharacterProps {
  config: CharacterConfig;
  animation?: CharacterAnimation;
  /** Seconds, deterministic: pass frame / fps. */
  t: number;
  position?: Vec3;
  rotationY?: number;
  scale?: number;
  expression?: 'neutral' | 'smile' | 'scared';
  /** 0..1 jaw openness for later lip-sync; >0.55 opens a round mouth. */
  mouthOpen?: number;
}

export const Character: React.FC<CharacterProps> = ({
  config: cfg, animation = 'idle', t, position = [0, 0, 0],
  rotationY = 0, scale = 1, expression, mouthOpen = 0,
}) => {
  const pose = poseFor(animation, t);
  const breathe = 0.5 + 0.5 * Math.sin(t * (Math.PI * 2 / 3.6));
  const blinkCycle = t % 3.4;
  const blink = blinkCycle < 0.13 ? Math.sin((blinkCycle / 0.13) * Math.PI) : 0;
  const expr = expression ?? (animation === 'scared' ? 'scared'
    : animation === 'wave' || animation === 'point' ? 'smile' : 'neutral');
  const height = clamp(cfg.height ?? 1, 0.85, 1.12);
  const build = clamp(cfg.build ?? 1, 0.82, 1.25);
  const dhoti = cfg.bottom === 'dhoti';
  const dhotiWrap = useMemo(
    () => lathePts([[0.196, 0.62], [0.188, 0.78], [0.174, 0.92], [0.166, 0.99]]), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale * height}>
      <group position={[pose.rootX, pose.rootY, 0]} scale={[build, 1, build]}>
        <Leg cfg={cfg} side={-1} pose={pose.legL} />
        <Leg cfg={cfg} side={1} pose={pose.legR} />
        {/* Pelvis + belt / dhoti wrap. */}
        <Ball pos={[0, 0.9, 0]} radii={[0.166, 0.115, 0.126]} color={cfg.bottomColor} />
        {dhoti ? (
          <group>
            <mesh castShadow scale={[1, 1, 0.78]}>
              <latheGeometry args={[dhotiWrap, 32]} />
              <Mat color={cfg.bottomColor} />
            </mesh>
            {cfg.outfit !== 'kurta' ? (
              <mesh castShadow position={[0, 0.975, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.78, 1]}>
                <torusGeometry args={[0.166, 0.024, 12, 32]} />
                <Mat color={cfg.outfitAccent ?? '#a34d28'} />
              </mesh>
            ) : null}
            {cfg.outfit !== 'kurta' ? (
              <Box pos={[0, 0.8, 0.138]} size={[0.07, 0.36, 0.022]} color={cfg.bottomColor}
                radius={0.01} rotation={[0.05, 0, 0]} />
            ) : null}
            {[-0.11, -0.055, 0.055, 0.11].map((x) => (
              <Box key={x} pos={[x, 0.79, 0.128 - Math.abs(x) * 0.28]} size={[0.014, 0.34, 0.014]}
                color="#d8c8a8" radius={0.005} rotation={[0.04, -x * 2.2, x * 0.35]} />
            ))}
            <mesh castShadow position={[0, 0.645, 0]} scale={[1, 1, 0.78]}>
              <cylinderGeometry args={[0.198, 0.2, 0.035, 32, 1, true]} />
              <Mat color={cfg.outfitAccent ?? '#a34d28'} />
            </mesh>
          </group>
        ) : cfg.outfit === 'shirt' ? (
          <group>
            <mesh castShadow position={[0, 0.985, 0]} scale={[1, 1, 0.76]}>
              <cylinderGeometry args={[0.168, 0.17, 0.05, 32]} />
              <Mat color="#33261c" roughness={0.6} />
            </mesh>
            <Box pos={[0, 0.985, 0.128]} size={[0.055, 0.036, 0.014]} color="#c9a24d"
              radius={0.005} roughness={0.35} />
          </group>
        ) : null}
        {/* Upper body pivots at the hips for lean/turn. */}
        <group position={[0, 0.92, 0]} rotation={[pose.lean, pose.torsoY, 0]}>
          <group position={[0, -0.92, 0]}>
            <Torso cfg={cfg} breathe={breathe} />
            <Arm cfg={cfg} side={-1} pose={pose.armL} shoulderY={1.4 + breathe * 0.006} />
            <Arm cfg={cfg} side={1} pose={pose.armR} shoulderY={1.4 + breathe * 0.006} />
            <mesh castShadow position={[0, 1.475, 0.004]}>
              <cylinderGeometry args={[0.046, 0.056, 0.13, 18]} />
              <Mat color={cfg.skin} roughness={0.55} />
            </mesh>
            <group position={[0, 1.47, 0]} rotation={pose.head}>
              <Head cfg={cfg} blink={blink} expression={expr} mouthOpen={mouthOpen} />
            </group>
          </group>
        </group>
      </group>
    </group>
  );
};
