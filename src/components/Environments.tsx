import React, {useMemo} from 'react';
import * as THREE from 'three';
import {seeded} from '../core/types';
import {useGlb, useHdriEnvironment} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Scene templates selected by story data: mountain | river | city.
// Visual rules (research/VISUAL_RESEARCH.md): gradient sky with fog colour
// exactly equal to horizon colour, one warm key + cool hemisphere fill +
// rim, shadow camera follows the lead actor, palette-locked colours,
// foreground/mid/background layers in every shot, real-world scale.


// Procedural canvas textures (free, no assets): snow/ground noise breakup,
// pavement grid, water streaks. They multiply material colour.
const canvasTexture = (draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat: [number, number]): THREE.CanvasTexture => {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  draw(canvas.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};
const noiseTexture = (repeat: [number, number]) => canvasTexture((ctx, size) => {
  ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5200; i++) {
    const v = 228 + Math.floor(seeded(i, 7) * 27);
    ctx.fillStyle = `rgb(${v - 12},${v - 4},${v + 4})`;
    ctx.fillRect(seeded(i, 11) * size, seeded(i, 13) * size, 2, 2);
  }
}, repeat);
const pavementTexture = () => canvasTexture((ctx, size) => {
  ctx.fillStyle = '#e8e8e8'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const v = 195 + Math.floor(seeded(i, 17) * 45);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(seeded(i, 19) * size, seeded(i, 23) * size, 2, 2);
  }
  ctx.strokeStyle = 'rgba(70,74,80,0.34)'; ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
}, [26, 26]);
const waterTexture = () => canvasTexture((ctx, size) => {
  ctx.fillStyle = '#4d8296'; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 320; i++) {
    const y = seeded(i, 29) * size, x = seeded(i, 31) * size;
    const len = 6 + seeded(i, 37) * 18; // short glints, not road dashes (v6 loop 1)
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(16,60,84,0.22)';
    ctx.lineWidth = 1 + seeded(i, 41) * 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  }
}, [2, 10]);

export interface LightingConf {
  zenith: string; mid: string; horizon: string;
  sun: [number, number, number]; sunColor: string; sunIntensity: number;
  hemiSky: string; hemiGround: string; hemi: number;
  rim: [number, number, number]; rimColor: string; rimIntensity: number;
  envIntensity: number; fogNear: number; fogFar: number;
}

export const LIGHTING: Record<string, LightingConf> = {
  golden: {zenith: '#6f96c4', mid: '#e8b07e', horizon: '#f2c894',
    sun: [14, 4.5, 6], sunColor: '#ffb87a', sunIntensity: 3.0,
    hemiSky: '#8fb0d8', hemiGround: '#d8c4a8', hemi: 0.48,
    rim: [-10, 6, 16], rimColor: '#ffd2a0', rimIntensity: 0.85,
    envIntensity: 0.35, fogNear: 32, fogFar: 110},
  dawn: {zenith: '#7ba7c9', mid: '#ecc493', horizon: '#f0d9ac',
    sun: [14, 4.2, -6], sunColor: '#ffc490', sunIntensity: 2.6,
    hemiSky: '#a8c4dc', hemiGround: '#d8c8a8', hemi: 0.5,
    rim: [-10, 6, 14], rimColor: '#ffe0b8', rimIntensity: 0.9,
    envIntensity: 0.4, fogNear: 34, fogFar: 115},
  day: {zenith: '#6f9fd0', mid: '#bcd6ee', horizon: '#e3ecf2',
    sun: [10, 18, -8], sunColor: '#fff1dd', sunIntensity: 3.0,
    hemiSky: '#bcd2ea', hemiGround: '#cfc4ae', hemi: 0.55,
    rim: [-8, 8, 14], rimColor: '#ffffff', rimIntensity: 0.4,
    envIntensity: 0.55, fogNear: 40, fogFar: 130},
  dusk: {zenith: '#4a5a86', mid: '#c98a6a', horizon: '#e8a878',
    sun: [15, 3.0, 8], sunColor: '#ffab7d', sunIntensity: 2.0,
    hemiSky: '#8d97c4', hemiGround: '#b8a894', hemi: 0.56,
    rim: [-10, 5, 16], rimColor: '#ffb088', rimIntensity: 0.9,
    envIntensity: 0.32, fogNear: 28, fogFar: 95},
  night: {zenith: '#101c30', mid: '#24344e', horizon: '#3a4a63',
    sun: [-8, 14, -8], sunColor: '#a9c2e8', sunIntensity: 0.8,
    hemiSky: '#33415e', hemiGround: '#2a2e38', hemi: 0.18,
    rim: [8, 6, 14], rimColor: '#ffd9a0', rimIntensity: 0.5,
    envIntensity: 0.12, fogNear: 22, fogFar: 80},
};

const SkyDome: React.FC<{conf: LightingConf}> = ({conf}) => {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: {value: new THREE.Color(conf.zenith)},
      mid: {value: new THREE.Color(conf.mid)},
      horizon: {value: new THREE.Color(conf.horizon)},
      below: {value: new THREE.Color(conf.horizon).multiplyScalar(0.92)},
      sunDir: {value: new THREE.Vector3(...conf.sun).normalize()},
      sunColor: {value: new THREE.Color(conf.sunColor)},
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 below; uniform vec3 sunDir; uniform vec3 sunColor;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 col = mix(horizon, mid, smoothstep(0.02, 0.18, h));
        col = mix(col, zenith, smoothstep(0.18, 0.55, h));
        col = mix(below, col, smoothstep(-0.08, 0.02, h));
        float s = max(dot(dir, sunDir), 0.0);
        col += sunColor * (pow(s, 24.0) * 0.55 + pow(s, 350.0) * 1.2);
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [conf]);
  return (
    <mesh material={material} position={[0, 0, 14]} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[280, 32, 16]} />
    </mesh>
  );
};

