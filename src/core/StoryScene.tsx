import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import {EffectComposer, N8AO, Bloom, ToneMapping, Vignette, Noise, SMAA} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import * as THREE from 'three';
import {Story, SceneSpec, lerp3} from './types';
import {Environment, LightingRig, Particles} from '../components/Environments';
import {Actor} from '../components/Actors';

// Everything animated is a pure function of the frame number.
// Asset loads (GLB/HDRI/textures/fonts) are delayRender-gated in components.

const easeInOut = (x: number) => x * x * (3 - 2 * x);

// Module-level constants: new object identities every frame can make
// drei/postprocessing rebuild render targets per frame.
// preserveDrawingBuffer: without it, Chrome's screenshot can land after
// the WebGL buffer is swapped/cleared -> blank blue/black frames
// (root cause of 177/300 defective frames in the previous video).
const GL = {preserveDrawingBuffer: true, antialias: false, toneMapping: THREE.NoToneMapping} as const;

const Scene3D: React.FC<{story: Story; scene: SceneSpec; localFrame: number}> = ({story, scene, localFrame}) => {
  const {fps} = useVideoConfig();
  const t = localFrame / fps;
  const progress = Math.min(1, t / scene.durationSec);
  // Camera beat: eased tracking move with a gentle lateral arc (not a
  // linear slide) and a lookAt that drifts with the actor, so the jeep
  // stays composed instead of driving out of the frame centre.
  const jz = progress * 14; // jeep path z
  const shots: {until: number; cam: [number,number,number]; look: [number,number,number]; fov: number}[] = [
    {until: 0.24, cam: [3.2, 1.6, jz - 7.4], look: [0, 1.0, jz + 1], fov: 42},        // rear chase
    {until: 0.44, cam: [6.4, 1.5, jz + 0.4], look: [0, 0.95, jz], fov: 38},          // side tracking
    {until: 0.62, cam: [4.8, 2.1, jz + 9.4], look: [0, 1.0, jz], fov: 40},           // front 3/4
    {until: 0.78, cam: [2.1, 0.65, jz - 2.2], look: [0.5, 0.45, jz - 0.6], fov: 34}, // wheel close
    {until: 1.01, cam: [-7.5, 4.6, jz - 11], look: [0, 1.2, jz + 3], fov: 46},        // wide reveal
  ];
  const shot = shots.find((s) => progress < s.until) ?? shots[shots.length - 1];
  const shake = Math.sin(t * 11) * 0.02;
  const cam: [number, number, number] = [shot.cam[0], shot.cam[1] + shake, shot.cam[2]];
  const look = shot.look;
  return (
    <>
      <fog attach="fog" args={[scene.environment === 'river-dawn' ? '#c9d4de' : '#ecd2ac', 22, 78]} />
      <LightingRig preset={scene.lighting} />
      <Environment kind={scene.environment} seed={story.meta.seed} t={t} reflection={scene.effects.reflection} />
      {scene.actors.map((a, i) => (
        <Actor key={i} spec={a} t={t} progress={progress} motionBlur={scene.effects.motionBlur} />
      ))}
      <Particles kind={scene.effects.particles} seed={story.meta.seed} t={t} />
      <PerspectiveCamera makeDefault position={cam} fov={shot.fov}
        onUpdate={(c) => c.lookAt(...look)} />
      <EffectComposer multisampling={0}>
        <>
          {scene.effects.ao ? <N8AO aoRadius={0.7} intensity={1.6} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={1} intensity={scene.effects.bloom} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette darkness={0.42} offset={0.28} />
          <Noise opacity={0.05} />
          <SMAA />
        </>
      </EffectComposer>
    </>
  );
};

// ONE caption block at a time: a single pill, fixed position, max two lines.
// No second caption layer exists, so overlap is impossible by construction.
const Captions: React.FC<{scene: SceneSpec; localFrame: number; fps: number}> = ({scene, localFrame, fps}) => {
  const {delayRender, continueRender} = useDelayRender();
  const [handle] = useState(() => delayRender('wait fonts', {timeoutInMilliseconds: 30000}));
  useEffect(() => {
    let done = false;
    const release = () => {
      if (!done) {
        done = true;
        continueRender(handle);
      }
    };
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(release).catch(release);
    } else {
      release();
    }
    const timer = setTimeout(release, 5000);
    return () => clearTimeout(timer);
  }, [handle, continueRender]);

  const words = scene.narration.split(/\s+/).filter(Boolean);
  const perWord = (scene.durationSec * fps) / Math.max(1, words.length);
  const active = Math.min(words.length - 1, Math.floor(localFrame / perWord));
  // Fixed 6-word window in one block; window only moves forward.
  const start = Math.floor(active / 6) * 6;
  const shown = words.slice(start, start + 6);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 380}}>
      <div style={{
        fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 800, fontSize: 56,
        lineHeight: 1.3, textAlign: 'center', color: '#fff',
        maxWidth: 920, textShadow: '0 3px 6px rgba(0,0,0,0.9), 0 0 22px rgba(0,0,0,0.65)',
      }}>
        {shown.map((w, i) => {
          const isKeyword = scene.captionKeywords.some((k) => w.toLowerCase().includes(k.toLowerCase()));
          const isActive = start + i === active;
          return (
            <span key={start + i} style={{color: isKeyword ? '#ffd84d' : '#fff', opacity: isActive ? 1 : 0.85}}>
              {w}{' '}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

export const StoryVideo: React.FC<{story: Story}> = ({story}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  let offset = 0;
  return (
    <AbsoluteFill style={{backgroundColor: '#c7d6e8'}}>
      {story.scenes.map((scene) => {
        const dur = Math.round(scene.durationSec * fps);
        const from = offset; offset += dur;
        const local = frame - from;
        if (local < 0 || local >= dur) return null;
        return (
          <AbsoluteFill key={scene.id}>
            <ThreeCanvas width={story.meta.width} height={story.meta.height} shadows dpr={1}
              gl={GL}
              camera={{position: scene.camera.from, fov: scene.camera.lens}}>
              <Scene3D story={story} scene={scene} localFrame={local} />
            </ThreeCanvas>
            <Captions scene={scene} localFrame={local} fps={fps} />
            <Sequence from={6}><Audio src={staticFile('audio/narration.wav')} /></Sequence>
            <Audio src={staticFile('audio/engine-wind.wav')} volume={0.3} />
            <Audio src={staticFile('audio/music-pad.wav')} volume={0.12} />
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};
