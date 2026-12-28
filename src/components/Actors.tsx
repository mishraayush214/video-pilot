import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ActorSpec, pathAt, seeded} from '../core/types';
import {useGlb} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';
import {ContactBlob} from './Environments';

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
      mesh.material = new THREE.MeshPhysicalMaterial({color: '#7fb2c9', roughness: 0.08,
        metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.0,
        transparent: true, opacity: 0.42}); // v11 2.5D: driver character dikhe
    } else if (name.includes('black')) {
      // Tyre rubber.
      mesh.material = new THREE.MeshStandardMaterial({color: '#232527',
        roughness: 0.9, metalness: 0, envMapIntensity: 0.3});
    } else if (name.includes('gunmetal')) {
      mesh.material = new THREE.MeshStandardMaterial({color: '#23262a',
        roughness: 0.7, metalness: 0.1, envMapIntensity: 0.5});
    } else if (name.includes('steel')) {
      mesh.material = new THREE.MeshStandardMaterial({color: '#9aa4ac',
        roughness: 0.38, metalness: 0.9, envMapIntensity: 1.0});
    } else if (name.includes('orange') || name.includes('loot')) {
      // Muted amber markers only, never a saturated red/orange object.
      mesh.material = new THREE.MeshStandardMaterial({color: '#6a4a26', roughness: 0.6,
        emissive: '#4a2f10', emissiveIntensity: 0.25});
    } else {
      // Body paint: dielectric clearcoat over base colour.
      // Paint drops the source map (olive door texture tinted the paint);
      // keepMap actors (boat) keep their wood texture under a light tint.
      const isDoor = (mesh.name || '').includes('door');
      mesh.material = new THREE.MeshPhysicalMaterial({
        map: keepMap ? (m.map ?? null) : null,
        // v10: flat door slabs face the hemisphere/camera and read a full
        // shade lighter than the curved body in side shots (v9 city sheet,
        // 0.8x was not enough). Doors: 0.62x paint, rougher, no clearcoat,
        // low env so they sit at body value.
        color: paint ? new THREE.Color(paint).multiplyScalar(isDoor ? 0.88 : 1.12)
          : (m.map ? '#ffffff' : m.color),
        roughness: keepMap ? 0.55 : isDoor ? 0.85 : 0.68, metalness: 0,
        clearcoat: keepMap ? 0.35 : isDoor ? 0 : 0.12, clearcoatRoughness: 0.3,
        envMapIntensity: keepMap ? 1.1 : isDoor ? 0.15 : 0.38});
    }
  });
};

const Spray: React.FC<{t: number; color: string}> = ({t, color}) => {
  const positions = useMemo(() => {
    const count = 260; const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -0.87 : 0.87;
      const life = (seeded(31, i) + t * 1.6) % 1;
      arr[i * 3] = side + (seeded(32, i) - 0.5) * 0.5 * life;
      arr[i * 3 + 1] = 0.06 + life * (0.35 + seeded(33, i) * 0.4);
      arr[i * 3 + 2] = -2.3 - life * (0.9 + seeded(34, i) * 1.1);
    }
    return arr;
  }, [t]);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.055} map={softDotTexture()} transparent
        opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
};

export const Actor: React.FC<{spec: ActorSpec; t: number; progress: number;
  durationSec: number; sprayColor?: string}> =
({spec, t, progress, durationSec, sprayColor}) => {
  const loaded = useGlb(assetFile(spec.asset));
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
      {scene ? <primitive object={scene} /> : null}
      {driving && sprayColor ? <Spray t={t} color={sprayColor} /> : null}
      {/* Contact grounding, in actor-local units (footprint / scale). */}
      {driving ? <ContactBlob scale={[3.4, 6.2]} opacity={0.38} y={0.02} /> : null}
      {floating ? <ContactBlob scale={[1.5, 2.6]} opacity={0.25} y={0} /> : null}
    </group>
  );
};