export const LightingRig: React.FC<{preset: string; lead: [number, number, number]}> =
({preset, lead}) => {
  const conf = LIGHTING[preset] ?? LIGHTING.day;
  const target = useMemo(() => new THREE.Object3D(), []);
  // Shadow frustum follows the lead actor, snapped to a 1 m grid so texels
  // do not swim. 2048 map over +/-14 m = 73 texels/m.
  const snapX = Math.round(lead[0]), snapZ = Math.round(lead[2]);
  return (
    <>
      <SkyDome conf={conf} />
      <hemisphereLight args={[conf.hemiSky, conf.hemiGround, conf.hemi]} />
      <primitive object={target} position={[snapX, 0, snapZ]} />
      <directionalLight target={target}
        position={[snapX + conf.sun[0], conf.sun[1], snapZ + conf.sun[2]]}
        intensity={conf.sunIntensity} color={conf.sunColor} castShadow
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-14} shadow-camera-right={14}
        shadow-camera-top={14} shadow-camera-bottom={-14}
        shadow-camera-near={1} shadow-camera-far={60}
        shadow-radius={3} shadow-bias={-0.0002} shadow-normalBias={0.03} />
      <directionalLight position={[lead[0] + conf.rim[0], conf.rim[1], lead[2] + conf.rim[2]]}
        intensity={conf.rimIntensity} color={conf.rimColor} />
    </>
  );
};

const HdriGate: React.FC<{intensity: number}> = ({intensity}) => {
  useHdriEnvironment('assets/snowy-hillside.hdr', intensity);
  return null;
};

// Layered-sine heightfield; valley carved along x=0 so the road/river sits flat.
export const heightAt = (x: number, z: number, amp: number) => {
  const valley = Math.min(1, Math.max(0, (Math.abs(x) - 6) / 10));
  const v = valley * valley;
  const hills = Math.sin(x * 0.16 + z * 0.05) * Math.cos(z * 0.11) * 2.2
    + Math.sin(x * 0.045 - z * 0.03) * 5.5
    + Math.sin((x + z) * 0.35) * 0.5;
  const far = Math.max(0, (z - 34) / 26) * 20 * (0.6 + 0.4 * Math.sin(x * 0.08));
  return v * hills * amp + far - 0.12;
};

const Terrain: React.FC<{palette: {low: string; rock: string; high: string}; amp?: number}> =
({palette, amp = 1}) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(110, 120, 128, 128);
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
      const rockW = Math.min(1, Math.max(0, (0.80 - up) * 3.2));
      const highW = Math.min(1, Math.max(0, (y - 3.2) / 6)) * Math.min(1, Math.max(0, (up - 0.45) * 2.4));
      c.copy(low).lerp(rock, rockW).lerp(high, highW);
      // Deterministic value breakup so facets never read as flat paper.
      const n = 0.92 + seeded(Math.round(x * 3), Math.round(z * 3)) * 0.16;
      colors.set([c.r * n, c.g * n, c.b * n], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [palette, amp]);
  const map = useMemo(() => noiseTexture([26, 26]), []);
  return (
    <mesh receiveShadow geometry={geo}>
      <meshStandardMaterial vertexColors map={map} roughness={0.88} metalness={0} envMapIntensity={0.35} />
    </mesh>
  );
};

// Distant ridge silhouette layer; fog does the aerial perspective.
const Ridge: React.FC<{z: number; baseH: number; varH: number; color: string; seed: number}> =
({z, baseH, varH, color, seed}) => {
  const geo = useMemo(() => {
    const seg = 56, positions: number[] = [], indices: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const x = -130 + (260 * i) / seg;
      const h = baseH + varH * (0.5 + 0.5 * Math.sin(i * 0.7 + seed) * Math.sin(i * 0.23 + seed * 2));
      positions.push(x, -3, 0, x, h, 0);
      if (i < seg) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, [baseH, varH, seed]);
  return (
    <mesh geometry={geo} position={[0, 0, z]}>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
};

const Road: React.FC<{color: string; track: string; width?: number; dashes?: boolean}> =
({color, track, width = 4.4, dashes = false}) => (
  <group>
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]}>
      <planeGeometry args={[width, 64]} />
      <meshStandardMaterial color={color} roughness={0.72} envMapIntensity={0.45} />
    </mesh>
    {[-0.87, 0.87].map((x) => (
      <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.035, 14]}>
        <planeGeometry args={[0.62, 64]} />
        <meshStandardMaterial color={track} roughness={0.6} envMapIntensity={0.45} />
      </mesh>
    ))}
    {dashes ? Array.from({length: 34}, (_, i) => (
      <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, -14 + i * 1.9]}>
        <planeGeometry args={[0.14, 0.9]} />
        <meshStandardMaterial color="#e8e2d2" roughness={0.8} />
      </mesh>
    )) : null}
  </group>
);

// Soft contact shadow: grounds anything standing on the ground.
export const ContactBlob: React.FC<{scale: [number, number]; opacity?: number; y?: number}> =
({scale, opacity = 0.38, y = 0.015}) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y, 0]} scale={[scale[0], scale[1], 1]}
    renderOrder={1}>
    <planeGeometry args={[1, 1]} />
    <meshBasicMaterial color="#000000" map={softDotTexture()} transparent
      opacity={opacity} depthWrite={false} />
  </mesh>
);

interface ScatterSpec {
  asset: string; seed: number; count: number; minX: number; spreadX: number;
  zMin: number; zMax: number; sMin: number; sMax: number;
  /** GLB origin offset: y = heightAt + yFactor * scale - sink. */
  yFactor: number; amp?: number; castShadow?: boolean;
  materialOverride?: Record<string, string>; tintJitter?: boolean; tintColor?: string; sink?: number;
}

