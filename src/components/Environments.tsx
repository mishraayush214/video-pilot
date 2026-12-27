import React, {useMemo} from 'react';
import * as THREE from 'three';
import {seeded} from '../core/types';
import {useGlb, useHdriEnvironment} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';

// Scene templates selected by story data: mountain | river | city.
// Terrain is a heightfield with vertex colour by height+slope (research §2/§3),
// replacing cone "paper mountains". Foreground exclusion: nothing tall within
// |x| < 4.2 of the road/river centre line (V3 foreground-covering defect).

export const LightingRig: React.FC<{preset: string}> = ({preset}) => {
  const conf: Record<string, {sun: [number, number, number]; color: string; intensity: number; hemi: number; bg: string}> = {
    golden: {sun: [-14, 4.5, -6], color: '#ff9a4d', intensity: 4.0, hemi: 0.2, bg: '#eebd8f'},
    dawn: {sun: [12, 5, -6], color: '#ffc490', intensity: 2.8, hemi: 0.5, bg: '#f0c9a0'},
    day: {sun: [8, 16, -8], color: '#fff2e0', intensity: 3.0, hemi: 0.7, bg: '#bcd6ee'},
    dusk: {sun: [-12, 4, 8], color: '#ff9a5c', intensity: 2.6, hemi: 0.35, bg: '#e8a878'},
    night: {sun: [-6, 12, -8], color: '#9db8e8', intensity: 0.9, hemi: 0.3, bg: '#1c2a3e'},
  };
  const c = conf[preset] ?? conf.day;
  return (
    <>
      <color attach="background" args={[c.bg]} />
      <hemisphereLight args={['#bcd2ea', '#e6ddcf', c.hemi]} />
      <directionalLight position={c.sun} intensity={c.intensity} color={c.color} castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-18} shadow-camera-right={18}
        shadow-camera-top={18} shadow-camera-bottom={-18} shadow-radius={4}
        shadow-bias={-0.0004} shadow-normalBias={0.02} />
      <directionalLight position={[9, 5, 14]} intensity={0.22} color="#c7dcf5" />
    </>
  );
};

const HdriGate: React.FC = () => { useHdriEnvironment('assets/snowy-hillside.hdr'); return null; };

// Layered-sine heightfield; valley carved along x=0 so the road/river sits flat.
const heightAt = (x: number, z: number, amp: number) => {
  const valley = Math.min(1, Math.max(0, (Math.abs(x) - 3.2) / 9));
  const v = valley * valley;
  const hills = Math.sin(x * 0.16 + z * 0.05) * Math.cos(z * 0.11) * 2.2
    + Math.sin(x * 0.045 - z * 0.03) * 5.5
    + Math.sin((x + z) * 0.35) * 0.5;
  const far = Math.max(0, (z - 34) / 26) * 13 * (0.6 + 0.4 * Math.sin(x * 0.08));
  return v * hills * amp + far - 0.12;
};

const Terrain: React.FC<{palette: {low: string; rock: string; high: string}; amp?: number}> =
({palette, amp = 1}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(110, 120, 56, 56);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color(palette.low), rock = new THREE.Color(palette.rock),
      high = new THREE.Color(palette.high), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i) + 16;
      const y = heightAt(x, z, amp);
      pos.setY(i, y); pos.setZ(i, z);
      const dx = heightAt(x + 0.8, z, amp) - heightAt(x - 0.8, z, amp);
      const dz = heightAt(x, z + 0.8, amp) - heightAt(x, z - 0.8, amp);
      const up = 1 / Math.sqrt(1 + (dx * dx + dz * dz) / 2.56);
      const rockW = Math.min(1, Math.max(0, (0.86 - up) * 3.2));
      const highW = Math.min(1, Math.max(0, (y - 3.2) / 6)) * Math.min(1, Math.max(0, (up - 0.45) * 2.4));
      c.copy(low).lerp(rock, rockW).lerp(high, highW);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [palette, amp]);
  return (
    <mesh receiveShadow geometry={geo}>
      <meshStandardMaterial vertexColors roughness={0.96} metalness={0} />
    </mesh>
  );
};

