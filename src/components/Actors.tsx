import React, {useMemo} from 'react';
import * as THREE from 'three';
import {ActorSpec, pathAt, seeded} from '../core/types';
import {useGlb} from '../core/useAsset';

// Real CC0 GLB actors only in the hero scene (Kenney Car Kit SUV, CC0).
// Loading is delayRender-gated via useGlb (manual loader, no Suspense).

const WHEELS = ['wheel-front-left', 'wheel-front-right', 'wheel-back-left', 'wheel-back-right'];

const GlbJeep: React.FC<{t: number}> = ({t}) => {
  const loaded = useGlb('assets/suv.glb');
  const scene = useMemo(() => (loaded ? loaded.clone(true) : null), [loaded]);
  // Wheel rotation is a pure function of frame time (deterministic).
  const spin = t * 2.66; // matched: 14m/10s / scale 1.55 / wheel r~0.34
  useMemo(() => {
    scene?.traverse((o) => {
      if (WHEELS.includes(o.name)) o.rotation.x = spin;
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (m && 'roughness' in m && !(m as unknown as {userData: object}).userData) {
        const phys = new THREE.MeshPhysicalMaterial({map: m.map ?? null, color: m.color,
          roughness: 0.32, metalness: 0.08, clearcoat: 0.85, clearcoatRoughness: 0.22, envMapIntensity: 1.3});
        mesh.material = phys;
      }
    });
  }, [scene, spin]);
  const bounce = Math.abs(Math.sin(t * 7)) * 0.035 + Math.sin(t * 13) * 0.008;
  return (
    <group position={[0, bounce, 0]} rotation={[Math.sin(t * 7) * 0.006, 0, Math.sin(t * 5.3) * 0.01]}>
      {scene ? <primitive object={scene} /> : null}
      {/* Headlight cones + warm point lights (front is +Z in the Kenney SUV) */}
      {[-0.42, 0.42].map((hx, i) => (
        <group key={i}>
          <mesh position={[hx, 0.52, 1.55]} rotation={[Math.PI / 2 + 0.1, 0, 0]}>
            <coneGeometry args={[0.42, 2.6, 24, 1, true]} />
            <meshBasicMaterial color="#ffe9b8" transparent opacity={0.11} depthWrite={false}
              blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
          </mesh>
          <pointLight position={[hx, 0.55, 1.45]} intensity={3.8} distance={6} color="#ffe2a8" />
        </group>
      ))}
      {[-0.42, 0.42].map((hx, i) => (
        <mesh key={'tail' + i} position={[hx, 0.55, -1.02]}>
          <boxGeometry args={[0.2, 0.12, 0.05]} />
          <meshStandardMaterial color="#7a0d0d" emissive="#ff1a1a" emissiveIntensity={3.2} toneMapped={false} />
        </mesh>
      ))}
      {/* dark glass overlays (colormap atlas cannot recolour glass alone) */}
      <mesh position={[0, 0.98, -0.86]} rotation={[0.12, Math.PI, 0]}><planeGeometry args={[1.05, 0.42]} />
        <meshPhysicalMaterial color="#16222e" roughness={0.08} metalness={0.4} clearcoat={1} envMapIntensity={1.8} /></mesh>
      {[-0.63, 0.63].map((gx, i) => (
        <mesh key={'glass' + i} position={[gx, 0.98, 0.05]} rotation={[0, gx < 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <planeGeometry args={[0.95, 0.38]} />
          <meshPhysicalMaterial color="#16222e" roughness={0.08} metalness={0.4} clearcoat={1} envMapIntensity={1.8} /></mesh>
      ))}
      {/* roof luggage */}
      <mesh castShadow position={[0, 1.33, -0.1]}><boxGeometry args={[0.8, 0.22, 1.0]} />
        <meshStandardMaterial color="#8a4b2a" roughness={0.8} /></mesh>
      <mesh castShadow position={[0.08, 1.5, -0.15]} rotation={[0, 0.15, 0]}><boxGeometry args={[0.58, 0.15, 0.72]} />
        <meshStandardMaterial color="#31556e" roughness={0.85} /></mesh>
      {/* exhaust vapour */}
      {Array.from({length: 16}, (_, i) => {
        const life = (seeded(41, i) + t * 0.9) % 1;
        return (<mesh key={'ex' + i} position={[-0.45 + (seeded(42, i) - 0.5) * 0.3 * life, 0.22 + life * 0.55, -1.15 - life * 1.5]} scale={0.09 + life * 0.3}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshStandardMaterial color="#f2f5f8" transparent opacity={0.4 * (1 - life)} roughness={1} depthWrite={false} /></mesh>);
      })}
      <SnowSpray t={t} />
    </group>
  );
};

// Deterministic snow spray kicked up behind the rear wheels.
const SnowSpray: React.FC<{t: number}> = ({t}) => {
  const positions = useMemo(() => {
    const count = 360;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -0.42 : 0.42;
      const life = (seeded(31, i) + t * 1.7) % 1;
      arr[i * 3] = side + (seeded(32, i) - 0.5) * 0.55 * life;
      arr[i * 3 + 1] = 0.08 + life * (0.5 + seeded(33, i) * 0.55);
      arr[i * 3 + 2] = -0.95 - life * (1.1 + seeded(34, i) * 1.3);
    }
    return arr;
  }, [t]);
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={0.045} transparent opacity={0.75} depthWrite={false} />
    </points>
  );
};

const GlbBoat: React.FC = () => {
  // River story is not part of this phase's gate; keep a simple hull so the
  // composition still renders. It is NOT used in the hero jeep still.
  return (
    <group>
      <mesh castShadow position={[0, 0.32, 0]}>
        <boxGeometry args={[1.5, 0.55, 3.6]} />
        <meshStandardMaterial color="#7a4a2c" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0.72, -0.6]}>
        <boxGeometry args={[1.1, 0.5, 1.2]} />
        <meshStandardMaterial color="#e8ddc8" roughness={0.85} />
      </mesh>
    </group>
  );
};

export const Actor: React.FC<{spec: ActorSpec; t: number; progress: number; motionBlur: boolean}> =
({spec, t, progress}) => {
  const pos = pathAt(spec.path, progress);
  return (
    <group position={pos} scale={spec.scale}>
      {spec.asset === 'jeep-cc0' ? <GlbJeep t={t} /> : <GlbBoat />}
    </group>
  );
};
