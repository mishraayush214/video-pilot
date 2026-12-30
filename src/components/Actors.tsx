import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ActorSpec, pathAt, seeded} from '../core/types';
import {useGlb} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';
import {RoundedBox} from '@react-three/drei';
import {ContactBlob, pbrFromHeight} from './Environments';

// Generic GLB actor driven by story data. Wheel nodes (wheel-*) spin at
// omega = v / r matched to path speed; materials follow the PBR table in
// research/VISUAL_RESEARCH.md R10. Model nose is +Z (verified from GLB node
// positions: front doors z=+1.10, front wheels z=+1.54), path moves +Z,
// so rotationY must be 0.

const isWheel = (name: string) => /^wheel-/.test(name) && !name.includes('/');

const upgradeMaterials = (root: THREE.Object3D, paint?: string, keepMap?: boolean) => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = true;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m || !('roughness' in m)) return;
    const name = (m.name || '').toLowerCase();
    if (name.includes('glass')) {
      // Deep mirror-tinted automotive glass reflecting the overcast sky & snow.
      mesh.material = new THREE.MeshPhysicalMaterial({
        color: '#18222c', roughness: 0.05, metalness: 0.15,
        clearcoat: 1.0, clearcoatRoughness: 0.04, envMapIntensity: 1.85,
        transparent: true, opacity: 0.62,
      });
    } else if (name.includes('black')) {
      // Matte tyre rubber.
      mesh.material = new THREE.MeshStandardMaterial({
        color: '#1c1e22', roughness: 0.88, metalness: 0.05, envMapIntensity: 0.45,
      });
    } else if (name.includes('gunmetal')) {
      mesh.material = new THREE.MeshStandardMaterial({
        color: '#20242a', roughness: 0.42, metalness: 0.55, envMapIntensity: 1.15,
      });
    } else if (name.includes('steel')) {
      mesh.material = new THREE.MeshStandardMaterial({
        color: '#b8c4ce', roughness: 0.24, metalness: 0.92, envMapIntensity: 1.4,
      });
    } else if (name.includes('orange') || name.includes('loot')) {
      // Crisp bright headlight/marker accents.
      mesh.material = new THREE.MeshStandardMaterial({
        color: '#fff4df', roughness: 0.2,
        emissive: '#ffe9c2', emissiveIntensity: 2.6, toneMapped: false,
      });
    } else {
      // Glossy automotive clearcoat paint (uniform across doors & body panels).
      mesh.material = new THREE.MeshPhysicalMaterial({
        map: keepMap ? (m.map ?? null) : null,
        color: paint ? new THREE.Color(paint) : (m.map ? '#ffffff' : m.color),
        roughness: keepMap ? 0.52 : 0.22,
        metalness: keepMap ? 0.0 : 0.16,
        clearcoat: keepMap ? 0.35 : 1.0,
        clearcoatRoughness: keepMap ? 0.28 : 0.08,
        envMapIntensity: keepMap ? 1.0 : 1.45,
      });
    }
  });
};

// Layered volumetric snow plumes bursting around front bumper, tyres, and sides.
const Spray: React.FC<{t: number; color: string}> = ({t, color}) => {
  const {plumes, flakes} = useMemo(() => {
    const pCount = 240;
    const fCount = 160;
    const pArr = new Float32Array(pCount * 3);
    const fArr = new Float32Array(fCount * 3);
    for (let i = 0; i < pCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const life = (seeded(31, i) + t * 1.4) % 1;
      // Billow out from the tyres and rear bumper, keeping the door silhouette crisp.
      const z0 = i < pCount * 0.45 ? 1.5 - seeded(35, i) * 0.9 : -1.2 - seeded(35, i) * 1.2;
      pArr[i * 3] = side * (1.02 + life * (0.85 + seeded(32, i) * 1.1));
      pArr[i * 3 + 1] = 0.06 + life * (0.48 + seeded(33, i) * 0.58);
      pArr[i * 3 + 2] = z0 - life * (1.6 + seeded(34, i) * 2.2);
    }
    for (let i = 0; i < fCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const life = (seeded(61, i) + t * 2.0) % 1;
      fArr[i * 3] = side * (1.0 + life * (1.0 + seeded(62, i) * 1.2));
      fArr[i * 3 + 1] = 0.08 + life * (0.62 + seeded(63, i) * 0.72);
      fArr[i * 3 + 2] = 1.6 - seeded(65, i) * 3.8 - life * 2.0;
    }
    return {plumes: pArr, flakes: fArr};
  }, [t]);
  return (
    <group>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[plumes, 3]} />
        </bufferGeometry>
        <pointsMaterial color={color} size={0.95} map={softDotTexture()} transparent
          opacity={0.28} depthWrite={false} sizeAttenuation />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[flakes, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#f8fbff" size={0.095} map={softDotTexture()} transparent
          opacity={0.55} depthWrite={false} sizeAttenuation />
      </points>
    </group>
  );
};

// ---- v13 procedural hero vehicles -------------------------------------
// The GLB hero assets read as a boxy van (suv-four-door) and a motorboat
// (boat runabout) in every dense sheet v10-v12; silhouette cannot be
// fixed by materials. Own-built stylised 2.5D vehicles instead, same
// direction as the procedural character system: open-top jeep (driver
// torso/head above the door line), tall hatchback car, wooden row-boat
// with animated oars. Forward is +Z, origin at ground/waterline centre.