// Cloned GLB scatter (hero band only; far density is instanced).
const GlbScatter: React.FC<ScatterSpec> = (spec) => {
  const scene = useGlb(assetFile(spec.asset));
  const items = useMemo(() => {
    if (!scene) return [];
    return Array.from({length: spec.count}, (_, i) => {
      const sign = seeded(spec.seed, i + 3) < 0.55 ? -1 : 1;
      const x = sign * (spec.minX + seeded(spec.seed, i) * spec.spreadX);
      let z = spec.zMin + seeded(spec.seed, i + 50) * (spec.zMax - spec.zMin);
      if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z = Math.max(spec.zMin, z - 20);
      const s = spec.sMin + seeded(spec.seed, i + 90) * (spec.sMax - spec.sMin);
      const clone = scene.clone(true);
      const tint = 0.92 + seeded(spec.seed, i + 170) * 0.08;
      clone.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = spec.castShadow ?? false;
        mesh.receiveShadow = true;
        const m = mesh.material as THREE.MeshStandardMaterial;
        const override = spec.materialOverride?.[(m.name || '').toLowerCase()];
        if (override) {
          mesh.material = new THREE.MeshStandardMaterial(
            {color: override, roughness: 0.95, envMapIntensity: 0.4});
        } else if (spec.tintJitter && 'color' in m) {
          const cm = m.clone();
          cm.color.multiplyScalar(tint);
          if (spec.tintColor) cm.color.multiply(new THREE.Color(spec.tintColor));
          cm.roughness = 0.95; cm.metalness = 0; cm.envMapIntensity = 0.4;
          mesh.material = cm;
        }
      });
      const groundY = spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1);
      const y = groundY + spec.yFactor * s - (spec.sink ?? 0.35);
      return {x, y, z, s, clone,
        sx: 0.9 + seeded(spec.seed, i + 210) * 0.2,
        sy: 0.95 + seeded(spec.seed, i + 250) * 0.3,
        rot: seeded(spec.seed, i + 130) * Math.PI * 2};
    });
  }, [spec, scene]);
  return (
    <>{items.map((it, i) => (
      <group key={i} position={[it.x, it.y, it.z]}
        scale={[it.s * it.sx, it.s * it.sy, it.s * it.sx]} rotation={[0, it.rot, 0]}>
        <primitive object={it.clone} />
      </group>
    ))}</>
  );
};

// v10 procedural pine (EZ-Tree route evaluated in research; own code, no
// asset licence at all): 7 drooping branch tiers with per-vertex jitter so
// the silhouette is irregular, not a perfect toy cone. Unit height 2.1 and
// width ~0.68 match the old Kenney pine footprint, so placement/scale data
// is unchanged. Three seeded variants, instanced (6 draw calls total).
const pineLeafGeometry = (variant: number): THREE.BufferGeometry => {
  const tiers: THREE.BufferGeometry[] = [];
  const tierCount = 7;
  for (let i = 0; i < tierCount; i++) {
    const t = i / (tierCount - 1);
    const r = 0.31 * (1 - t * 0.74) * (0.92 + seeded(variant * 31 + i, 5) * 0.16);
    const h = 0.34 - t * 0.1;
    const g = new THREE.ConeGeometry(r, h, 9, 1, true);
    const pos = g.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      const rim = y < -h / 2 + 0.01;
      const j = 0.82 + seeded(variant * 101 + i * 17, v * 3 + 1) * 0.36;
      pos.setX(v, x * j + (seeded(variant + i, v + 40) - 0.5) * 0.03);
      pos.setZ(v, z * j + (seeded(variant + i, v + 80) - 0.5) * 0.03);
      if (rim) pos.setY(v, y - 0.02 - seeded(variant + i, v + 120) * 0.04);
    }
    g.computeVertexNormals();
    g.translate((seeded(variant, i + 200) - 0.5) * 0.05,
      0.52 + t * 1.42, (seeded(variant, i + 300) - 0.5) * 0.05);
    tiers.push(g);
  }
  const core = new THREE.ConeGeometry(0.19, 1.75, 8, 1, true);
  core.translate(0, 1.28, 0);
  tiers.push(core);
  const tip = new THREE.ConeGeometry(0.07, 0.34, 7, 1, true);
  tip.translate(0, 2.02, 0);
  tiers.push(tip);
  return mergeGeometries(tiers)!;
};
const pineBarkGeometry = (): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(0.035, 0.075, 0.85, 7);
  g.translate(0, 0.42, 0);
  return g;
};

const PineForest: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  zMin: number; zMax: number; sMin: number; sMax: number; amp?: number;
  nearColor: string; farColor: string; barkColor: string; fixedX?: number}> = (spec) => {
  const meshes = useMemo(() => {
    const variants = [0, 1, 2].map(pineLeafGeometry);
    const barkGeo = pineBarkGeometry();
    const per = Math.ceil(spec.count / variants.length);
    const out: THREE.InstancedMesh[] = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
      e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const near = new THREE.Color(spec.nearColor), far = new THREE.Color(spec.farColor),
      c = new THREE.Color();
    variants.forEach((leafGeo, variant) => {
      const n = Math.min(per, spec.count - variant * per);
      if (n <= 0) return;
      const leaf = new THREE.InstancedMesh(leafGeo,
        new THREE.MeshStandardMaterial({roughness: 0.95, flatShading: true,
          side: THREE.DoubleSide, envMapIntensity: 0.4}), n);
      const bark = new THREE.InstancedMesh(barkGeo,
        new THREE.MeshStandardMaterial({color: spec.barkColor, roughness: 0.95,
          envMapIntensity: 0.4}), n);
      for (let k = 0; k < n; k++) {
        const i = variant * per + k;
        const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
        const x = spec.fixedX !== undefined
          ? sign * spec.fixedX
          : sign * (spec.minX + Math.pow(seeded(spec.seed, i), 1.4) * spec.spreadX);
        let z = spec.zMin + seeded(spec.seed, i + 50) * (spec.zMax - spec.zMin);
        const s = spec.sMin + seeded(spec.seed, i + 90) * (spec.sMax - spec.sMin);
        if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z = Math.max(spec.zMin, z - 28);
        const y = (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1)) - 0.7;
        e.set((seeded(spec.seed, i + 410) - 0.5) * 0.05,
          seeded(spec.seed, i + 130) * Math.PI * 2,
          (seeded(spec.seed, i + 420) - 0.5) * 0.05);
        q.setFromEuler(e);
        v.set(x, y, z);
        sc.set(s * (0.9 + seeded(spec.seed, i + 210) * 0.2),
               s * (0.95 + seeded(spec.seed, i + 250) * 0.3),
               s * (0.9 + seeded(spec.seed, i + 290) * 0.2));
        m4.compose(v, q, sc);
        leaf.setMatrixAt(k, m4);
        bark.setMatrixAt(k, m4);
        const distK = Math.min(1, Math.abs(x) / 42);
        c.copy(near).lerp(far, distK * 0.85)
          .multiplyScalar(0.82 + seeded(spec.seed, i + 330) * 0.36);
        leaf.setColorAt(k, c);
      }
      leaf.instanceMatrix.needsUpdate = true;
      bark.instanceMatrix.needsUpdate = true;
      if (leaf.instanceColor) leaf.instanceColor.needsUpdate = true;
      leaf.receiveShadow = true; bark.receiveShadow = true;
      leaf.castShadow = true;
      leaf.frustumCulled = false; bark.frustumCulled = false;
      out.push(leaf, bark);
    });
    return out;
  }, [spec]);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
};

