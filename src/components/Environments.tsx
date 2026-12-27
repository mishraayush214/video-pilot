import React, {useMemo} from 'react';
import {Sky, Sparkles, ContactShadows, MeshReflectorMaterial} from '@react-three/drei';
import {seeded} from '../core/types';

// Reuse: drei Sky/Sparkles/ContactShadows/MeshReflectorMaterial (MIT).
// Environments are data-selected; adding a field = adding one component here.

export const LightingRig: React.FC<{preset: string}> = ({preset}) => {
  const conf: Record<string, {sun: [number, number, number]; color: string; intensity: number; hemi: number}> = {
    golden: {sun: [-8, 12, -6], color: '#ffe7c2', intensity: 2.4, hemi: 0.85},
    dawn: {sun: [10, 6, -4], color: '#ffd9b0', intensity: 2.0, hemi: 0.7},
    day: {sun: [6, 14, -6], color: '#ffffff', intensity: 2.6, hemi: 1.0},
    night: {sun: [-6, 10, -8], color: '#9db8e8', intensity: 0.8, hemi: 0.35},
    indoor: {sun: [3, 6, -3], color: '#ffe2b8', intensity: 1.6, hemi: 0.6},
  };
  const c = conf[preset] ?? conf.day;
  return (
    <>
      <hemisphereLight args={['#cfe2f5', '#e8eef6', c.hemi]} />
      <directionalLight position={c.sun} intensity={c.intensity} color={c.color} castShadow
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-12} shadow-camera-right={12}
        shadow-camera-top={12} shadow-camera-bottom={-12} shadow-radius={6} />
    </>
  );
};

const Trees: React.FC<{seed: number; t: number; count?: number}> = ({seed, t, count = 70}) => {
  const trees = useMemo(() => Array.from({length: count}, (_, i) => {
    let x = (seeded(seed, i) - 0.5) * 22;
    if (Math.abs(x) < 2.6) x = x < 0 ? -3.2 : 3.2;
    return {x, z: seeded(seed, i + 50) * 34, s: 0.8 + seeded(seed, i + 90) * 0.9};
  }), [seed, count]);
  return (
    <>
      {trees.map((tr, i) => {
        const z = (((tr.z - t * 4.5) % 34) + 34) % 34 - 3;
        return (
          <group key={i} position={[tr.x, 0, z]} scale={tr.s}>
            <mesh castShadow position={[0, 1.15, 0]}>
              <coneGeometry args={[0.62, 2.1, 8]} />
              <meshStandardMaterial color="#1e4d38" roughness={0.9} flatShading />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <cylinderGeometry args={[0.09, 0.11, 0.5, 8]} />
              <meshStandardMaterial color="#5a4230" roughness={1} />
            </mesh>
          </group>
        );
      })}
    </>
  );
};

export const Environment: React.FC<{kind: string; seed: number; t: number; reflection: string | null}> =
({kind, seed, t, reflection}) => {
  const isSnow = kind === 'snow-mountains';
  const isRiver = kind === 'river-dawn';
  return (
    <>
      <Sky sunPosition={isRiver ? [10, 3, -10] : [-10, 8, -10]} turbidity={6} rayleigh={isRiver ? 2.2 : 1.2} />
      {/* ground / water with planar reflection (drei MeshReflectorMaterial) */}
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12]}>
        <planeGeometry args={[60, 60]} />
        {reflection ? (
          <MeshReflectorMaterial blur={[280, 80]} resolution={1024} mixBlur={0.85} mixStrength={isRiver ? 14 : 8}
            roughness={isRiver ? 0.65 : 0.8} depthScale={1.1} minDepthThreshold={0.4} maxDepthThreshold={1.4}
            color={isSnow ? '#dfe9f4' : '#7fa3bd'} metalness={0.4} mirror={0.6} />
        ) : (
          <meshStandardMaterial color={isSnow ? '#e8eef6' : '#8aa5b8'} roughness={0.6}
            emissive={isSnow ? '#dfeaf8' : '#000000'} emissiveIntensity={isSnow ? 0.12 : 0} />
        )}
      </mesh>
      {isSnow && (
        <>
          {[[-9, 30, 11], [8, 34, 13], [0, 42, 16], [-16, 38, 12], [16, 30, 10]].map(([x, z, h], i) => (
            <mesh key={i} position={[x, h / 2 - 0.4, z]}>
              <coneGeometry args={[h * 0.78, h, 7]} />
              <meshStandardMaterial color="#5a6b80" roughness={0.95} flatShading />
            </mesh>
          ))}
          <Trees seed={seed} t={t} />
        </>
      )}
      {isRiver && <Trees seed={seed} t={t * 0.4} count={40} />}
      <ContactShadows position={[0, 0.02, 2]} opacity={0.45} scale={16} blur={2.4} far={4} resolution={512} />
    </>
  );
};

export const Particles: React.FC<{kind: string | null; seed: number; t: number}> = ({kind, seed, t}) => {
  if (!kind) return null;
  const conf: Record<string, {count: number; size: number; color: string; speed: number; opacity: number}> = {
    snow: {count: 900, size: 3.2, color: '#ffffff', speed: 0.55, opacity: 0.9},
    rain: {count: 700, size: 2.2, color: '#bcd4ea', speed: 2.4, opacity: 0.55},
    dust: {count: 260, size: 2.6, color: '#ffe9c4', speed: 0.16, opacity: 0.65},
    spray: {count: 420, size: 3.0, color: '#ffffff', speed: 1.1, opacity: 0.8},
    sparks: {count: 320, size: 2.8, color: '#ffb35c', speed: 0.8, opacity: 0.9},
  };
  const c = conf[kind] ?? conf.dust;
  // drei Sparkles animates internally; offset by frame-derived t keeps story timing deterministic at scene level.
  return (
    <group position={[Math.sin(t * 0.7) * 0.6, 3.2 - ((t * c.speed) % 2.4), 8]}>
      <Sparkles count={c.count} scale={[22, 11, 30]} size={c.size} speed={c.speed} color={c.color} opacity={c.opacity} seed={seed} />
    </group>
  );
};