const dustPatch = (shader: {vertexShader: string; fragmentShader: string}) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDustPos;')
    .replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvDustPos = (modelMatrix * vec4(position, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vDustPos;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float dustF = smoothstep(0.85, 0.18, vDustPos.y) * 0.34;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.38, 0.33), dustF);
      // v42 slab side toote: beltline par naram highlight band,
      // neeche rocker gehra, aur lambai par halka panel-tone farak —
      // ek-rang bada dabba side na lage (jeep + gaadi dono).
      float belt = exp(-pow((vDustPos.y - 1.0) * 4.2, 2.0)) * 0.16;
      // v51 boxy side sculpt: belt ke neeche crease shadow + uske
      // upar highlight, neeche ki taraf gradient — chapta dabba
      // side ki jagah muda hua panel padhe (jeep + gaadi dono).
      float crease = exp(-pow((vDustPos.y - 0.78) * 7.0, 2.0)) * 0.13;
      float shoulder = exp(-pow((vDustPos.y - 0.90) * 6.0, 2.0)) * 0.10;
      float lowerGrad = smoothstep(0.95, 0.35, vDustPos.y) * 0.10;
      float rocker = smoothstep(0.62, 0.30, vDustPos.y) * 0.15;
      float panelTone = sin(vDustPos.z * 1.7 + sin(vDustPos.x * 3.1) * 1.3) * 0.022;
      // v53 pahiya-haunch sculpt: side par arch ke upar highlight
      // gumbad + beech door halka inset — chapta dabba side toote.
      float sideK = smoothstep(0.55, 0.92, abs(vDustPos.x));
      float haunch = (exp(-pow((abs(vDustPos.z) - 1.46) * 1.9, 2.0))
        * exp(-pow((vDustPos.y - 0.86) * 3.4, 2.0))) * 0.18 * sideK;
      float doorInset = exp(-pow(vDustPos.z * 1.15, 2.0))
        * exp(-pow((vDustPos.y - 0.66) * 3.0, 2.0)) * 0.11 * sideK;
      // v56 ek-rang plastic slab toote: bareek panel mottling
      // (orange-peel/dust tone), chamakdaar khilona paint kam.
      float mottle = (sin(vDustPos.z * 23.0 + sin(vDustPos.y * 31.0) * 2.0)
        * sin(vDustPos.y * 27.0 + sin(vDustPos.x * 19.0) * 2.0)) * 0.028;
      diffuseColor.rgb *= 1.0 + belt + shoulder - crease - lowerGrad
        - rocker + panelTone + haunch - doorInset + mottle;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor
        + smoothstep(0.85, 0.18, vDustPos.y) * 0.28, 0.0, 1.0);`);
};
// v58 clearcoat tez, plastic khilona kam
const paintMat = (paint: string, rough = 0.36) => ( // v56 rang halka desaturate/gehra: saturated plastic khilona kam, asli gaadi paint
  <meshPhysicalMaterial
    color={new THREE.Color(paint).lerp(new THREE.Color('#5d646c'), 0.24)
      .multiplyScalar(0.94).getStyle()}
    roughness={rough} metalness={0.08}
    clearcoat={0.60} clearcoatRoughness={0.22} envMapIntensity={0.95}
    onBeforeCompile={dustPatch} customProgramCacheKey={() => 'v58-dust'} />
);
const darkMat = (color = '#22262b', rough = 0.8) => (
  <meshStandardMaterial color={color} roughness={rough} metalness={0.15} envMapIntensity={0.4} />
);

const RBox: React.FC<{pos: [number, number, number]; size: [number, number, number];
  rot?: [number, number, number]; children: React.ReactNode}> = ({pos, size, rot, children}) => (
  <RoundedBox castShadow receiveShadow args={size}
    radius={Math.min(0.14, Math.min(...size) / 2.05)} smoothness={4} // v23 bevel aur bada
    position={pos} rotation={rot}>
    {children}
  </RoundedBox>
);

const Wheel: React.FC<{pos: [number, number, number]; r: number; w: number;
  spin: number; hub: string; tread?: 'offroad' | 'street'}> = ({pos, r, w, spin, hub, tread = 'offroad'}) => (
  <group position={pos}>
    {/* Arch shadow disc behind the tyre. */}
    <mesh position={[pos[0] > 0 ? -0.035 : 0.035, 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[r * 1.15, r * 1.15, 0.05, 24]} />
      {darkMat('#14171a', 0.95)}
    </mesh>
    <group rotation={[spin, 0, 0]}>
      <mesh castShadow rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r, r, w, 32]} />
        {darkMat('#1d1f22', tread === 'street' ? 0.78 : 0.92)}
      </mesh>
      {/* Tread blocks so rotation reads at 30 fps (offroad lugs vs subtle street ribs). */}
      {tread === 'offroad' ? Array.from({length: 12}, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <mesh key={i} position={[0, Math.sin(a) * r * 0.99, Math.cos(a) * r * 0.99]}
            rotation={[a, 0, 0]}>
            <boxGeometry args={[w * 1.02, r * 0.11, r * 0.26]} />
            {darkMat('#26292d', 0.95)}
          </mesh>
        );
      }) : Array.from({length: 10}, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return (
          <mesh key={i} position={[0, Math.sin(a) * r * 0.995, Math.cos(a) * r * 0.995]}
            rotation={[a, 0, 0]}>
            <boxGeometry args={[w * 0.94, r * 0.025, r * 0.18]} />
            {darkMat('#26292d', 0.85)}
          </mesh>
        );
      })}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.44, r * 0.44, w * 1.04, 20]} />
        <meshStandardMaterial color={hub} roughness={0.35} metalness={0.75} envMapIntensity={0.9} />
      </mesh>
      {Array.from({length: 5}, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <mesh key={i} position={[0, Math.sin(a) * r * 0.30, Math.cos(a) * r * 0.30]}
            rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[r * 0.085, r * 0.085, w * 1.08, 10]} />
            {darkMat('#2c3036', 0.6)}
          </mesh>
        );
      })}
      {/* v40 pahiya plain disc nahi: bahari sidewall ring + rim lip +
          5 spoke + centre cap, taaki side shot me pahiya padhe. */}
      <mesh position={[(pos[0] > 0 ? 1 : -1) * w * 0.50, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[r * 0.79, r * 0.045, 10, 36]} />
        {darkMat('#33383f', 0.85)}
      </mesh>
      <mesh position={[(pos[0] > 0 ? 1 : -1) * w * 0.53, 0, 0]}
        rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[r * 0.47, r * 0.06, 10, 32]} />
        <meshStandardMaterial color={hub} roughness={0.32} metalness={0.8} envMapIntensity={1.0} />
      </mesh>
      {Array.from({length: 5}, (_, i) => {
        const a = (i / 5) * Math.PI * 2 + 0.31;
        return (
          <mesh key={`spoke${i}`}
            position={[(pos[0] > 0 ? 1 : -1) * w * 0.54,
              Math.sin(a) * r * 0.26, Math.cos(a) * r * 0.26]}
            rotation={[Math.PI / 2 - a, 0, 0]}>
            <boxGeometry args={[0.032, r * 0.44, r * 0.14]} />
            <meshStandardMaterial color={hub} roughness={0.35} metalness={0.75} envMapIntensity={0.95} />
          </mesh>
        );
      })}
      <mesh position={[(pos[0] > 0 ? 1 : -1) * w * 0.55, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[r * 0.14, r * 0.14, 0.035, 16]} />
        {darkMat('#22262c', 0.5)}
      </mesh>
    </group>
  </group>
);

const SteeringWheel: React.FC<{pos: [number, number, number]}> = ({pos}) => (
  <group position={pos} rotation={[1.05, 0, 0]}>
    <mesh castShadow>
      <torusGeometry args={[0.23, 0.028, 10, 28]} />
      {darkMat('#1e2126', 0.55)}
    </mesh>
    {[0, 2.1, 4.2].map((a) => (
      <mesh key={a} position={[Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0]} rotation={[0, 0, a]}>
        <boxGeometry args={[0.2, 0.035, 0.03]} />
        {darkMat('#2c3036', 0.55)}
      </mesh>
    ))}
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.05, 0.05, 0.07, 12]} />
      {darkMat('#2c3036', 0.55)}
    </mesh>
  </group>
);

// v17 soft seat: segmented cushions + bolsters + headrests. v16 bench
// ek flat slab tha; ab 3 back pads / 2 cushion pads gaps ke saath.
const Seat: React.FC<{pos: [number, number, number]; color: string; bench?: boolean}> =
({pos, color, bench}) => {
  const mat = <meshStandardMaterial color={color} roughness={0.92} envMapIntensity={0.3} />;
  const seam = new THREE.Color(color).multiplyScalar(0.72).getStyle();
  if (bench) return (
    <group position={pos}>
      {[-0.37, 0.37].map((x) => (
        <RBox key={x} pos={[x, 0, 0.01]} size={[0.70, 0.16, 0.56]}>{mat}</RBox>
      ))}
      {/* v18: back pads chhote + gaps zyada — rear shot me brown slab
          mass kam, pads ke beech dark interior dikhe. */}
      {[-0.50, 0, 0.50].map((x) => (
        <RBox key={x} pos={[x, 0.28, -0.30]} size={[0.40, 0.48, 0.12]} rot={[-0.14, 0, 0]}>{mat}</RBox>
      ))}
      {[-0.25, 0.25].map((x) => (
        <mesh key={x} position={[x, 0.30, -0.215]} rotation={[-0.14, 0, 0]}>
          <boxGeometry args={[0.03, 0.46, 0.02]} />
          <meshStandardMaterial color={seam} roughness={0.95} />
        </mesh>
      ))}
      {[-0.42, 0.42].map((x) => (
        <RBox key={x} pos={[x, 0.65, -0.36]} size={[0.27, 0.15, 0.09]} rot={[-0.14, 0, 0]}>{mat}</RBox>
      ))}
      {/* Front cushion roll */}
      <mesh castShadow position={[0, -0.01, 0.30]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.075, 0.075, 1.40, 14]} />
        <meshStandardMaterial color={color} roughness={0.92} envMapIntensity={0.3} />
      </mesh>
    </group>
  );
  return (
    <group position={pos}>
      <RBox pos={[0, 0, 0.01]} size={[0.58, 0.16, 0.56]}>{mat}</RBox>
      <mesh castShadow position={[0, -0.01, 0.30]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.075, 0.075, 0.54, 14]} />
        <meshStandardMaterial color={color} roughness={0.92} envMapIntensity={0.3} />
      </mesh>
      {/* v34 seat block sculpt: back patla/chhota, beech inset panel,
          stitch seams, upar roll — laal-bhoora dabba na lage. */}
      <RBox pos={[0, 0.33, -0.30]} size={[0.50, 0.58, 0.13]} rot={[-0.14, 0, 0]}>{mat}</RBox>
      <RBox pos={[0, 0.33, -0.375]} size={[0.34, 0.44, 0.02]} rot={[-0.14, 0, 0]}>
        <meshStandardMaterial color={seam} roughness={0.95} envMapIntensity={0.25} />
      </RBox>
      {[0.20, 0.42].map((y) => (
        <mesh key={y} position={[0, y, -0.385]} rotation={[-0.14, 0, 0]}>
          <boxGeometry args={[0.34, 0.018, 0.012]} />
          <meshStandardMaterial color={seam} roughness={0.95} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 0.625, -0.34]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.055, 0.055, 0.46, 12]} />
        <meshStandardMaterial color={color} roughness={0.92} envMapIntensity={0.3} />
      </mesh>
      {[-1, 1].map((s) => (
        <RBox key={s} pos={[s * 0.25, 0.31, -0.24]} size={[0.10, 0.52, 0.19]}
          rot={[-0.14, 0, s * 0.06]}>{mat}</RBox>
      ))}
      {/* Headrest do post par, back se gap ke saath. */}
      {[-0.09, 0.09].map((x) => (
        <mesh key={x} position={[x, 0.68, -0.37]} rotation={[-0.14, 0, 0]}>
          <cylinderGeometry args={[0.016, 0.016, 0.12, 8]} />
          {darkMat('#2c3036', 0.5)}
        </mesh>
      ))}
      <RBox pos={[0, 0.78, -0.39]} size={[0.27, 0.15, 0.09]} rot={[-0.14, 0, 0]}>{mat}</RBox>
    </group>
  );
};

const Headlight: React.FC<{pos: [number, number, number]; r: number; rear?: boolean}> =
({pos, r, rear}) => (
  <group position={pos}>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[r * 1.18, r * 1.18, 0.06, 20]} />
      {darkMat('#2c3036', 0.5)}
    </mesh>
    <mesh position={[0, 0, rear ? -0.035 : 0.035]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[r, r, 0.03, 20]} />
      <meshStandardMaterial color={rear ? '#c22e2e' : '#ffe9b8'}
        emissive={rear ? '#c01818' : '#ffca6b'} emissiveIntensity={rear ? 2.2 : 2.6}
        toneMapped={false} roughness={0.3} />
    </mesh>
    {/* v45 glow sprite chhota/halka: bada tan disc gaadi par chipka lagta tha. */}
    {!rear ? (
      <sprite position={[0, 0, 0.10]} scale={[r * 3.0, r * 3.0, 1]}>
        <spriteMaterial map={softDotTexture()} color="#ffd9a0" transparent
          opacity={0.22} depthWrite={false} />
      </sprite>
    ) : null}
  </group>
);

// v15 headlight beam: additive cone + ground pool (emission/glow layer
// Navya asked for). Subtle so it reads as light, not a solid wedge.
const HeadlightBeam: React.FC<{pos: [number, number, number]; len?: number}> =
({pos, len = 5.2}) => (
  <group position={pos}>
    <mesh position={[0, -0.16, len / 2]} rotation={[Math.PI / 2 + 0.06, 0, 0]}>
      <coneGeometry args={[0.40, len, 18, 1, true]} />{/* v45 beam patla: side se solid wedge/disc nahi */}
      <meshBasicMaterial color="#ffd9a0" transparent opacity={0.028}
        depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -pos[1] + 0.03, len * 0.72]}
      scale={[0.65, 1.35, 1]}>
      <circleGeometry args={[1, 22]} />
      <meshBasicMaterial color="#ffca7a" transparent opacity={0.055}
        depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  </group>
);

const Jeep: React.FC<{paint: string; spin: number; headlightBeams?: boolean}> = ({paint, spin, headlightBeams = false}) => {
  const cage = new THREE.Color(paint).multiplyScalar(0.42).getStyle(); // v39 cage body-rang, kala pinjra nahi
  // v26 lofted tub: RBox slab boxy tha; rounded shoulder + aage/peeche
  // taper se side profile gaadi jaisa padhe, dabba nahi.
  // v36 tub profile: door ke paas beltline dip, peeche uncha tub,
  // naak aur patli — seedha dabba outline toote, toy tub kam.
  const tub = useMemo(() => loftGeometry([
    {z: 2.02, w: 0.72, y0: 0.56, y1: 0.92, topW: 0.52},
    {z: 1.70, w: 0.86, y0: 0.46, y1: 1.01, topW: 0.68},
    {z: 0.90, w: 0.92, y0: 0.42, y1: 1.10, topW: 0.76},
    {z: -0.10, w: 0.915, y0: 0.42, y1: 1.06, topW: 0.75},
    {z: -1.10, w: 0.925, y0: 0.42, y1: 1.12, topW: 0.77},
    {z: -1.85, w: 0.90, y0: 0.45, y1: 1.13, topW: 0.75},
    {z: -2.08, w: 0.78, y0: 0.56, y1: 1.03, topW: 0.60},
  ], 0.015), []);
  return (
  <group>
    <mesh castShadow receiveShadow geometry={tub}>{paintMat(paint)}</mesh>
    <RBox pos={[0, 1.03, 1.42]} size={[1.36, 0.11, 1.34]} rot={[0.15, 0, 0]}>{paintMat(paint)}</RBox>
    {/* v36 bonnet centre ridge: flat slab ki jagah utha hua beech. */}
    <RBox pos={[0, 1.095, 1.42]} size={[0.54, 0.05, 1.16]} rot={[0.15, 0, 0]}>
      {paintMat(new THREE.Color(paint).multiplyScalar(1.12).getStyle())}
    </RBox>
    {/* Snow dusting on bonnet + tub top edges. */}
    <RBox pos={[0.22, 1.15, 1.32]} size={[0.92, 0.03, 0.82]} rot={[0.10, 0, 0.04]}>
      <meshStandardMaterial color="#eef4fb" roughness={0.95} envMapIntensity={0.35} />
    </RBox>
    {/* v25 sloped front fenders: bonnet se wheel tak dhalaan, boxy
        tub silhouette toote. */}
    {[-1, 1].map((s) => (
      <group key={`ff${s}`}>
        {/* v36 flat fender (asli jeep jaisa chauda chapta) + side drop lip. */}
        <RBox pos={[s * 0.85, 0.99, 1.52]} size={[0.36, 0.07, 1.30]}
          rot={[0.10, 0, -s * 0.03]}>{paintMat(paint)}</RBox>
        <RBox pos={[s * 1.01, 0.92, 1.52]} size={[0.05, 0.15, 1.16]}
          rot={[0.10, 0, 0]}>{paintMat(new THREE.Color(paint).multiplyScalar(0.85).getStyle())}</RBox>
      </group>
    ))}
    {/* Front face: grille slats, round headlights, indicators, bumper. */}
    <RBox pos={[0, 0.80, 1.95]} size={[1.34, 0.50, 0.12]} rot={[0.12, 0, 0]}>{paintMat(paint)}</RBox>
    {[-0.3, -0.15, 0, 0.15, 0.3].map((x) => (
      <mesh key={x} position={[x, 0.84, 2.04]}>
        <boxGeometry args={[0.07, 0.42, 0.03]} />
        {darkMat('#1c2a28', 0.7)}
      </mesh>
    ))}
    <Headlight pos={[-0.60, 0.92, 2.00]} r={0.125} />
    <Headlight pos={[0.60, 0.92, 2.00]} r={0.125} />
    {headlightBeams ? (
      <>
        <HeadlightBeam pos={[-0.60, 0.92, 2.08]} />
        <HeadlightBeam pos={[0.60, 0.92, 2.08]} />
      </>
    ) : null}
    {[-0.60, 0.60].map((x) => (
      <mesh key={x} position={[x, 0.66, 2.04]}>
        <boxGeometry args={[0.20, 0.09, 0.03]} />
        <meshStandardMaterial color="#e8862a" emissive="#c96a14" emissiveIntensity={1.3}
          toneMapped={false} roughness={0.4} />
      </mesh>
    ))}
    <RBox pos={[0, 0.40, 2.08]} size={[1.78, 0.17, 0.15]}>{darkMat('#2c3036', 0.55)}</RBox>
    <RBox pos={[0, 0.40, -2.12]} size={[1.78, 0.17, 0.15]}>{darkMat('#2c3036', 0.55)}</RBox>
    {/* Door panels + handles + side steps. */}
    {[-1, 1].map((s) => (
      <group key={s}>
        {/* v46 jeep door slab panel hata (gola sculpt oval padha): tub loft curve + shut-line hi door padhe. */}
        <mesh position={[s * 0.95, 0.98, -0.48]}>
          <boxGeometry args={[0.03, 0.045, 0.20]} />
          {darkMat('#2c3036', 0.5)}
        </mesh>
        <RBox pos={[s * 0.98, 0.38, -0.12]} size={[0.22, 0.07, 1.15]}>{darkMat('#2c3036', 0.6)}</RBox>
        {/* v41 safed patti gayi: door shut-line par tooti hui paint-tone
            rub strip + neeche paint-shadow panel — toy decal nahi. */}
        {[[-1.30, 1.14], [-0.12, 1.00], [0.76, 0.56]].map(([zc, len]) => (
          <group key={`rub${zc}`}>
            <mesh position={[s * 0.945, 0.62, zc]}>
              <boxGeometry args={[0.025, 0.032, len]} />
              {paintMat(new THREE.Color(paint).multiplyScalar(1.08).getStyle())}
            </mesh>
            <mesh position={[s * 0.94, 0.50, zc]}>
              <boxGeometry args={[0.02, 0.15, len]} />
              {paintMat(new THREE.Color(paint).multiplyScalar(0.58).getStyle())}
            </mesh>
          </group>
        ))}
        {/* v44 wheel-arch andhera inset + mudflap: pahiya slab side
            par chipka toy nahi, arch ke andar baithe. */}
        {[1.42, -1.42].map((z) => (
          <mesh key={`arch${z}`} position={[s * 0.905, 0.47, z]}
            rotation={[0, s * Math.PI / 2, 0]}>
            <circleGeometry args={[0.52, 24, 0, Math.PI]} />
            {darkMat('#101314', 0.95)}
          </mesh>
        ))}
        <RBox pos={[s * 0.93, 0.24, -1.98]} size={[0.04, 0.34, 0.10]}
          rot={[0.12, 0, 0]}>{darkMat('#1b1e21', 0.9)}</RBox>
        {/* Fender flares over wheels. */}
        {[1.42, -1.42].map((z) => (
          <mesh key={z} position={[s * 0.94, 0.46, z]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.50, 0.06, 8, 22, Math.PI]} />{/* v36 flare mota, pahiya arch me baithe */}
            {darkMat('#22262b', 0.7)}
          </mesh>
        ))}
        {/* v36 door shut-line + kabze + fuel cap: tub side par asli
            panel tod, khaali dabba side na lage. */}
        {[0.42, -0.66].map((z) => (
          <mesh key={`ds${z}`} position={[s * 0.93, 0.80, z]}>
            <boxGeometry args={[0.015, 0.52, 0.022]} />{darkMat('#14181c', 0.8)}
          </mesh>
        ))}
        {[0.95, 0.68].map((y) => (
          <mesh key={`hg${y}`} position={[s * 0.94, y, 0.44]}>
            <boxGeometry args={[0.03, 0.07, 0.05]} />{darkMat('#2c3036', 0.5)}
          </mesh>
        ))}
        <mesh position={[s * 0.925, 0.94, -1.72]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.02, 14]} />{darkMat('#2c3036', 0.5)}
        </mesh>
        {/* v39 tub sculpt: beltline shoulder crease (halki paint) +
            neeche inset shadow panel + rear quarter bulge — ek
            flat slab side ki jagah teen surface padhen. */}
        {/* v46 lambi seedhi crease/inset patti tooti: 3 tukde,
            beech door par dip, aage/peeche unche — ek seedhi
            slab line nahi, beltline profile padhe. */}
        {[[0.62, 1.03, 0.05], [-0.18, 0.985, -0.02], [-1.05, 1.04, -0.06]].map(([zc, yc, tilt]) => (
          <RBox key={`cr${zc}`} pos={[s * 0.935, yc, zc]} size={[0.025, 0.05, 0.82]}
            rot={[tilt, 0, s * 0.10]}>
            {paintMat(new THREE.Color(paint).multiplyScalar(1.18).getStyle())}
          </RBox>
        ))}
        {[[0.60, 0.60], [-0.20, 0.555], [-1.02, 0.60]].map(([zc, yc]) => (
          <RBox key={`in${zc}`} pos={[s * 0.928, yc, zc]} size={[0.02, 0.18, 0.80]}
            rot={[0, 0, -s * 0.06]}>
            {paintMat(new THREE.Color(paint).multiplyScalar(0.72).getStyle())}
          </RBox>
        ))}
        <RBox pos={[s * 0.93, 0.86, -1.48]} size={[0.035, 0.34, 0.72]}
          rot={[0, 0, s * 0.05]}>
          {paintMat(new THREE.Color(paint).multiplyScalar(1.06).getStyle())}
        </RBox>
      </group>
    ))}
    {/* Interior: floor, seats, dashboard, steering wheel. */}
    <RBox pos={[0, 1.04, -0.55]} size={[1.62, 0.10, 2.5]}>{darkMat('#33302c', 0.95)}</RBox>
    <Seat pos={[-0.45, 0.85, -0.18]} color="#5d4034" /> {/* v34 laal block kam */}
    <Seat pos={[0.45, 0.85, -0.18]} color="#5d4034" />
    <Seat pos={[0, 0.85, -1.42]} color="#54403a" bench />
    <RBox pos={[0, 1.16, 0.48]} size={[1.66, 0.24, 0.34]}>{darkMat('#2a2d31', 0.8)}</RBox>
    <SteeringWheel pos={[-0.45, 1.34, 0.26]} />
    {/* Windshield frame + glass (open top: driver fully readable).
        v29: frame painted + mota — kala stick-frame cage lagta tha,
        ab body se juda hua windshield frame padhe. */}
    <group position={[0, 1.48, 0.64]} rotation={[-0.30, 0, 0]}>{/* v36 rake aur, seedha frame kam */}
      <mesh>
        <planeGeometry args={[1.58, 0.72]} />
        <meshPhysicalMaterial color="#bfe0ea" roughness={0.06} metalness={0}
          transparent opacity={0.16} envMapIntensity={1.0} side={THREE.DoubleSide} />
      </mesh>
      <RBox pos={[0, 0.40, 0]} size={[1.74, 0.09, 0.08]}>{paintMat(paint)}</RBox>
      <RBox pos={[0, -0.40, 0]} size={[1.74, 0.10, 0.09]}>{paintMat(paint)}</RBox>
      {[-0.845, 0.845].map((x) => (
        <RBox key={x} pos={[x, 0, 0]} size={[0.09, 0.86, 0.08]}>{paintMat(paint)}</RBox>
      ))}
      {/* Glass kinare par patli rubber seal: frame/glass alag padhe. */}
      <RBox pos={[0, 0.345, 0.01]} size={[1.60, 0.03, 0.03]}>{darkMat('#1d2024', 0.7)}</RBox>
      <RBox pos={[0, -0.345, 0.01]} size={[1.60, 0.03, 0.03]}>{darkMat('#1d2024', 0.7)}</RBox>
    </group>
    {/* Mirrors. */}
    {[-1, 1].map((s) => (
      <group key={s} position={[s * 1.0, 1.58, 0.58]}>
        <mesh position={[-s * 0.07, -0.05, 0]} rotation={[0, 0, s * 0.9]}>
          <cylinderGeometry args={[0.018, 0.018, 0.18, 8]} />
          {darkMat('#22262b', 0.6)}
        </mesh>
        <RBox pos={[0, 0.04, 0]} size={[0.05, 0.20, 0.13]}>{darkMat('#22262b', 0.5)}</RBox>
      </group>
    ))}
    {/* v24 door top rail + bonnet vents + wheel-arch lip: boxy tub toote. */}
    {[-1, 1].map((s) => (
      <group key={`jr${s}`}>
        <RBox pos={[s * 0.93, 1.07, -0.12]} size={[0.05, 0.06, 1.10]}>{darkMat('#22262b', 0.6)}</RBox>
        {[-0.14, 0, 0.14].map((dz) => (
          <mesh key={dz} position={[s * 0.52, 1.13, 1.42 + dz]} rotation={[0.13, 0, 0]}>
            <boxGeometry args={[0.34, 0.015, 0.05]} />{darkMat('#1c2a28', 0.7)}
          </mesh>
        ))}
      </group>
    ))}
    {/* Roll bar + folded soft-top bundle. v29: bar mota (r .055) +
        windshield-top se longitudinal side bar + peeche diagonal brace
        — akeli patli stickon ka cage nahi, asli roll-cage structure. */}
    {[-0.8, 0.8].map((x) => (
      <group key={x}>
        <mesh castShadow position={[x, 1.54, -1.04]} rotation={[-0.08, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.95, 12]} />{/* v36 peeche rake, seedha pinjra kam */}
          {darkMat(cage, 0.55)}
        </mesh>
        {/* v36 roll-bar padding wraps: nangi stick ki jagah padded bar. */}
        {[1.32, 1.62].map((y) => (
          <mesh key={`pad${y}`} castShadow position={[x, y, -1.04 - (y - 1.54) * 0.08]}
            rotation={[-0.08, 0, 0]}>
            <cylinderGeometry args={[0.056, 0.056, 0.24, 12]} />
            {darkMat('#3a3f36', 0.9)}
          </mesh>
        ))}
        {/* Longitudinal bar: windshield header (y~1.93, z~0.60) se
            roll bar top (2.02, -1.02) tak halki dhalaan. */}
        <mesh castShadow position={[x, 1.93, -0.28]} rotation={[Math.PI / 2 - 0.06, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 1.68, 12]} />
          {darkMat(cage, 0.55)}
        </mesh>
        {/* Diagonal brace: roll top se tub rear corner tak. */}
        <mesh castShadow position={[x, 1.565, -1.52]} rotation={[0.78, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 1.22, 12]} />
          {darkMat(cage, 0.55)}
        </mesh>
        {/* Corner joint gola: baron ke jod par gap/kink na dikhe. */}
        <mesh castShadow position={[x, 2.00, -1.09]}>
          <sphereGeometry args={[0.048, 12, 10]} />
          {darkMat(cage, 0.55)}
        </mesh>
      </group>
    ))}
    <mesh castShadow position={[0, 2.00, -1.09]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.042, 0.042, 1.64, 12]} />
      {darkMat(cage, 0.55)}
    </mesh>
    {[-0.45, 0.45].map((x) => (
      <mesh key={`tpad${x}`} castShadow position={[x, 2.00, -1.09]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.056, 0.056, 0.42, 12]} />
        {darkMat('#3a3f36', 0.9)}
      </mesh>
    ))}
    <RBox pos={[0, 1.15, -1.86]} size={[1.45, 0.18, 0.38]}>{darkMat('#3a3f36', 0.95)}</RBox>
    {[-0.48, 0.48].map((x) => (
      <mesh key={`strap${x}`} position={[x, 1.16, -1.86]}>
        <boxGeometry args={[0.06, 0.20, 0.40]} />{darkMat('#22262b', 0.8)}
      </mesh>
    ))}
    {/* Spare wheel + tail lights. */}
    <group position={[0, 1.02, -2.16]}>
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.42, 0.42, 0.24, 24]} />
        {darkMat('#1d1f22', 0.92)}
      </mesh>
      <mesh position={[0, 0, -0.13]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.20, 0.20, 0.03, 18]} />
        <meshStandardMaterial color="#9aa4ac" roughness={0.35} metalness={0.75} envMapIntensity={0.9} />
      </mesh>
    </group>
    <Headlight pos={[-0.72, 0.82, -2.06]} r={0.085} rear />
    <Headlight pos={[0.72, 0.82, -2.06]} r={0.085} rear />
    {/* v33 wheel bade (r .45): chhote pahiye toy ki sabse badi nishani the */}
    <Wheel pos={[-0.905, 0.45, 1.42]} r={0.45} w={0.30} spin={spin} hub="#767d84" />
    <Wheel pos={[0.905, 0.45, 1.42]} r={0.45} w={0.30} spin={spin} hub="#767d84" />
    <Wheel pos={[-0.905, 0.45, -1.42]} r={0.45} w={0.30} spin={spin} hub="#767d84" />
    <Wheel pos={[0.905, 0.45, -1.42]} r={0.45} w={0.30} spin={spin} hub="#767d84" />
  </group>
  );
};

// v15 lofted car body: v14 cabin was one glass box + separate hatch
// panel that read as a flap/ramp (boxy toy). Sections along Z with a
// mirrored half-profile give a continuous bonnet -> beltline -> tail
// lower body and windshield -> roof -> hatch glass cabin, no flap.
interface CarSection {z: number; w: number; y0: number; y1: number; topW: number}
const loftGeometry = (secs: CarSection[], crown = 0): THREE.BufferGeometry => { // v34 crown: roof beech uncha
  // v25 rounded shoulder ring (12 pt): 8-pt ring ke tez kone boxy
  // silhouette dete the; ab side->shoulder->top curve me ghulta hai.
  const ring = (sc: CarSection): [number, number][] => {
    const hgt = sc.y1 - sc.y0;
    const ym = sc.y0 + hgt * 0.38;
    // v53 ring 17pt: neeche tuck zyada, beech bulge, kandha 3-step
    // curve — dabba side/tez kinara aur kam, panel muda padhe.
    const sh1 = sc.topW + (sc.w - sc.topW) * 0.78;
    const sh2 = sc.topW + (sc.w - sc.topW) * 0.42;
    const half: [number, number][] = [
      [sc.w * 0.66, sc.y0], [sc.w * 0.88, sc.y0 + hgt * 0.07],
      [sc.w * 0.985, sc.y0 + hgt * 0.22], [sc.w, ym],
      [sc.w * 0.99, sc.y1 - hgt * 0.34], [sh1, sc.y1 - hgt * 0.17],
      [sh2, sc.y1 - hgt * 0.06], [sc.topW, sc.y1]];
    return [...half.slice().reverse().map(([x, y]): [number, number] => [-x, y]),
      [0, sc.y1 + crown], ...half];
  };
  const positions: number[] = [], indices: number[] = [];
  secs.forEach((sc) => ring(sc).forEach(([x, y]) => positions.push(x, y, sc.z)));
  const n = 17; // v53 ring points (crown centre)
  for (let i = 0; i < secs.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
      indices.push(a, c, b, b, c, d);
    }
  }
  // End caps as fans around each end section centre.
  [0, secs.length - 1].forEach((si, k) => {
    const sc = secs[si];
    const ci = positions.length / 3;
    positions.push(0, (sc.y0 + sc.y1) / 2, sc.z);
    for (let j = 0; j < n; j++) {
      const a = si * n + j, b = si * n + (j + 1) % n;
      if (k === 0) indices.push(ci, a, b); else indices.push(ci, b, a);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
};

// v18 asli glasshouse: solid glass loft (canopy/tent feel) hata ke thin
// glass panes — side glass beltline par chauda (x 0.78), upar taper
// (x 0.665, tumblehome), painted A/C pillars, patla black B-pillar,
// painted roof + dark headliner. Pane = fan-triangulated polygon.
const paneGeometry = (pts: [number, number, number][]): THREE.BufferGeometry => {
  const positions: number[] = [], indices: number[] = [];
  pts.forEach((p) => positions.push(p[0], p[1], p[2]));
  for (let i = 1; i < pts.length - 1; i++) indices.push(0, i, i + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
};
const GlassPane: React.FC<{pts: [number, number, number][]}> = ({pts}) => {
  const geo = useMemo(() => paneGeometry(pts), []); // eslint-disable-line
  return (
    <mesh geometry={geo} renderOrder={3}>
      <meshPhysicalMaterial color="#2e4d5e" roughness={0.08} metalness={0}
        clearcoat={1} clearcoatRoughness={0.08} envMapIntensity={1.05}
        transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
};
const chromeMat = (
  <meshStandardMaterial color="#aebfca" roughness={0.32} metalness={0.75}
    envMapIntensity={0.95} />
);

const Car: React.FC<{paint: string; spin: number}> = ({paint, spin}) => {
  // v38 cabin neeche/sankra + windshield rake zyada: uncha dabba-greenhouse toy kam.
  // v36 profile: beech kamar pinch, peeche haunch chauda, naak aur
  // neeche-patli, bonnet crown — slab side/seedha outline toote.
  const body = useMemo(() => loftGeometry([
    {z: 2.16, w: 0.64, y0: 0.48, y1: 0.56, topW: 0.40},
    {z: 2.02, w: 0.78, y0: 0.34, y1: 0.66, topW: 0.55}, // v58 wedge naak
    {z: 1.70, w: 0.86, y0: 0.28, y1: 0.76, topW: 0.64},
    {z: 1.45, w: 0.90, y0: 0.26, y1: 0.85, topW: 0.70},
    {z: 0.90, w: 0.915, y0: 0.26, y1: 0.93, topW: 0.73},
    {z: 0.00, w: 0.905, y0: 0.26, y1: 0.98, topW: 0.73},
    {z: -1.00, w: 0.92, y0: 0.26, y1: 1.01, topW: 0.73},
    {z: -1.48, w: 0.97, y0: 0.26, y1: 1.06, topW: 0.71}, // v58 haunch chauda
    {z: -1.85, w: 0.86, y0: 0.31, y1: 1.03, topW: 0.60},
    {z: -2.12, w: 0.74, y0: 0.40, y1: 0.96, topW: 0.50},
  ], 0.022), []);
  // v18 painted roof body se connected: glass top edge (x 0.665) se
  // chauda, A/C pillars tak slope; neeche dark headliner.
  // v54 cabin dabba-greenhouse: roof top sankra (w .64->.57, topW
  // .46->.39) + halka neeche + crown zyada — uncha chauda dabba
  // nahi, muda hua coupe-jaisa top. Driver head (~1.53) ke upar
  // jagah rakhi hai, isliye height zyada nahi girayi.
  const roof = useMemo(() => loftGeometry([
    {z: 0.20, w: 0.54, y0: 1.40, y1: 1.58, topW: 0.36}, // v58 roof sankra
    {z: -0.02, w: 0.53, y0: 1.44, y1: 1.64, topW: 0.35},
    {z: -0.34, w: 0.52, y0: 1.44, y1: 1.66, topW: 0.34},
    {z: -0.70, w: 0.50, y0: 1.41, y1: 1.62, topW: 0.32},
    {z: -1.00, w: 0.47, y0: 1.36, y1: 1.54, topW: 0.29},
  ] , 0.10), []);
  return (
  <group>
    <mesh castShadow receiveShadow geometry={body}>{paintMat(paint)}</mesh>
    <mesh castShadow receiveShadow geometry={roof}>{paintMat(paint, 0.5)}</mesh>
    {/* v36 bonnet power-bulge: chapti bonnet slab na lage. */}
    <mesh position={[0, 0.855, 1.52]} scale={[0.34, 0.045, 0.58]} rotation={[0.05, 0, 0]}>
      <sphereGeometry args={[1, 20, 12]} />{paintMat(paint)}
    </mesh>
    {/* Dark headliner roof ke neeche + interior tub (door cards/parcel)
        taaki glass ke peeche khaali canopy na dikhe. */}
    <RBox pos={[0, 1.58, -0.34]} size={[1.08, 0.04, 1.38]}>{darkMat('#2b2e33', 0.95)}</RBox>
    <RBox pos={[0, 0.76, -0.38]} size={[1.36, 0.44, 2.55]}>{darkMat('#3a3f45', 0.95)}</RBox>
    <RBox pos={[0, 1.03, -1.62]} size={[1.36, 0.05, 0.42]}>{darkMat('#2b2e33', 0.95)}</RBox>
    {/* Windshield + rear hatch glass panes (mid row = halki curve). */}
    <GlassPane pts={[[-0.72, 1.05, 0.88], [0.72, 1.05, 0.88],
      [0.65, 1.39, 0.55], [-0.65, 1.39, 0.55]]} />
    <GlassPane pts={[[-0.63, 1.36, 0.50], [0.63, 1.36, 0.50],
      [0.50, 1.63, 0.10], [-0.50, 1.63, 0.10]]} />
    <GlassPane pts={[[-0.46, 1.57, -0.96], [0.46, 1.57, -0.96],
      [0.60, 1.38, -1.38], [-0.60, 1.38, -1.38]]} />
    <GlassPane pts={[[-0.63, 1.40, -1.38], [0.63, 1.40, -1.38],
      [0.62, 1.10, -1.82], [-0.62, 1.10, -1.82]]} />
    {/* Cowl panel windshield base + hatch bottom chrome strip. */}
    <RBox pos={[0, 1.02, 0.94]} size={[1.52, 0.07, 0.30]} rot={[0.18, 0, 0]}>{darkMat('#22262b', 0.7)}</RBox>
    <mesh position={[0, 1.09, -1.83]}>
      <boxGeometry args={[1.42, 0.025, 0.03]} />
      {chromeMat}
    </mesh>
    {/* Roof rails + shark-fin antenna. v29: rails roof par baithe
        (pehle y 1.875 par hawa me latke the, roof top 1.76 hai),
        fin bhi roof surface par utara. */}
    {[-1, 1].map((s) => (
      <group key={`rail${s}`}>
        <mesh position={[s * 0.43, 1.685, -0.34]}>
          <boxGeometry args={[0.035, 0.025, 1.10]} />
          {chromeMat}
        </mesh>
        {[0.20, -0.76].map((z) => (
          <mesh key={z} position={[s * 0.43, 1.655, z]}>
            <boxGeometry args={[0.04, 0.045, 0.08]} />
            {darkMat('#3a4046', 0.5)}
          </mesh>
        ))}
      </group>
    ))}
    <RBox pos={[0, 1.645, -0.94]} size={[0.035, 0.10, 0.17]} rot={[-0.25, 0, 0]}>{darkMat('#22262b', 0.55)}</RBox>
    {/* v29 painted header bars: windshield + hatch glass ke upar
        body-rang ki patti, roof se glass juda padhe, slab alag nahi. */}
    <RBox pos={[0, 1.615, 0.14]} size={[1.08, 0.11, 0.13]} rot={[-0.72, 0, 0]}>{paintMat(paint, 0.5)}</RBox>
    <RBox pos={[0, 1.575, -0.98]} size={[0.98, 0.10, 0.15]} rot={[0.64, 0, 0]}>{paintMat(paint, 0.5)}</RBox>
    {[-1, 1].map((s) => (
      <group key={s}>
        {/* Side glass: front + rear pane, upar taper (tumblehome). */}
        <GlassPane pts={[[s * 0.78, 1.05, 0.74], [s * 0.78, 1.05, -0.16],
          [s * 0.53, 1.58, -0.16], [s * 0.53, 1.58, 0.02]]} />
        <GlassPane pts={[[s * 0.78, 1.05, -0.28], [s * 0.78, 1.05, -1.30],
          [s * 0.66, 1.42, -1.30], [s * 0.53, 1.58, -0.84],
          [s * 0.53, 1.58, -0.28]]} />
        {/* v29 pillar shape: v28 sheet me A/C stick jaise the aur roof
            alag slab lagta tha. A chauda (z .13), C hatch-pillar aur
            chauda (z .24, asli hatchback jaisa), upar painted cant
            rail A se C tak glass top edge ko bandhe. */}
        <RBox pos={[s * 0.65, 1.30, 0.44]} size={[0.08, 0.92, 0.145]} rot={[-0.78, 0, s * 0.13]}>{paintMat(paint, 0.5)}</RBox>
        <RBox pos={[s * 0.62, 1.26, -1.19]} size={[0.09, 0.92, 0.27]} rot={[0.84, 0, -s * 0.11]}>{paintMat(paint, 0.5)}</RBox>
        <RBox pos={[s * 0.555, 1.60, -0.40]} size={[0.11, 0.11, 1.24]}>{paintMat(paint, 0.5)}</RBox>
        {/* Patla black B-pillar, taper ke saath jhuka. */}
        <mesh position={[s * 0.715, 1.34, -0.22]} rotation={[0, 0, -s * 0.17]}>
          <boxGeometry args={[0.028, 0.64, 0.062]} />
          {darkMat('#1d2024', 0.6)}
        </mesh>
        {/* Chrome window frame: beltline + top rail + rear slope. */}
        <mesh position={[s * 0.785, 1.025, -0.28]}>
          <boxGeometry args={[0.025, 0.04, 2.18]} />
          {darkMat('#1d2024', 0.7)}
        </mesh>
        <mesh position={[s * 0.79, 1.075, -0.28]}>
          <boxGeometry args={[0.02, 0.022, 2.18]} />
          {chromeMat}
        </mesh>
        <mesh position={[s * 0.545, 1.615, -0.40]}>
          <boxGeometry args={[0.02, 0.022, 1.16]} />
          {chromeMat}
        </mesh>
        <mesh position={[s * 0.60, 1.51, -1.04]} rotation={[0.60, 0, 0]}>
          <boxGeometry args={[0.02, 0.30, 0.022]} />
          {chromeMat}
        </mesh>
        {[0.38, -0.78].map((z) => (
          <group key={z}>
            {/* v46 door slab panel hata (still-judge me gola sculpt bhi oval padha): loft body ki apni curve + shut-line/crease hi door padhe. */}
            <mesh position={[s * 0.95, 0.86, z - 0.36]}>
              <boxGeometry args={[0.03, 0.04, 0.18]} />
              {darkMat('#2c3036', 0.5)}
            </mesh>
          </group>
        ))}
        {/* v41 chaandi patti gayi: door par tooti patli dark-chrome
            strip, skirt paint-tone — safed toy band nahi. */}
        {[[0.38, 0.94], [-0.73, 1.04], [-1.52, 0.36]].map(([zc, len]) => (
          <mesh key={`strip${zc}`} position={[s * 0.935, 0.52, zc]}>
            <boxGeometry args={[0.025, 0.035, len]} />
            <meshStandardMaterial color="#9fb0c0" roughness={0.35} metalness={0.65}
              emissive="#5a6878" emissiveIntensity={0.10} />
          </mesh>
        ))}
        <mesh position={[s * 0.925, 0.36, 0]}>
          <boxGeometry args={[0.03, 0.14, 2.05]} />
          {paintMat(new THREE.Color(paint).multiplyScalar(0.50).getStyle())}
        </mesh>
        {/* v34 seedhi crease ki jagah rising swoop (aage neeche, peeche
            unchi) + neeche door sculpt shading: slab side toote. */}
        {[[0.72, 0.74, 0.10], [0.05, 0.80, 0.10], [-0.62, 0.87, 0.10]].map(([z, y, r]) => (
          <mesh key={`sw${z}`} position={[s * 0.94, y, z]} rotation={[r, 0, 0]}>
            <boxGeometry args={[0.02, 0.032, 0.72]} />
            {paintMat(new THREE.Color(paint).multiplyScalar(1.28).getStyle())}
          </mesh>
        ))}
        <mesh position={[s * 0.905, 0.47, -0.05]} scale={[0.035, 0.15, 1.02]}>
          <sphereGeometry args={[1, 18, 12]} />
          {paintMat(new THREE.Color(paint).multiplyScalar(0.80).getStyle())}
        </mesh>
        <group position={[s * 0.97, 1.26, 0.80]}>
          {/* v29 mirror stalk: pehle mirror hawa me latka tha. */}
          <mesh position={[-s * 0.10, -0.07, 0]} rotation={[0, 0, s * 0.85]}>
            <cylinderGeometry args={[0.02, 0.026, 0.24, 8]} />
            {darkMat('#22262b', 0.6)}
          </mesh>
          <RBox pos={[0, 0, 0]} size={[0.16, 0.11, 0.07]}>{paintMat(paint)}</RBox>
        </group>
        {/* v26 fender haunch: wheel ke upar painted bulge, slab side toote. */}
        <mesh position={[s * 0.90, 0.84, -1.48]} scale={[0.06, 0.13, 0.44]}>
          <sphereGeometry args={[1, 18, 12]} />{paintMat(paint)}
        </mesh>
        <mesh position={[s * 0.89, 0.80, 1.48]} scale={[0.055, 0.11, 0.38]}>
          <sphereGeometry args={[1, 18, 12]} />{paintMat(paint)}
        </mesh>
        {/* v36 swept headlight wrap: gol toy lamp ki jagah side tak
            khinchi lens patti. */}
        <mesh position={[s * 0.74, 0.735, 2.02]} rotation={[0, -s * 0.55, 0]}>
          <boxGeometry args={[0.36, 0.10, 0.045]} />{darkMat('#2a3036', 0.5)}
        </mesh>
        <mesh position={[s * 0.745, 0.74, 2.045]} rotation={[0, -s * 0.55, 0]}>
          <boxGeometry args={[0.33, 0.065, 0.03]} />
          <meshStandardMaterial color="#ffe9b8" emissive="#ffca6b"
            emissiveIntensity={2.2} toneMapped={false} roughness={0.3} />
        </mesh>
        {[1.48, -1.48].map((z) => (
          <group key={z}>
            {/* v46 arch andhera inset: pahiya slab side par chipka
                toy nahi, arch ke andar baithe. */}
            <mesh position={[s * (z > 0 ? 0.928 : 0.955), 0.45, z]}
              rotation={[0, s * Math.PI / 2, 0]}>
              <circleGeometry args={[0.485, 24, 0, Math.PI]} />
              {darkMat('#101314', 0.95)}
            </mesh>
            <mesh position={[s * 0.93, 0.43, z]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.475, 0.055, 8, 22, Math.PI]} />{/* v36 painted arch lip, body se juda */}
              {paintMat(paint)}
            </mesh>
          </group>
        ))}
      </group>
    ))}
    {/* Interior. */}
    {/* v18 cooler/desaturated grey-blue seats: rear brown mass kam. */}
    <Seat pos={[-0.42, 0.62, -0.08]} color="#6d7278" />
    <Seat pos={[0.42, 0.62, -0.08]} color="#6d7278" />
    <Seat pos={[0, 0.58, -1.05]} color="#646a72" bench />
    <RBox pos={[0, 0.94, 0.74]} size={[1.50, 0.18, 0.32]}>{darkMat('#2a2d31', 0.8)}</RBox>
    <SteeringWheel pos={[-0.42, 1.14, 0.40]} />
    {/* Front/rear faces. */}
    <RBox pos={[0, 0.66, 2.16]} size={[1.08, 0.16, 0.05]}>{darkMat('#2a3036', 0.55)}</RBox>
    <Headlight pos={[-0.58, 0.70, 2.12]} r={0.11} />
    <Headlight pos={[0.58, 0.70, 2.12]} r={0.11} />
    <HeadlightBeam pos={[-0.63, 0.74, 2.22]} len={4.6} />
    <HeadlightBeam pos={[0.63, 0.74, 2.22]} len={4.6} />
    <RBox pos={[0, 0.38, 2.14]} size={[1.60, 0.20, 0.14]}>{paintMat(paint)}</RBox> {/* v25 bumper patla */}
    <RBox pos={[0, 0.38, -2.14]} size={[1.58, 0.20, 0.14]}>{paintMat(paint)}</RBox>
    {[-0.62, 0.62].map((x) => (
      <group key={x} position={[x, 0.86, -2.13]}>
        <mesh>
          <boxGeometry args={[0.36, 0.13, 0.04]} />
          <meshStandardMaterial color="#c22e2e" emissive="#c01818" emissiveIntensity={2.4}
            toneMapped={false} roughness={0.35} />
        </mesh>
        <sprite position={[0, 0, -0.10]} scale={[0.55, 0.35, 1]}>
          <spriteMaterial map={softDotTexture()} color="#ff5a4d" transparent
            opacity={0.28} depthWrite={false} />
        </sprite>
      </group>
    ))}
    <mesh position={[0, 0.56, 2.26]}>
      <boxGeometry args={[0.52, 0.13, 0.02]} />
      <meshStandardMaterial color="#e8e4da" roughness={0.6} />
    </mesh>
    {/* v19 rear shape (boxy hatch fix): roof spoiler lip, rear wiper,
        plate recess + plate, dark lower valance + exhaust, taillight
        side wrap — peeche se shape padhe, slab nahi. */}
    <RBox pos={[0, 1.65, -1.06]} size={[1.16, 0.026, 0.30]} rot={[0.34, 0, 0]}>{paintMat(paint, 0.5)}</RBox>
    <mesh position={[0.16, 1.30, -1.60]} rotation={[0.86, 0, 0.5]}>
      <boxGeometry args={[0.025, 0.42, 0.02]} />
      {darkMat('#1d2024', 0.6)}
    </mesh>
    <RBox pos={[0, 0.68, -2.14]} size={[0.62, 0.20, 0.04]}>{darkMat('#22262b', 0.7)}</RBox>
    <mesh position={[0, 0.68, -2.17]}>
      <boxGeometry args={[0.52, 0.14, 0.02]} />
      <meshStandardMaterial color="#e8e4da" roughness={0.6} />
    </mesh>
    <RBox pos={[0, 0.30, -2.15]} size={[1.70, 0.16, 0.10]}>{darkMat('#22262b', 0.75)}</RBox>
    <mesh position={[0.58, 0.24, -2.22]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.045, 0.045, 0.10, 12]} />
      {chromeMat}
    </mesh>
    {/* v21 full-width light bar + diffuser fins + do exhaust:
        rear modern car padhe, toy hatch kam. */}
    <mesh position={[0, 0.88, -2.145]}>
      <boxGeometry args={[1.24, 0.045, 0.03]} />
      <meshStandardMaterial color="#c22e2e" emissive="#c01818"
        emissiveIntensity={1.9} toneMapped={false} roughness={0.35} />
    </mesh>
    {[-0.45, -0.22, 0, 0.22, 0.45].map((x) => (
      <mesh key={`df${x}`} position={[x, 0.24, -2.18]} rotation={[0.18, 0, 0]}>
        <boxGeometry args={[0.03, 0.15, 0.14]} />
        {darkMat('#191d21', 0.8)}
      </mesh>
    ))}
    <mesh position={[-0.58, 0.24, -2.22]} rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[0.045, 0.045, 0.10, 12]} />
      {chromeMat}
    </mesh>
    {[-1, 1].map((s) => (
      <mesh key={`hc${s}`} position={[s * 0.905, 0.88, -1.55]} rotation={[0.1, 0, 0]}>
        <boxGeometry args={[0.02, 0.03, 0.95]} />
        {paintMat(new THREE.Color(paint).multiplyScalar(1.3).getStyle())}
      </mesh>
    ))}
    {[-1, 1].map((s) => (
      <mesh key={`tw${s}`} position={[s * 0.845, 0.86, -1.94]}>
        <boxGeometry args={[0.03, 0.12, 0.42]} />
        <meshStandardMaterial color="#c22e2e" emissive="#c01818"
          emissiveIntensity={1.6} toneMapped={false} roughness={0.35} />
      </mesh>
    ))}
    {/* v24 door shut-lines + bonnet crease: flat side toote, toy kam. */}
    {[-1, 1].map((s) => (
      <group key={`dl${s}`}>
        {[0.90, -0.16, -1.30].map((z) => (
          <mesh key={z} position={[s * 0.945, 0.66, z]}>
            <boxGeometry args={[0.015, 0.56, 0.022]} />{darkMat('#14181c', 0.8)}
          </mesh>
        ))}
        <mesh position={[s * 0.48, 0.925, 1.55]} rotation={[0.06, 0, 0]}>
          <boxGeometry args={[0.025, 0.015, 1.05]} />
          {paintMat(new THREE.Color(paint).multiplyScalar(1.3).getStyle())}
        </mesh>
      </group>
    ))}
    {/* v33 wheel bade (r .43) + street tyre tread */}
    <Wheel pos={[-0.875, 0.43, 1.48]} r={0.43} w={0.29} spin={spin} hub="#98a1a9" tread="street" />
    <Wheel pos={[0.875, 0.43, 1.48]} r={0.43} w={0.29} spin={spin} hub="#98a1a9" tread="street" />
    <Wheel pos={[-0.875, 0.43, -1.48]} r={0.43} w={0.29} spin={spin} hub="#98a1a9" tread="street" />
    <Wheel pos={[0.875, 0.43, -1.48]} r={0.43} w={0.29} spin={spin} hub="#98a1a9" tread="street" />
  </group>
  );
};


// Lofted plank hull: sections along Z, U-shaped cross-sections.
const hullGeometry = (): THREE.BufferGeometry => {
  const secs = 17, across = 9;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let i = 0; i < secs; i++) {
    const u = i / (secs - 1);               // 0 stern -> 1 bow
    const z = -2.4 + u * 4.8;
    const taper = Math.sin(Math.PI * (0.06 + 0.88 * u));
    const halfW = 0.10 + 0.72 * Math.pow(taper, 0.8);
    const sheer = 0.40 + 0.30 * Math.pow(Math.abs(u - 0.5) * 2, 2.4);
    const keel = -0.30 + 0.58 * Math.pow(Math.abs(u - 0.5) * 2, 3.2);
    for (let j = 0; j < across; j++) {
      const v = j / (across - 1) * 2 - 1;    // -1 port top -> 1 starboard top
      const x = v * halfW;
      const y = keel + (sheer - keel) * Math.pow(Math.abs(v), 2.1);
      positions.push(x, y, z);
      uvs.push(u * 6, j / (across - 1));
    }
  }
  for (let i = 0; i < secs - 1; i++) {
    for (let j = 0; j < across - 1; j++) {
      const a = i * across + j, b = a + across;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
};

const plankTexture = (): THREE.CanvasTexture => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; // v27 plank detail
  const ctx = c.getContext('2d')!; ctx.scale(2, 2);
  ctx.fillStyle = '#f2ece2'; ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = `rgba(90,64,40,${0.10 + (y % 64) / 640})`;
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = 'rgba(40,26,16,0.55)';
    ctx.fillRect(0, y + 30, 256, 2);
  }
  for (let i = 0; i < 700; i++) { // v27 wood grain ghana
    ctx.fillStyle = `rgba(70,48,28,${0.05 + seeded(i, 3) * 0.08})`;
    ctx.fillRect(seeded(i, 5) * 256, seeded(i, 7) * 256, 18 + seeded(i, 9) * 40, 1.6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16; // v27
  return tex;
};

const RowBoat: React.FC<{paint: string; t: number}> = ({paint, t}) => {
  const hull = useMemo(hullGeometry, []);
  const planks = useMemo(plankTexture, []);
  // v28 plank normal+rough: gap gehri, grain halki; wet feel rough kam.
  const plankPbr = useMemo(() => pbrFromHeight((ctx, size) => {
    ctx.fillStyle = '#b8b8b8'; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 64) {
      ctx.fillStyle = 'rgba(30,30,30,0.95)'; ctx.fillRect(0, y + 58, size, 6);
      ctx.fillStyle = 'rgba(235,235,235,0.5)'; ctx.fillRect(0, y, size, 4);
    }
    for (let i = 0; i < 1400; i++) {
      const v = 130 + Math.floor(seeded(i, 3) * 70);
      ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
      ctx.fillRect(seeded(i, 5) * size, seeded(i, 7) * size,
        36 + seeded(i, 9) * 80, 2);
    }
  }, [1, 1], {strength: 2.0, roughLo: 0.55, roughHi: 0.92}), []);
  // Same 2.4 s cycle as Character 'row' pose: p=1 reach, p=-1 pull.
  const p = Math.sin(t * (Math.PI * 2 / 2.4));
  // v14: sweep/dip amplified — v13 oars read as static horizontal sticks.
  const sweep = -0.60 * p;              // blade forward on reach
  const dip = -0.10 + 0.22 * p;         // blade lifts on recovery, digs on pull
  const gunwale = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      const taper = Math.sin(Math.PI * (0.06 + 0.88 * u));
      pts.push(new THREE.Vector3(0.10 + 0.72 * Math.pow(taper, 0.8),
        0.40 + 0.30 * Math.pow(Math.abs(u - 0.5) * 2, 2.4), -2.4 + u * 4.8));
    }
    for (let i = 24; i >= 0; i--) {
      const u = i / 24;
      const taper = Math.sin(Math.PI * (0.06 + 0.88 * u));
      pts.push(new THREE.Vector3(-(0.10 + 0.72 * Math.pow(taper, 0.8)),
        0.40 + 0.30 * Math.pow(Math.abs(u - 0.5) * 2, 2.4), -2.4 + u * 4.8));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 72, 0.045, 8, true);
  }, []);
  return (
    <group>
      <mesh castShadow receiveShadow geometry={hull}>
        <meshStandardMaterial map={planks} color={paint} roughness={1}
          normalMap={plankPbr.normalMap} normalScale={[0.55, 0.55]}
          roughnessMap={plankPbr.roughnessMap}
          metalness={0} envMapIntensity={0.45} side={THREE.DoubleSide} />
      </mesh>
      <mesh castShadow geometry={gunwale}>
        <meshStandardMaterial color="#6e4a2c" roughness={0.85} envMapIntensity={0.35} />
      </mesh>
      {/* Interior floor + benches (boatman sits on middle bench, top 0.42). */}
      <RBox pos={[0, -0.16, 0]} size={[1.05, 0.06, 3.4]}>
        <meshStandardMaterial map={planks} color="#a8845c" roughness={1}
          normalMap={plankPbr.normalMap} normalScale={[0.45, 0.45]}
          roughnessMap={plankPbr.roughnessMap} />
      </RBox>
      {[{z: -1.55, w: 1.05}, {z: -0.35, w: 1.42}, {z: 0.85, w: 1.30}].map((b) => (
        <group key={b.z}>
          <RBox pos={[0, 0.38, b.z]} size={[b.w, 0.08, 0.42]}>
            <meshStandardMaterial map={planks} color="#c09a68" roughness={1}
          normalMap={plankPbr.normalMap} normalScale={[0.45, 0.45]}
          roughnessMap={plankPbr.roughnessMap} />
          </RBox>
          {[-0.30, 0.30].map((x) => (
            <mesh key={x} position={[x * b.w, 0.16, b.z]}>
              <boxGeometry args={[0.08, 0.38, 0.32]} />
              <meshStandardMaterial color="#7a5a38" roughness={0.92} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Bow + stern decks, painted stripe board, diya, flag. */}
      <RBox pos={[0, 0.55, 2.02]} size={[0.72, 0.07, 0.85]} rot={[0.30, 0, 0]}>
        <meshStandardMaterial map={planks} color="#c09a68" roughness={1}
          normalMap={plankPbr.normalMap} normalScale={[0.45, 0.45]}
          roughnessMap={plankPbr.roughnessMap} />
      </RBox>
      <RBox pos={[0, 0.55, -2.02]} size={[0.72, 0.07, 0.85]} rot={[-0.30, 0, 0]}>
        <meshStandardMaterial map={planks} color="#c09a68" roughness={1}
          normalMap={plankPbr.normalMap} normalScale={[0.45, 0.45]}
          roughnessMap={plankPbr.roughnessMap} />
      </RBox>
      <group position={[0, 0.66, 2.18]}>
        <mesh>
          <cylinderGeometry args={[0.075, 0.045, 0.05, 10]} />
          <meshStandardMaterial color="#7a4a2a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.06, 0]} scale={[1, 1.7, 1]}>
          <sphereGeometry args={[0.026, 8, 8]} />
          <meshStandardMaterial color="#ffd98a" emissive="#ffab3d"
            emissiveIntensity={2.8} toneMapped={false} />
        </mesh>
        <sprite position={[0, 0.08, 0]} scale={[0.42, 0.42, 1]}>
          <spriteMaterial map={softDotTexture()} color="#ffb84d" transparent
            opacity={0.35} depthWrite={false} />
        </sprite>
      </group>
      <group position={[0, 0.62, -2.25]}>
        <mesh position={[0, 0.42, 0]}>
          <cylinderGeometry args={[0.016, 0.02, 0.85, 8]} />
          <meshStandardMaterial color="#5a4230" roughness={0.9} />
        </mesh>
        <mesh position={[0.17, 0.72, 0]} rotation={[0, Math.sin(t * 3.1) * 0.35, 0]}>
          <planeGeometry args={[0.34, 0.22]} />
          <meshStandardMaterial color="#e86a1e" roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Oars on oarlocks, animated with the row cycle. */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.80, 0.50, -0.05]}
          rotation={[0, s > 0 ? sweep : -sweep, s > 0 ? dip : -dip]}>
          <mesh castShadow position={[s * 0.82, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.032, 0.040, 2.55, 10]} />
            <meshStandardMaterial color="#b08a58" roughness={0.85} />
          </mesh>
          {/* v15 dark grip wrap on the inner handle: hands read on it. */}
          <mesh position={[s * -0.38, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.050, 0.050, 0.58, 10]} />
            <meshStandardMaterial color="#3a2a1c" roughness={0.95} />
          </mesh>
          {/* v14 vertical blade: flat horizontal blade was invisible
              from the side, oar read as a plain stick. */}
          <RBox pos={[s * 2.02, -0.04, 0]} size={[0.72, 0.20, 0.035]}>
            <meshStandardMaterial color="#9c6a38" roughness={0.85} />
          </RBox>
          <mesh position={[s * 2.30, -0.04, 0]}>
            <boxGeometry args={[0.14, 0.21, 0.045]} />
            <meshStandardMaterial color="#14666e" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 0.12, 8]} />
            {darkMat('#2c3036', 0.55)}
          </mesh>
        </group>
      ))}
      {/* Blade splash rings on the pull. */}
      {[-1, 1].map((s) => {
        const pull = Math.max(0, -p);
        return (
          <mesh key={s} rotation={[-Math.PI / 2, 0, 0]}
            position={[s * 2.75, -0.16, -0.05 - sweep * 2.0]}
            scale={[0.6 + pull * 1.2, 0.6 + pull * 1.2, 1]}>
            <ringGeometry args={[0.30, 0.40, 24]} />
            <meshBasicMaterial color="#eef6f4" transparent depthWrite={false}
              opacity={pull * 0.55} />
          </mesh>
        );
      })}
    </group>
  );
};

const PROCEDURAL = new Set(['jeep-proc', 'car-proc', 'row-boat']);

export const Actor: React.FC<{spec: ActorSpec; t: number; progress: number;
  durationSec: number; sprayColor?: string; headlightBeams?: boolean}> =
({spec, t, progress, durationSec, sprayColor, headlightBeams = true}) => {
  const procedural = PROCEDURAL.has(spec.asset);
  const loaded = useGlb(procedural ? null : assetFile(spec.asset));
  const scene = useMemo(() => {
    if (!loaded) return null;
    const clone = loaded.clone(true);
    upgradeMaterials(clone, spec.paint, spec.keepMap);
    return clone;
  }, [loaded, spec.paint, spec.keepMap]);
  const pos = pathAt(spec.path, progress);
  const driving = spec.animation === 'drive';
  const floating = spec.animation === 'float';
  // Wheel spin matched to travel speed: omega = v / r, r = 0.44 m.
  const pathLen = Math.hypot(
    spec.path[spec.path.length - 1][0] - spec.path[0][0],
    spec.path[spec.path.length - 1][2] - spec.path[0][2]);
  const speed = durationSec > 0 ? pathLen / durationSec : 0;
  const spin = driving ? (t * speed) / 0.44 : 0;
  useMemo(() => {
    scene?.traverse((o) => { if (isWheel(o.name)) o.rotation.x = spin; });
  }, [scene, spin]);
  const bounce = driving ? Math.abs(Math.sin(t * 7)) * 0.012 : 0;
  const bob = floating ? Math.sin(t * 1.4) * 0.05 : 0;
  const roll = floating ? Math.sin(t * 0.9) * 0.02 : Math.sin(t * 5.3) * 0.006;
  return (
    <group position={[pos[0], pos[1] + bounce + bob, pos[2]]} scale={spec.scale}
      rotation={[floating ? Math.sin(t * 1.1) * 0.012 : 0, spec.rotationY ?? 0, roll]}>
      {procedural
        ? (spec.asset === 'jeep-proc' ? <Jeep paint={spec.paint ?? '#0e7a72'} spin={spin} headlightBeams={headlightBeams} />
          : spec.asset === 'car-proc' ? <Car paint={spec.paint ?? '#1f5fa8'} spin={spin} />
          : <RowBoat paint={spec.paint ?? '#14666e'} t={t} />)
        : scene ? <primitive object={scene} /> : null}
      {driving && sprayColor ? <Spray t={t} color={sprayColor} /> : null}
      {/* Contact grounding, in actor-local units (footprint / scale). */}
      {driving ? <ContactBlob scale={[3.4, 6.2]} opacity={0.38} y={0.02} /> : null}
      {floating ? <ContactBlob scale={[1.5, 2.6]} opacity={0.25} y={0} /> : null}
    </group>
  );
};