// Hero procedural pines near the bank/road (replaces cone GLB scatter).
const HeroPines: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; color: string; barkColor: string}> = (spec) => {
  const geos = useMemo(() => [0, 1, 2].map(pineLeafGeometry), []);
  const barkGeo = useMemo(pineBarkGeometry, []);
  return <>{Array.from({length: spec.count}, (_, i) => {
    const sign = seeded(spec.seed, i + 3) < 0.55 ? -1 : 1;
    const x = sign * (spec.minX + seeded(spec.seed, i) * spec.spreadX);
    const z = -4 + seeded(spec.seed, i + 50) * 42;
    const s = 3.6 + seeded(spec.seed, i + 90) * 1.6;
    const y = heightAt(x, z, spec.amp ?? 1) - 0.55;
    const tint = new THREE.Color(spec.color)
      .multiplyScalar(0.88 + seeded(spec.seed, i + 170) * 0.24);
    return (
      <group key={i} position={[x, y, z]} scale={[s, s * (0.95 + seeded(spec.seed, i + 250) * 0.25), s]}
        rotation={[0, seeded(spec.seed, i + 130) * Math.PI * 2, 0]}>
        <mesh geometry={geos[i % 3]} castShadow receiveShadow>
          <meshStandardMaterial color={tint} roughness={0.95} flatShading
            side={THREE.DoubleSide} envMapIntensity={0.4} />
        </mesh>
        <mesh geometry={barkGeo} castShadow>
          <meshStandardMaterial color={spec.barkColor} roughness={0.95} envMapIntensity={0.4} />
        </mesh>
      </group>
    );
  })}</>;
};

// Instanced rocks: cheap set dressing that kills emptiness.
const Rocks: React.FC<{seed: number; count: number; minX: number; spreadX: number;
  amp?: number; color: string; sMax?: number}> = (spec) => {
  const mesh = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(0.5, 0);
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.95, flatShading: true, envMapIntensity: 0.3});
    const inst = new THREE.InstancedMesh(geo, mat, spec.count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const base = new THREE.Color(spec.color);
    for (let i = 0; i < spec.count; i++) {
      const sign = seeded(spec.seed, i + 3) < 0.5 ? -1 : 1;
      let ax = spec.minX + seeded(spec.seed, i) * spec.spreadX;
      // Keep the camera corridor (7<|x|<11.5) clear of foreground rocks.
      if (spec.amp !== 0 && ax > 7 && ax < 11.5) ax = 11.5 + seeded(spec.seed, i + 400) * 3;
      const x = sign * ax;
      let z = -8 + seeded(spec.seed, i + 50) * 52;
      if (spec.amp !== 0 && heightAt(x, z, spec.amp ?? 1) > 5) z -= 20;
      const s = 0.25 + seeded(spec.seed, i + 90) * ((spec.sMax ?? 0.95) - 0.25);
      e.set(seeded(spec.seed, i + 130) * 0.6, seeded(spec.seed, i + 170) * Math.PI * 2,
            seeded(spec.seed, i + 210) * 0.6);
      q.setFromEuler(e);
      v.set(x, (spec.amp === 0 ? 0 : heightAt(x, z, spec.amp ?? 1)) + s * 0.02, z);
      sc.set(s, s * (0.6 + seeded(spec.seed, i + 250) * 0.5), s);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.copy(base).multiplyScalar(0.85 + seeded(spec.seed, i + 290) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true; inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [spec]);
  return <primitive object={mesh} />;
};

const Cabin: React.FC<{position: [number, number, number]; rotationY?: number; scale?: number}> =
({position, rotationY = 0, scale = 1}) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
    <ContactBlob scale={[3.6, 3.0]} opacity={0.3} />
    <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
      <boxGeometry args={[2.4, 1.5, 1.9]} />
      <meshStandardMaterial color="#6e4a2f" roughness={0.9} envMapIntensity={0.35} />
    </mesh>
    <mesh castShadow position={[0, 1.9, 0]} rotation={[0, Math.PI / 4, 0]}>
      <coneGeometry args={[1.8, 0.85, 4]} />
      <meshStandardMaterial color="#e6eef6" roughness={1} flatShading envMapIntensity={0.35} />
    </mesh>
    {[-0.6, 0.6].map((x) => (
      <mesh key={x} position={[x, 0.85, 0.96]}>
        <planeGeometry args={[0.45, 0.5]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb84d" emissiveIntensity={2.2}
          toneMapped={false} />
      </mesh>
    ))}
  </group>
);


// v7 sky life: drifting cloud clusters + flapping birds. v6 frames showed
// empty sky taking the top third (river hook especially); viral bar wants
// foreground/mid/background layers in every frame, sky included.
const Clouds: React.FC<{seed: number; t: number; tint: string}> = ({seed, t, tint}) => (
  <>{Array.from({length: 10}, (_, i) => {
    const speed = 0.25 + seeded(seed, i + 700) * 0.3;
    const fixed = [[-18, 12, -26], [-30, 15, -8], [-8, 11, -38]][i];
    const x = fixed ? fixed[0] + t * speed : -46 + ((seeded(seed, i + 710) * 92 + t * speed) % 92);
    const y = fixed ? fixed[1] : 10.5 + seeded(seed, i + 720) * 6;
    const z = fixed ? fixed[2] : -34 + seeded(seed, i + 730) * 96;
    const sc = 2.6 + seeded(seed, i + 740) * 3.2;
    return (
      <group key={i} position={[x, y, z]} scale={[sc, sc * 0.32, sc * 0.6]}>
        {[0, 0.9, -0.85, 0.45].map((ox, j) => (
          <mesh key={j} position={[ox, j === 3 ? 0.28 : 0, (j % 2) * 0.3]}>
            <sphereGeometry args={[j === 0 ? 1 : 0.72, 12, 10]} />
            <meshBasicMaterial color={tint} transparent opacity={0.42} depthWrite={false} />
          </mesh>
        ))}
      </group>
    );
  })}</>
);

const Birds: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 7}, (_, i) => {
    const x = -30 + ((i * 4.7 + t * (2.2 + seeded(seed, i + 800) * 0.8)) % 62);
    const y = 7.2 + seeded(seed, i + 810) * 3.4 + Math.sin(t * 1.7 + i * 2) * 0.35;
    const z = -16 + seeded(seed, i + 820) * 52;
    const flap = Math.sin(t * 9 + i * 1.7) * 0.55;
    return (
      <group key={i} position={[x, y, z]} rotation={[0, -0.35, 0]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.42, 0, 0]} rotation={[0, 0, side * flap]}>
            <boxGeometry args={[0.88, 0.04, 0.2]} />
            <meshBasicMaterial color="#2c3540" />
          </mesh>
        ))}
      </group>
    );
  })}</>
);

