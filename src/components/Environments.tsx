import React, {useMemo} from 'react';
import {Sky, ContactShadows} from '@react-three/drei';
import * as THREE from 'three';
import {seeded} from '../core/types';
import {useGlb, useTextures, useHdriEnvironment} from '../core/useAsset';

// CC0 assets: Kenney pine GLB, Poly Haven snow texture + Snowy Hillside HDRI.
// Every async asset is behind a delayRender gate (manual loaders, no
// Suspense) so no frame is captured before it has loaded and committed.

export const LightingRig: React.FC<{preset: string}> = ({preset}) => {
  const conf: Record<string, {sun: [number, number, number]; color: string; intensity: number; hemi: number}> = {
    golden: {sun: [-10, 10, -5], color: '#ffdca6', intensity: 3.1, hemi: 0.45},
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
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-16} shadow-camera-right={16}
        shadow-camera-top={16} shadow-camera-bottom={-16} shadow-radius={5}
        shadow-bias={-0.0004} shadow-normalBias={0.02} />
      {/* Cool sky fill from camera side: lifts shadow detail without
          flattening the warm key light. No shadow = near-zero cost. */}
      <directionalLight position={[9, 4, 12]} intensity={0.3} color="#c7dcf5" />
    </>
  );
};

const HdriGate: React.FC = () => {
  useHdriEnvironment('assets/snowy-hillside.hdr');
  return null;
};

const SnowGround: React.FC = () => {
  const textures = useTextures(['assets/snow-diff.jpg', 'assets/snow-nor.jpg', 'assets/snow-rough.jpg']);
  const [diff, nor, rough] = textures ?? [null, null, null];
  useMemo(() => {
    if (!textures) return;
    for (const tex of textures) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(28, 28);
      tex.anisotropy = 8;
    }
    textures[0].colorSpace = THREE.SRGBColorSpace;
  }, [textures]);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(90, 90, 72, 72);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const road = Math.min(1, Math.max(0, (Math.abs(x) - 2.6) / 3));
      pos.setZ(i, road * (Math.sin(x * 0.22) * Math.cos(y * 0.18) * 0.9 + Math.sin(x * 0.06 + y * 0.1) * 1.4));
    }
    g.computeVertexNormals(); return g;
  }, []);
  if (!diff || !nor || !rough) return null;
  return (
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 14]} geometry={geo}>
      {/* No diffuse map: the CC0 snow diffuse reads dirty grey at this
          scale and broke the approved clean-snow look (verified on a
          local still). Normal+roughness detail only. */}
      <meshStandardMaterial normalMap={nor} normalScale={new THREE.Vector2(0.7, 0.7)}
        roughnessMap={rough} roughness={1} metalness={0} color="#f0f5fa" />
    </mesh>
  );
};

