import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ActorSpec, pathAt, seeded} from '../core/types';
import {useGlb} from '../core/useAsset';
import {assetFile} from '../core/assets';
import {softDotTexture} from './particles';

// Generic GLB actor driven by story data. Wheel nodes (wheel-*) spin when
// animation=drive; body materials get clearcoat paint (research §3);
// no saturated red props, no roof luggage (V3 "red object" defect).

const isWheel = (name: string) => /^wheel-/.test(name) && !name.includes('/');

const upgradeMaterials = (root: THREE.Object3D, paint?: string) => {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true; mesh.receiveShadow = true;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!m || !('roughness' in m)) return;
    const name = (m.name || '').toLowerCase();
    if (name.includes('glass')) {
      mesh.material = new THREE.MeshPhysicalMaterial({color: '#141e28', roughness: 0.08,
        metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6});
    } else if (name.includes('black') || name.includes('gunmetal')) {
      mesh.material = new THREE.MeshStandardMaterial({color: name.includes('black') ? '#1a1c1e' : '#3a4046',
        roughness: 0.85, metalness: 0.2});
    } else if (name.includes('steel')) {
      mesh.material = new THREE.MeshStandardMaterial({color: '#9aa4ac', roughness: 0.35, metalness: 0.85});
    } else if (name.includes('orange') || name.includes('loot')) {
      // muted amber markers only, never a saturated red/orange object
      mesh.material = new THREE.MeshStandardMaterial({color: '#8a6a3a', roughness: 0.6,
        emissive: '#5a3a10', emissiveIntensity: 0.4});
    } else {
      // body paint: clearcoat over base colour (car paint recipe, research §3)
      mesh.material = new THREE.MeshPhysicalMaterial({
        map: m.map ?? null, color: paint ? new THREE.Color(paint) : (m.map ? '#ffffff' : m.color),
        roughness: 0.38, metalness: 0.05, clearcoat: 0.95, clearcoatRoughness: 0.12,
        envMapIntensity: 1.35});
    }
  });
};

const Spray: React.FC<{t: number; color: string}> = ({t, color}) => {
  const positions = useMemo(() => {
    const count = 260; const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -0.85 : 0.85;
      const life = (seeded(31, i) + t * 1.6) % 1;
      arr[i * 3] = side + (seeded(32, i) - 0.5) * 0.5 * life;
      arr[i * 3 + 1] = 0.06 + life * (0.35 + seeded(33, i) * 0.4);
      arr[i * 3 + 2] = -2.2 - life * (0.9 + seeded(34, i) * 1.1);
    }
    return arr;
  }, [t]);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={0.07} map={softDotTexture()} transparent
        opacity={0.65} depthWrite={false} sizeAttenuation />
    </points>
  );
};

export const Actor: React.FC<{spec: ActorSpec; t: number; progress: number; sprayColor?: string}> =
({spec, t, progress, sprayColor}) => {
  const loaded = useGlb(assetFile(spec.asset));
  const scene = useMemo(() => {
    if (!loaded) return null;
    const clone = loaded.clone(true);
    upgradeMaterials(clone, spec.paint);
    return clone;
  }, [loaded, spec.paint]);
  const pos = pathAt(spec.path, progress);
  const driving = spec.animation === 'drive';
  const floating = spec.animation === 'float';
  // wheel spin: pure function of time; radius ~0.42m at scale 1
  const spin = driving ? t * 3.4 : 0;
  useMemo(() => {
    scene?.traverse((o) => { if (isWheel(o.name)) o.rotation.x = spin; });
  }, [scene, spin]);
  const bounce = driving ? Math.abs(Math.sin(t * 7)) * 0.02 : 0;
  const bob = floating ? Math.sin(t * 1.4) * 0.05 : 0;
  const roll = floating ? Math.sin(t * 0.9) * 0.02 : Math.sin(t * 5.3) * 0.006;
  return (
    <group position={[pos[0], pos[1] + bounce + bob, pos[2]]} scale={spec.scale}
      rotation={[floating ? Math.sin(t * 1.1) * 0.012 : 0, spec.rotationY ?? 0, roll]}>
      {scene ? <primitive object={scene} /> : null}
      {driving && sprayColor ? <Spray t={t} color={sprayColor} /> : null}
    </group>
  );
};