// v7 foreground fill: low props in the near band (x 2.9-5.4) so the bottom
// ~33% of frame carries texture/objects instead of flat snow/water/asphalt.
// Kept low (<1 m) so they dress the foreground without wiping the subject.
const SnowMounds: React.FC<{seed: number}> = ({seed}) => (
  <>{Array.from({length: 46}, (_, i) => {
    const sign = seeded(seed, i + 900) < 0.5 ? -1 : 1;
    const x = sign * (3.4 + seeded(seed, i + 910) * 2.4);
    const z = -8 + seeded(seed, i + 920) * 52;
    const sc = 0.18 + seeded(seed, i + 930) * 0.26;
    return (
      <mesh key={i} receiveShadow castShadow position={[x, -0.03, z]}
        scale={[sc, sc * 0.34, sc * (0.7 + seeded(seed, i + 940) * 0.5)]}
        rotation={[0, seeded(seed, i + 950) * 3, 0]}>
        <sphereGeometry args={[1, 12, 9]} />
        <meshStandardMaterial color={i % 3 === 0 ? '#c9d9ea' : '#dde8f2'}
          roughness={0.95} envMapIntensity={0.35} />
      </mesh>
    );
  })}</>
);

const ReedsAndPads: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>
    {Array.from({length: 60}, (_, i) => {
      const sign = seeded(seed, i + 1000) < 0.5 ? -1 : 1;
      const x = sign * (5.05 + seeded(seed, i + 1010) * 0.55);
      const z = -8 + seeded(seed, i + 1020) * 52;
      const h = 0.18 + seeded(seed, i + 1030) * 0.2;
      return (
        <mesh key={`r${i}`} position={[x, h / 2, z]}
          rotation={[(seeded(seed, i + 1040) - 0.5) * 0.22, 0,
            (seeded(seed, i + 1050) - 0.5) * 0.22 + Math.sin(t * 1.3 + i) * 0.03]}>
          <cylinderGeometry args={[0.008, 0.015, h, 5]} />
          <meshStandardMaterial color={i % 4 === 0 ? '#7a8a4a' : '#4d6b3f'} roughness={0.95} />
        </mesh>
      );
    })}
    {Array.from({length: 34}, (_, i) => {
      const sign = seeded(seed, i + 1100) < 0.5 ? -1 : 1;
      const x = sign * (3.5 + seeded(seed, i + 1110) * 1.1);
      const z = -8 + ((seeded(seed, i + 1120) * 52 + t * 0.35) % 52);
      const r = 0.09 + seeded(seed, i + 1130) * 0.11;
      return (
        <mesh key={`p${i}`} rotation={[-Math.PI / 2, 0, seeded(seed, i + 1140) * 3]}
          position={[x, 0.085, z]}>
          <circleGeometry args={[r, 14]} />
          <meshStandardMaterial color={i % 5 === 0 ? '#5d7f4a' : '#3f6b46'}
            roughness={0.8} envMapIntensity={0.5} />
        </mesh>
      );
    })}
    {/* Foam edge where water meets both banks. */}
    {[-4.82, 4.82].map((x) => (
      <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.08, 14]}>
        <planeGeometry args={[0.34, 64]} />
        <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
          opacity={0.16 + 0.05 * Math.sin(t * 2.1 + x)} />
      </mesh>
    ))}
  </>
);


