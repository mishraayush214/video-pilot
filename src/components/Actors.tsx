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
  const spin = t * 7.5;
  useMemo(() => {
    scene?.traverse((o) => {
      if (WHEELS.includes(o.name)) o.rotation.x = spin;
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