// Packed-snow road strip with tyre tracks (NOT a mirror road).
const SnowRoad: React.FC = () => {
  const textures = useTextures(['assets/snow-diff.jpg', 'assets/snow-nor.jpg', 'assets/snow-rough.jpg']);
  const roadTex = useMemo(() => textures?.map((t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(2, 26); c.needsUpdate = true; return c; }), [textures]);
  const treads = useMemo(() => Array.from({length: 64}, (_, i) => -6 + i * 0.55), []);
  return (
    <group>
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 12]}>
        <planeGeometry args={[3.3, 44]} />
        <meshStandardMaterial color="#cfdce9" roughness={0.94} normalMap={roadTex?.[1] ?? null} normalScale={new THREE.Vector2(0.9, 0.9)} roughnessMap={roadTex?.[2] ?? null} />
      </mesh>
      {[-0.48, 0.48].map((x) => (
        <mesh key={x} receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.03, 12]}>
          <planeGeometry args={[0.36, 44]} />
          <meshStandardMaterial color="#b9c9da" roughness={0.85} />
        </mesh>
      ))}
      {treads.map((z, i) => (
        <group key={i}>
          {[-0.48, 0.48].map((x) => (
            <mesh key={x} rotation={[-Math.PI / 2, 0, x < 0 ? 0.5 : -0.5]} position={[x, 0.04, z]}>
              <planeGeometry args={[0.34, 0.09]} />
              <meshStandardMaterial color="#8ea6bd" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}
      {/* snow banks along the road edges */}
      {[-2.05, 2.05].map((x) => (
        <mesh key={x} castShadow receiveShadow position={[x, 0.1, 12]} rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.24, 42, 6, 12]} />
          <meshStandardMaterial color="#eef4fa" roughness={1} />
        </mesh>
      ))}
    </group>
  );
};

const PineTrees: React.FC<{seed: number; count?: number}> = ({seed, count = 64}) => {
  const pineScene = useGlb('assets/pine.glb');
  const trees = useMemo(() => Array.from({length: count}, (_, i) => {
    let x = (seeded(seed, i) - 0.5) * 30;
    if (Math.abs(x) < 3.4) x = x < 0 ? -3.8 - seeded(seed, i + 7) * 3 : 3.8 + seeded(seed, i + 7) * 3;
    const z = -4 + seeded(seed, i + 50) * 40;
    const s = 1.5 + seeded(seed, i + 90) * 2.1;
    const clone = pineScene ? pineScene.clone(true) : new THREE.Group();
    clone.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return {x, z, s, clone, rot: seeded(seed, i + 130) * Math.PI * 2};
  }), [seed, count, pineScene]);
  return (
    <>
      {trees.map((tr, i) => (
        <group key={i} position={[tr.x, 0, tr.z]} scale={tr.s} rotation={[0, tr.rot, 0]}>
          <primitive object={tr.clone} />
        </group>
      ))}
    </>
  );
};

const Mountains: React.FC = () => {
  const peaks: [number, number, number, number, string][] = [
    // x, z, height, radius, colour (layered: far pale, near darker)
    [-22, 58, 26, 22, '#8fa8c0'], [14, 62, 30, 24, '#86a0ba'], [0, 70, 34, 26, '#97aec4'],
    [-15, 44, 19, 15, '#7e93ab'], [16, 46, 21, 16, '#748aa3'], [-2, 52, 23, 17, '#869cb4'],
    [-19, 32, 13, 11, '#5f748c'], [19, 34, 14, 12, '#5a6f87'],
  ];
  return (
    <>
      {peaks.map(([x, z, h, r, color], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position={[0, h / 2 - 0.5, 0]} rotation={[0, i * 0.7, 0]}>
            <coneGeometry args={[r, h, 7]} />
            <meshStandardMaterial color={color} roughness={0.95} flatShading />
          </mesh>
          <mesh position={[0, h - h * 0.16 - 0.5, 0]} rotation={[0, i * 0.7, 0]}>
            <coneGeometry args={[r * 0.34, h * 0.34, 7]} />
            <meshStandardMaterial color="#f6fafd" roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
    </>
  );
};

const Cabin: React.FC<{position: [number, number, number]; rotationY?: number; scale?: number}> =
({position, rotationY = 0, scale = 1}) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
    <mesh castShadow receiveShadow position={[0, 0.75, 0]}>
      <boxGeometry args={[2.4, 1.5, 1.9]} />
      <meshStandardMaterial color="#6e4a2f" roughness={0.9} />
    </mesh>
    <mesh castShadow position={[0, 1.95, 0]} rotation={[0, Math.PI / 4, 0]}>
      <coneGeometry args={[1.75, 0.85, 4]} />
      <meshStandardMaterial color="#dde8f1" roughness={1} flatShading />
    </mesh>
    {[-0.6, 0.6].map((x) => (
      <mesh key={x} position={[x, 0.85, 0.96]}>
        <planeGeometry args={[0.45, 0.5]} />
        <meshStandardMaterial color="#ffd98a" emissive="#ffb84d" emissiveIntensity={2.0} toneMapped={false} />
      </mesh>
    ))}
    <mesh castShadow position={[0.8, 2.2, -0.4]}>
      <boxGeometry args={[0.28, 0.8, 0.28]} />
      <meshStandardMaterial color="#8a8f96" roughness={0.9} />
    </mesh>
  </group>
);

const RoadSign: React.FC<{position: [number, number, number]; rotationY?: number}> =
({position, rotationY = 0}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh castShadow position={[0, 0.9, 0]}>
      <cylinderGeometry args={[0.05, 0.05, 1.8, 8]} />
      <meshStandardMaterial color="#5a4230" roughness={0.95} />
    </mesh>
    <mesh castShadow position={[0.35, 1.55, 0]}>
      <boxGeometry args={[1.15, 0.34, 0.06]} />
      <meshStandardMaterial color="#8a5a33" roughness={0.85} />
    </mesh>
    <mesh position={[0.35, 1.55, 0.04]}>
      <planeGeometry args={[0.95, 0.16]} />
      <meshStandardMaterial color="#f3e9d2" roughness={0.8} />
    </mesh>
    <mesh castShadow position={[-0.3, 1.12, 0]}>
      <boxGeometry args={[0.9, 0.3, 0.06]} />
      <meshStandardMaterial color="#7c4f2b" roughness={0.85} />
    </mesh>
  </group>
);

export const Environment: React.FC<{kind: string; seed: number; t: number; reflection: string | null}> =
({kind, seed, t}) => {
  const isSnow = kind === 'snow-mountains';
  const isRiver = kind === 'river-dawn';
  if (!isSnow) {
    return (
      <>
        <Sky sunPosition={[10, 3, -10]} turbidity={6} rayleigh={2.2} />
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 12]}>
          <planeGeometry args={[60, 60]} />
          <meshStandardMaterial color="#7fa3bd" roughness={0.35} metalness={0.1} />
        </mesh>
        <PineTrees seed={seed} count={36} />
      </>
    );
  }
  return (
    <>
      <Sky sunPosition={[-15, 7.5, -12]} turbidity={4} rayleigh={1.5} />
      <HdriGate />
      <SnowGround />
      <SnowRoad />
      <ContactShadows position={[0, 0.06, 7]} scale={26} far={4} blur={2.4} opacity={0.42} resolution={512} frames={Infinity} />
      <Mountains />
      <PineTrees seed={seed} />
      <Cabin position={[-7.4, 0, 16]} rotationY={0.5} scale={0.9} />
      {Array.from({length: 22}, (_, i) => {
        const life = (seeded(9, i) + t * 0.14) % 1;
        return (<mesh key={'smoke' + i} position={[-6.7 + life * 1.6, 2.4 + life * 2.6, 15.6]} scale={0.25 + life * 0.8}>
          <sphereGeometry args={[1, 10, 10]} />
          <meshStandardMaterial color="#e8edf2" transparent opacity={0.32 * (1 - life)} roughness={1} depthWrite={false} />
        </mesh>);
      })}
      <Cabin position={[8.2, 0, 23]} rotationY={-0.6} scale={1.1} />
      <Cabin position={[-8.5, 0, 26]} rotationY={0.35} scale={1.45} />
      <RoadSign position={[3.3, 0, 9]} rotationY={-0.35} />
      <RoadSign position={[-3.4, 0, 17]} rotationY={0.3} />
      {Array.from({length: 26}, (_, i) => {
        const x = (seeded(seed, i + 300) - 0.5) * 26; const z = -2 + seeded(seed, i + 340) * 36;
        if (Math.abs(x) < 3.2) return null;
        const s = 0.25 + seeded(seed, i + 380) * 0.8;
        return (<mesh key={'rock' + i} castShadow receiveShadow position={[x, s * 0.35, z]} rotation={[i, i * 1.7, 0]} scale={[s, s * 0.75, s]}>
          <icosahedronGeometry args={[1, 1]} />
          <meshStandardMaterial color="#7d8b99" roughness={0.95} flatShading />
        </mesh>);
      })}
    </>
  );
};

// Deterministic falling snow: positions are a pure function of frame time.
// (drei Sparkles animates internally and is not frame-deterministic.)
export const Particles: React.FC<{kind: string | null; seed: number; t: number}> = ({kind, seed, t}) => {
  const positions = useMemo(() => {
    if (!kind) return new Float32Array(0);
    const count = kind === 'snow' ? 1600 : 500;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const fall = kind === 'rain' ? 3.2 : 1.15;
      const y = 11 - ((seeded(seed, i) * 11 + t * fall * (0.7 + seeded(seed, i + 9) * 0.6)) % 11);
      arr[i * 3] = (seeded(seed, i + 21) - 0.5) * 26 + Math.sin(t * 0.9 + i) * 0.35;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = -4 + seeded(seed, i + 41) * 34;
    }
    return arr;
  }, [kind, seed, t]);
  if (!kind) return null;
  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color="#ffffff" size={kind === 'snow' ? 0.06 : 0.04}
        transparent opacity={0.95} depthWrite={false} />
    </points>
  );
};