// Grass tufts texturing the river banks: v7/v8 tracking shot bottom half
// was a plain dark-green bank. v9: instanced (1 draw call) 1100 tufts over
// a wider band with height/colour variance, so the bank reads as ground
// cover instead of a flat strip with sparse toy cones.
const GrassTufts: React.FC<{seed: number}> = ({seed}) => {
  const mesh = useMemo(() => {
    const geo = new THREE.ConeGeometry(0.09, 1, 6);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial(
      {roughness: 0.95, flatShading: true, envMapIntensity: 0.3});
    const count = 2600;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
      v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const palette = ['#7d9a55', '#5d7f4a', '#4a6b42', '#8aa860', '#55704a'];
    for (let i = 0; i < count; i++) {
      const sign = seeded(seed, i + 1300) < 0.5 ? -1 : 1;
      const x = sign * (5.15 + Math.pow(seeded(seed, i + 1310), 1.3) * 3.4);
      const z = -8 + seeded(seed, i + 1320) * 52;
      const h = 0.05 + seeded(seed, i + 1330) * 0.09;
      e.set((seeded(seed, i + 1340) - 0.5) * 0.4, seeded(seed, i + 1360) * 3,
            (seeded(seed, i + 1350) - 0.5) * 0.4);
      q.setFromEuler(e);
      v.set(x, heightAt(x, z, 0.75) - 0.05, z);
      const w = 0.35 + seeded(seed, i + 1370) * 0.5;
      sc.set(w, h, w);
      m4.compose(v, q, sc);
      inst.setMatrixAt(i, m4);
      c.set(palette[i % palette.length])
        .multiplyScalar(0.85 + seeded(seed, i + 1380) * 0.3);
      inst.setColorAt(i, c);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.receiveShadow = true; inst.frustumCulled = false;
    return inst;
  }, [seed]);
  return <primitive object={mesh} />;
};


// v10 river bank foreground redesign: Varanasi ghat stone steps descending
// to the water on both banks (story-true), segmented with mooring posts,
// replacing the plain dark-green bank strip that filled the tracking-shot
// foreground in v9. Floating diyas on the water: dawn story detail.
const GhatSteps: React.FC<{seed: number}> = ({seed}) => (
  <>
    {[-1, 1].map((side) => (
      <group key={side}>
        {Array.from({length: 8}, (_, seg) => {
          const z0 = -8 + seg * 8;
          if (seg % 3 === 2) return null; // gaps: grass bank shows between ghats
          return (
            <group key={seg}>
              {[0, 1, 2, 3].map((step) => (
                <mesh key={step} receiveShadow castShadow
                  position={[side * (4.88 + step * 0.55), 0.08 + step * 0.13, z0 + 3.4]}>
                  <boxGeometry args={[0.6, 0.16 + step * 0.26, 5.2]} />
                  <meshStandardMaterial roughness={0.95} envMapIntensity={0.3}
                    color={['#7e7466', '#6f6455', '#877c6c', '#776b5c'][(step + seg) % 4]} />
                </mesh>
              ))}
              {[-2.6, 0, 2.6].map((dz, j) => (
                <mesh key={j} castShadow position={[side * 4.92, 0.42, z0 + 3.4 + dz]}>
                  <cylinderGeometry args={[0.055, 0.07, 0.85, 7]} />
                  <meshStandardMaterial color="#4d3a28" roughness={0.95} />
                </mesh>
              ))}
            </group>
          );
        })}
      </group>
    ))}
  </>
);


// Near-bank foreground dressing (bottom of tracking frame): dirt path along
// the bank + squashed bush blobs + stones, both sides.
const BankForeground: React.FC<{seed: number}> = ({seed}) => {
  const pathMap = useMemo(() => noiseTexture([2, 40]), []);
  return (
    <>
      {[-7.3, 7.3].map((x) => (
        <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.16, 14]}>
          <planeGeometry args={[0.95, 64]} />
          <meshStandardMaterial color="#77684e" map={pathMap} roughness={0.97} envMapIntensity={0.25} />
        </mesh>
      ))}
      {Array.from({length: 70}, (_, i) => {
        const sign = seeded(seed, i + 1600) < 0.5 ? -1 : 1;
        const x = sign * (6.1 + seeded(seed, i + 1610) * 2.6);
        const z = -8 + seeded(seed, i + 1620) * 52;
        const sc = 0.22 + seeded(seed, i + 1630) * 0.34;
        const y = heightAt(x, z, 0.75);
        return (
          <mesh key={i} castShadow receiveShadow position={[x, y + sc * 0.32, z]}
            scale={[sc, sc * 0.62, sc]} rotation={[0, seeded(seed, i + 1640) * 3, 0]}>
            <icosahedronGeometry args={[1, 1]} />
            <meshStandardMaterial roughness={0.95} flatShading envMapIntensity={0.3}
              color={['#4d6b3f', '#5d7f4a', '#3f5f3c', '#67854e'][i % 4]} />
          </mesh>
        );
      })}
    </>
  );
};

const Diyas: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>{Array.from({length: 26}, (_, i) => {
    const z = -8 + ((seeded(seed, i + 1500) * 52 + t * 0.55) % 52);
    const x = (seeded(seed, i + 1510) - 0.5) * 7.6;
    const flicker = 0.75 + 0.25 * Math.sin(t * 7 + i * 2.3);
    return (
      <group key={i} position={[x, 0.1 + Math.sin(t * 1.6 + i) * 0.015, z]}>
        <mesh>
          <cylinderGeometry args={[0.09, 0.05, 0.05, 8]} />
          <meshStandardMaterial color="#7a4a2a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.07, 0]} scale={[1, 1.7, 1]}>
          <sphereGeometry args={[0.035, 8, 8]} />
          <meshStandardMaterial color="#ffd98a" emissive="#ffab3d"
            emissiveIntensity={2.6 * flicker} toneMapped={false} />
        </mesh>
      </group>
    );
  })}</>
);

