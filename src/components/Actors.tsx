import React, {Suspense} from 'react';
import {useGLTF} from '@react-three/drei';
import {staticFile, delayRender, continueRender} from 'remotion';
import {ActorSpec, pathAt} from '../core/types';

// GLB actor: only used when registry status is verified (validator gate).
// Until CC0 assets are downloaded, procedural fallbacks render and QC labels them.

const GlbActor: React.FC<{file: string}> = ({file}) => {
  const [handle] = React.useState(() => delayRender(`load ${file}`));
  const gltf = useGLTF(staticFile(file));
  React.useEffect(() => { continueRender(handle); }, [handle]);
  return <primitive object={gltf.scene} />;
};

export const ProceduralJeep: React.FC<{t: number; ghost?: boolean}> = ({t, ghost}) => {
  const bounce = Math.abs(Math.sin(t * 9)) * 0.05;
  const op = ghost ? 0.16 : 1;
  return (
    <group position={[0, bounce, 0]} rotation={[0, Math.sin(t * 0.8) * 0.05, Math.sin(t * 9) * 0.01]}>
      <mesh castShadow position={[0, 0.62, 0]}>
        <boxGeometry args={[1.8, 0.72, 3.4]} />
        <meshStandardMaterial color="#c4342c" roughness={0.35} metalness={0.25} transparent={ghost} opacity={op} />
      </mesh>
      <mesh castShadow position={[0, 1.28, -0.25]}>
        <boxGeometry args={[1.6, 0.68, 1.8]} />
        <meshStandardMaterial color="#c4342c" roughness={0.4} metalness={0.2} transparent={ghost} opacity={op} />
      </mesh>
      <mesh position={[0, 1.3, 0.68]} rotation={[-0.24, 0, 0]}>
        <boxGeometry args={[1.42, 0.55, 0.06]} />
        <meshStandardMaterial color="#a8cde8" roughness={0.08} metalness={0.6} transparent opacity={ghost ? 0.14 : 0.9} />
      </mesh>
      {[[-0.82, 1.12], [0.82, 1.12], [-0.82, -1.12], [0.82, -1.12]].map(([wx, wz], i) => (
        <mesh key={i} castShadow position={[wx, 0.38, wz]} rotation={[t * 10, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.38, 0.38, 0.28, 24]} />
          <meshStandardMaterial color="#15181d" roughness={0.85} transparent={ghost} opacity={op} />
        </mesh>
      ))}
      {[-0.62, 0.62].map((hx, i) => (
        <group key={i}>
          <mesh position={[hx, 0.72, 1.72]}>
            <sphereGeometry args={[0.13, 16, 16]} />
            <meshStandardMaterial color="#fff2c4" emissive="#ffdf9e" emissiveIntensity={ghost ? 0.2 : 2.4} toneMapped={false} />
          </mesh>
          {!ghost && <pointLight position={[hx, 0.72, 1.9]} intensity={6} distance={7} color="#ffe2a8" />}
        </group>
      ))}
    </group>
  );
};

export const ProceduralBoat: React.FC<{t: number; ghost?: boolean}> = ({t, ghost}) => {
  const bob = Math.sin(t * 1.6) * 0.06;
  const op = ghost ? 0.16 : 1;
  return (
    <group position={[0, bob, 0]} rotation={[Math.sin(t * 1.3) * 0.03, Math.sin(t * 0.5) * 0.05, Math.sin(t * 1.6) * 0.035]}>
      <mesh castShadow position={[0, 0.32, 0]}>
        <boxGeometry args={[1.5, 0.55, 3.6]} />
        <meshStandardMaterial color="#7a4a2c" roughness={0.75} transparent={ghost} opacity={op} />
      </mesh>
      <mesh position={[0, 0.72, -0.6]}>
        <boxGeometry args={[1.1, 0.5, 1.2]} />
        <meshStandardMaterial color="#e8ddc8" roughness={0.85} transparent={ghost} opacity={op} />
      </mesh>
      <mesh position={[0, 1.7, 0.4]}>
        <cylinderGeometry args={[0.045, 0.045, 2.2, 10]} />
        <meshStandardMaterial color="#5a4230" roughness={0.9} transparent={ghost} opacity={op} />
      </mesh>
      <mesh position={[0.42, 1.75, 0.4]} rotation={[0, 0, 0.06]}>
        <planeGeometry args={[0.85, 1.5]} />
        <meshStandardMaterial color="#f4efe2" roughness={0.9} side={2} transparent={ghost} opacity={op} />
      </mesh>
      <mesh position={[0, 0.55, 1.95]}>
        <sphereGeometry args={[0.11, 14, 14]} />
        <meshStandardMaterial color="#fff2c4" emissive="#ffdf9e" emissiveIntensity={ghost ? 0.2 : 2.2} toneMapped={false} />
      </mesh>
    </group>
  );
};

export const Actor: React.FC<{spec: ActorSpec; t: number; progress: number; motionBlur: boolean}> =
({spec, t, progress, motionBlur}) => {
  const pos = pathAt(spec.path, progress);
  const renderOne = (tt: number, ghost: boolean) => {
    if (spec.fallback === 'procedural-boat') return <ProceduralBoat t={tt} ghost={ghost} />;
    if (spec.fallback === 'procedural-jeep') return <ProceduralJeep t={tt} ghost={ghost} />;
    return (
      <Suspense fallback={null}>
        <GlbActor file={`assets/${spec.asset}.glb`} />
      </Suspense>
    );
  };
  return (
    <group position={pos} scale={spec.scale}>
      {motionBlur && <group position={[0, 0, -0.24]}>{renderOne(Math.max(0, t - 1 / 48), true)}</group>}
      {renderOne(t, false)}
    </group>
  );
};