const Road: React.FC<{color: string; track: string; width?: number; dashes?: boolean}> =
({color, track, width = 3.6, dashes = false}) => (
  <group>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]}>
      <planeGeometry args={[width, 52]} />
      <meshStandardMaterial color={color} roughness={0.92} />
    </mesh>
    {[-0.85, 0.85].map((x) => (
      <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.035, 14]}>
        <planeGeometry args={[0.42, 52]} />
        <meshStandardMaterial color={track} roughness={0.88} />
      </mesh>
    ))}
    {dashes ? Array.from({length: 26}, (_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, -8 + i * 1.9]}>
        <planeGeometry args={[0.14, 0.9]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.8} />
      </mesh>
    )) : null}
  </group>
);

const GlbScatter: React.FC<{asset: string; seed: number; count: number; minX: number;
  spreadX: number; zMin: number; zMax: number; sMin: number; sMax: number; yBase?: number; tint?: string}> =
({asset, seed, count, minX, spreadX, zMin, zMax, sMin, sMax, yBase = 0, tint}) => {
  const scene = useGlb(assetFile(asset));
  const items = useMemo(() => Array.from({length: count}, (_, i) => {
    // Band placement: |x| >= minX always, so scatter never enters the
    // camera corridor (|x| <= 14) and cannot cover the actor.
    const sign = seeded(seed, i + 3) < 0.55 ? -1 : 1;
    const x = sign * (minX + seeded(seed, i) * spreadX);
    const z = zMin + seeded(seed, i + 50) * (zMax - zMin);
    const s = sMin + seeded(seed, i + 90) * (sMax - sMin);
    const clone = scene ? scene.clone(true) : new THREE.Group();
    clone.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false; mesh.receiveShadow = true;
        if (tint) {
          const m = (mesh.material as THREE.MeshStandardMaterial).clone();
          if ('color' in m) m.color.multiply(new THREE.Color(tint));
          mesh.material = m;
        }
      }
    });
    return {x, z, s, clone, rot: seeded(seed, i + 130) * Math.PI * 2};
  }), [seed, count, minX, spreadX, zMin, zMax, sMin, sMax, scene]);
  return (
    <>{items.map((it, i) => (
      <group key={i} position={[it.x, yBase, it.z]} scale={it.s} rotation={[0, it.rot, 0]}>
        <primitive object={it.clone} />
      </group>
    ))}</>
  );
};

const Cabin: React.FC<{position: [number, number, number]; rotationY?: number; scale?: number}> =
({position, rotationY = 0, scale = 1}) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
    <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
      <boxGeometry args={[2.4, 1.5, 1.9]} /><meshStandardMaterial color="#6e4a2f" roughness={0.9} />
    </mesh>
    <mesh castShadow position={[0, 1.9, 0]} rotation={[0, Math.PI / 4, 0]}>
      <coneGeometry args={[1.8, 0.85, 4]} /><meshStandardMaterial color="#e6eef6" roughness={1} flatShading />
    </mesh>
    {[-0.6, 0.6].map((x) => (
      <mesh key={x} position={[x, 0.85, 0.96]}>
        <planeGeometry args={[0.45, 0.5]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb84d" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>
    ))}
  </group>
);

const MOUNTAIN_PALETTE = {low: '#eef3f9', rock: '#6d7f92', high: '#ffffff'};
const RIVER_PALETTE = {low: '#5d7a52', rock: '#6b6a5e', high: '#8fa3b0'};
const Mountain: React.FC<{seed: number}> = ({seed}) => (
  <>
    <HdriGate />
    <Terrain palette={MOUNTAIN_PALETTE} />
    <Road color="#d7e1ec" track="#b4c5d8" />
    {[-2.15, 2.15].map((x) => (
      <mesh key={x} castShadow receiveShadow position={[x, 0.12, 14]} rotation={[Math.PI / 2, 0, 0]}>
        <capsuleGeometry args={[0.17, 48, 6, 12]} />
        <meshStandardMaterial color="#f2f6fb" roughness={1} />
      </mesh>
    ))}
    <GlbScatter asset="snow-pine" seed={seed} count={9} minX={15} spreadX={16}
      zMin={-4} zMax={40} sMin={2.0} sMax={3.4} yBase={0.9} />
    <Cabin position={[-8.6, -0.35, 18]} rotationY={0.5} scale={0.95} />
    <Cabin position={[9.4, -0.35, 26]} rotationY={-0.6} scale={1.15} />
  </>
);