const CityForeground: React.FC<{seed: number}> = ({seed}) => (
  <>
    {/* Traffic cones on the curb line: story-true foreground pops. */}
    {Array.from({length: 12}, (_, i) => {
      const x = i % 2 === 0 ? -3.35 : 3.35;
      const z = -4 + i * 4.4 + seeded(seed, i + 1200) * 1.2;
      return (
        <group key={`c${i}`} position={[x, 0, z]}>
          <mesh castShadow position={[0, 0.26, 0]}>
            <coneGeometry args={[0.19, 0.52, 12]} />
            <meshStandardMaterial color="#c65a28" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.30, 0]}>
            <cylinderGeometry args={[0.115, 0.14, 0.1, 12]} />
            <meshStandardMaterial color="#e8e4da" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <boxGeometry args={[0.4, 0.05, 0.4]} />
            <meshStandardMaterial color="#a84c22" roughness={0.9} />
          </mesh>
        </group>
      );
    })}
    {/* Crosswalk stripes + yellow/black curb paint: road-surface detail
        that fills the bottom foreground in tracking shots. */}
    {[-2, 12, 26, 40].map((z) => (
      <group key={`x${z}`}>
        {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.05, z]}>
            <planeGeometry args={[0.72, 2.3]} />
            <meshStandardMaterial color="#cfc9b8" roughness={0.9} />
          </mesh>
        ))}
      </group>
    ))}
    {Array.from({length: 26}, (_, i) => (
      <group key={`k${i}`}>
        {[-3.28, 3.28].map((x) => (
          <mesh key={x} position={[x, 0.09, -7 + i * 2.1]}>
            <boxGeometry args={[0.16, 0.18, 1.05]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#c9a227' : '#2e3236'} roughness={0.85} />
          </mesh>
        ))}
      </group>
    ))}
  </>
);

const MOUNTAIN_PALETTE = {low: '#eef2f6', rock: '#5d6b7d', high: '#f7f3ea'};
const RIVER_PALETTE = {low: '#5c7350', rock: '#6b6a5e', high: '#7d94a4'};

const Mountain: React.FC<{seed: number; t: number}> = ({seed, t}) => (
  <>
    <HdriGate intensity={LIGHTING.golden.envIntensity} />
    <Terrain palette={MOUNTAIN_PALETTE} />
    <Ridge z={62} baseH={9} varH={11} color="#6d87a3" seed={3} />
    <Ridge z={88} baseH={15} varH={15} color="#93a9bd" seed={7} />
    <Road color="#c3d2e0" track="#7e93a8" />
    <GlbScatter asset="snow-pine" seed={seed} count={8} minX={6.5} spreadX={5.5}
      zMin={-4} zMax={40} sMin={3.4} sMax={5.0} yFactor={0.95}
      castShadow tintJitter />
    <PineForest seed={seed + 40} count={260} minX={10} spreadX={26}
      zMin={-12} zMax={58} sMin={3.5} sMax={6.5}
      nearColor="#1e4038" farColor="#6d8a94" barkColor="#4a3a2c" />
    <Rocks seed={seed + 80} count={90} minX={3.2} spreadX={11} color="#6d7f92" sMax={0.7} />
    <Cabin position={[-9.5, heightAt(-9.5, 18, 1) - 0.1, 18]} rotationY={0.5} scale={1.6} />
    <Cabin position={[10.5, heightAt(10.5, 28, 1) - 0.1, 28]} rotationY={-0.6} scale={1.9} />
    <SnowMounds seed={seed} />
    <Clouds seed={seed} t={t} tint="#f4e4d2" />
    <Birds seed={seed} t={t} />
  </>
);

const River: React.FC<{seed: number; t: number; lead: [number, number, number]}> =
({seed, t, lead}) => {
  const waterMap = useMemo(() => waterTexture(), []);
  const bankMap = useMemo(() => noiseTexture([3, 40]), []);
  waterMap.offset.y = -((t * 0.02) % 1);
  return (
  <>
    <HdriGate intensity={LIGHTING.dawn.envIntensity} />
    <Terrain palette={RIVER_PALETTE} amp={0.75} />
    <Ridge z={66} baseH={7} varH={9} color="#68879a" seed={5} />
    <Ridge z={92} baseH={12} varH={13} color="#93aeb8" seed={9} />
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 14]}>
      <planeGeometry args={[10, 64]} />
      <meshPhysicalMaterial color="#0a4258" map={waterMap} roughness={0.65} metalness={0}
        clearcoat={0.05} clearcoatRoughness={0.4} envMapIntensity={0.06} />
    </mesh>
    {[-5.6, 5.6].map((x) => (
      <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.04, 14]}>
        <planeGeometry args={[1.8, 64]} />
        <meshStandardMaterial color="#77875f" map={bankMap} roughness={0.97} envMapIntensity={0.25} />
      </mesh>
    ))}
    {/* Muddy waterline edge so bank/water boundary is not a hard ruler line. */}
    {[-4.95, 4.95].map((x) => (
      <mesh key={`mud${x}`} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.055, 14]}>
        <planeGeometry args={[0.55, 64]} />
        <meshStandardMaterial color="#5d5340" map={bankMap} roughness={0.9} envMapIntensity={0.3} />
      </mesh>
    ))}
    {/* Sun glitter streaks drifting downstream. */}
    {Array.from({length: 40}, (_, i) => {
      const z = -10 + ((i * 1.37 + t * 1.1) % 52);
      const x = (seeded(seed, i + 400) - 0.5) * 8.4;
      return (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.09, z]}>
          <planeGeometry args={[0.22 + seeded(seed, i) * 0.38, 0.05]} />
          <meshBasicMaterial color="#ffe2b0" transparent depthWrite={false}
            opacity={0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 3 + i))} />
        </mesh>
      );
    })}
    {/* Wake: two fading foam strips behind the boat. */}
    <group position={[lead[0], 0.085, lead[2] - 1.9]}>
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, s * 0.21]} position={[s * 0.8, 0, -1.9]}>
          <planeGeometry args={[0.22, 3.8]} />
          <meshBasicMaterial color="#e8f2f2" transparent opacity={0.08} depthWrite={false} />
        </mesh>
      ))}
    </group>
    {/* Bow/side foam hugging the hull so water contact reads in close shots. */}
    <group position={[lead[0], 0.09, lead[2] + 0.4]}>
      {[-1, 1].map((sd) => (
        <mesh key={sd} rotation={[-Math.PI / 2, 0, sd * 0.06]} position={[sd * 0.95, 0, 0]}>
          <planeGeometry args={[0.3, 3.6]} />
          <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
            opacity={0.13 + 0.05 * Math.sin(t * 3.2 + sd)} />
        </mesh>
      ))}
    </group>
    <HeroPines seed={seed + 9} count={7} minX={7.4} spreadX={2.2} amp={0.75}
      color="#33523e" barkColor="#5a4632" />
    <PineForest seed={seed + 49} count={220} minX={10} spreadX={22}
      zMin={-12} zMax={56} sMin={3.5} sMax={6.5} amp={0.75}
      nearColor="#24483a" farColor="#6d8a94" barkColor="#5a4632" />
    <Rocks seed={seed + 89} count={40} minX={5.2} spreadX={5} amp={0.75} color="#6b6a5e" />
    <Cabin position={[-10, heightAt(-10, 24, 0.75) - 0.1, 24]} rotationY={0.6} scale={1.6} />
    <GhatSteps seed={seed} />
    <BankForeground seed={seed} />
    <Diyas seed={seed} t={t} />
    <ReedsAndPads seed={seed} t={t} />
    <GrassTufts seed={seed} />
    <Clouds seed={seed + 5} t={t} tint="#f7e8d4" />
    <Birds seed={seed + 5} t={t} />
  </>
  );
};

const StreetLight: React.FC<{position: [number, number, number]; leadZ: number}> =
({position, leadZ}) => (
  <group position={position}>
    <mesh castShadow position={[0, 2.2, 0]}>
      <cylinderGeometry args={[0.010, 0.018, 4.4, 8]} />
      <meshStandardMaterial color="#3c4248" roughness={0.6} metalness={0.6} />
    </mesh>
    <mesh position={[0, 4.45, 0]}>
      <sphereGeometry args={[0.16, 12, 12]} />
      <meshStandardMaterial color="#ffe6b0" emissive="#ffc46b" emissiveIntensity={2.4}
        toneMapped={false} />
    </mesh>
    {/* Only the nearest lamps carry a real point light (swangle budget). */}
    {Math.abs(position[2] - leadZ) < 11 ? (
      <pointLight position={[0, 4.4, 0]} intensity={14} distance={12} decay={2} color="#ffd9a0" />
    ) : null}
  </group>
);

const City: React.FC<{seed: number; t: number; lead: [number, number, number]}> = ({seed, t, lead}) => {
  const groundMap = useMemo(() => pavementTexture(), []);
  return (
  <>
    <HdriGate intensity={LIGHTING.dusk.envIntensity} />
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 16]}>
      <planeGeometry args={[120, 110]} />
      <meshStandardMaterial color="#83878c" map={groundMap} roughness={0.97} envMapIntensity={0.3} />
    </mesh>
    <Road color="#4d545c" track="#3d434a" width={6.4} dashes />
    {[-3.75, 3.75].map((x) => (
      <mesh key={x} receiveShadow position={[x, 0.07, 14]}>
        <boxGeometry args={[1.1, 0.14, 64]} />
        <meshStandardMaterial color="#7d8288" roughness={0.95} envMapIntensity={0.3} />
      </mesh>
    ))}
    <GlbScatter asset="apartment" seed={seed + 21} count={6} minX={14} spreadX={10}
      zMin={-6} zMax={44} sMin={8} sMax={11} yFactor={0.95} amp={0} tintJitter tintColor="#5f7ca6" />
    <GlbScatter asset="indian-apartment" seed={seed + 33} count={5} minX={15} spreadX={11}
      zMin={-2} zMax={48} sMin={7.5} sMax={10} yFactor={0.95} amp={0} tintJitter tintColor="#5f7ca6" />
    <Rocks seed={seed + 61} count={48} minX={4.2} spreadX={0.3} amp={0} color="#35543e" sMax={0.55} />
    {Array.from({length: 6}, (_, i) => (
      <StreetLight key={i} leadZ={lead[2]}
        position={[i % 2 === 0 ? -5.6 : 5.6, 0, -3 + i * 11.5]} />
    ))}
    <CityForeground seed={seed} />
    <Clouds seed={seed + 11} t={t} tint="#c9a58e" />
  </>
  );
};

export const Environment: React.FC<{kind: string; seed: number; t: number;
  lead: [number, number, number]}> = ({kind, seed, t, lead}) => {
  if (kind === 'river') return <River seed={seed} t={t} lead={lead} />;
  if (kind === 'city') return <City seed={seed} t={t} lead={lead} />;
  return <Mountain seed={seed} t={t} />;
};

// Deterministic particles with soft round sprite (no square snow).
// Snow has two depth layers and a gentle wind drift.
export const Particles: React.FC<{kind: string | null; seed: number; t: number}> =
({kind, seed, t}) => {
  const layers = useMemo(() => {
    if (!kind) return [];
    const make = (count: number, fall: number, seedOff: number) => {
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = (seeded(seed, i + 21 + seedOff) - 0.5) * 28
          + Math.sin(t * 0.9 + i) * 0.35 - t * 0.4;
        arr[i * 3 + 1] = 10.5 - ((seeded(seed, i + seedOff) * 10.5
          + t * fall * (0.7 + seeded(seed, i + 9 + seedOff) * 0.6)) % 10.5);
        arr[i * 3 + 2] = -6 + seeded(seed, i + 41 + seedOff) * 44;
      }
      return arr;
    };
    if (kind === 'snow') {
      return [
        {positions: make(300, 1.15, 0), size: 0.11, opacity: 0.95},
        {positions: make(1200, 0.95, 5000), size: 0.05, opacity: 0.6},
      ];
    }
    return [{positions: make(420, 0.35, 0), size: 0.05, opacity: 0.7}];
  }, [kind, seed, t]);
  if (!kind) return null;
  return (
    <>{layers.map((layer, i) => (
      <points key={i}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[layer.positions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#ffffff" size={layer.size} map={softDotTexture()}
          transparent opacity={layer.opacity} depthWrite={false} sizeAttenuation />
      </points>
    ))}</>
  );
};