const River: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>
    <HdriGate />
    <Terrain palette={RIVER_PALETTE} amp={0.75} />
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 14]}>
      <planeGeometry args={[7.5, 56]} />
      <meshPhysicalMaterial color="#2e5a6e" roughness={0.12} metalness={0.05}
        clearcoat={0.7} clearcoatRoughness={0.18} envMapIntensity={1.5} />
    </mesh>
    {Array.from({length: 40}, (_, i) => {
      const z = -8 + ((i * 1.37 + t * 1.1) % 48);
      const x = (seeded(seed, i + 400) - 0.5) * 6.4;
      return (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.09, z]}>
          <planeGeometry args={[0.5 + seeded(seed, i) * 0.9, 0.07]} />
          <meshBasicMaterial color="#cfe4ee" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      );
    })}
    <GlbScatter asset="pine-cc0" seed={seed + 9} count={36} minX={15} spreadX={18}
      zMin={-4} zMax={42} sMin={2.2} sMax={3.8} tint="#e2eee2" />
    <Cabin position={[-9.2, -0.35, 22]} rotationY={0.6} scale={1.0} />
  </>
);

const StreetLight: React.FC<{position: [number, number, number]}> = ({position}) => (
  <group position={position}>
    <mesh castShadow position={[0, 2.2, 0]}>
      <cylinderGeometry args={[0.05, 0.07, 4.4, 8]} />
      <meshStandardMaterial color="#3c4248" roughness={0.6} metalness={0.6} />
    </mesh>
    <mesh position={[0, 4.45, 0]}>
      <sphereGeometry args={[0.16, 12, 12]} />
      <meshStandardMaterial color="#ffe6b0" emissive="#ffc46b" emissiveIntensity={2.4} toneMapped={false} />
    </mesh>
    <pointLight position={[0, 4.4, 0]} intensity={6} distance={11} color="#ffd9a0" />
  </group>
);

const City: React.FC<{seed: number}> = ({seed}) => (
  <>
    <HdriGate />
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 16]}>
      <planeGeometry args={[90, 90]} />
      <meshStandardMaterial color="#565b60" roughness={0.97} />
    </mesh>
    <Road color="#33373c" track="#2b2f34" width={5.2} dashes />
    {[-3.1, 3.1].map((x) => (
      <mesh key={x} receiveShadow position={[x, 0.07, 14]}>
        <boxGeometry args={[1.1, 0.14, 52]} />
        <meshStandardMaterial color="#8b9096" roughness={0.95} />
      </mesh>
    ))}
    <GlbScatter asset="apartment" seed={seed + 21} count={7} minX={15.5} spreadX={10}
      zMin={-2} zMax={40} sMin={7.5} sMax={10.5} yBase={7.1} />
    <GlbScatter asset="indian-apartment" seed={seed + 33} count={6} minX={16.5} spreadX={12}
      zMin={2} zMax={44} sMin={6.5} sMax={9} yBase={6.2} />
    {Array.from({length: 8}, (_, i) => (
      <StreetLight key={i} position={[i % 2 === 0 ? -3.4 : 3.4, 0, -2 + i * 5.6]} />
    ))}
  </>
);

export const Environment: React.FC<{kind: string; seed: number; t: number}> = ({kind, seed, t}) => {
  if (kind === 'river') return <River seed={seed} t={t} />;
  if (kind === 'city') return <City seed={seed} />;
  return <Mountain seed={seed} />;
};

// Deterministic particles with soft round sprite (no square snow).
export const Particles: React.FC<{kind: string | null; seed: number; t: number}> = ({kind, seed, t}) => {
  const positions = useMemo(() => {
    if (!kind) return new Float32Array(0);
    const count = kind === 'snow' ? 1500 : 420;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const fall = kind === 'snow' ? 1.05 : 0.35;
      arr[i * 3] = (seeded(seed, i + 21) - 0.5) * 24 + Math.sin(t * 0.9 + i) * 0.35;
      arr[i * 3 + 1] = 10.5 - ((seeded(seed, i) * 10.5 + t * fall * (0.7 + seeded(seed, i + 9) * 0.6)) % 10.5);
      arr[i * 3 + 2] = -3 + seeded(seed, i + 41) * 34;
    }
    return arr;
  }, [kind, seed, t]);
  if (!kind) return null;
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={kind === 'snow' ? 0.085 : 0.05}
        map={softDotTexture()} transparent opacity={0.9} depthWrite={false} sizeAttenuation />
    </points>
  );
};
