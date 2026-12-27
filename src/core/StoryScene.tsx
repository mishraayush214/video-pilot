import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig, interpolate} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import {EffectComposer, N8AO, Bloom, ToneMapping, Vignette} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import * as THREE from 'three';
import {Story, SceneSpec, lerp3} from './types';
import {Environment, LightingRig, Particles} from '../components/Environments';
import {Actor} from '../components/Actors';

// Reuse: @remotion/three ThreeCanvas (deterministic), drei components,
// @react-three/postprocessing N8AO/Bloom/ToneMapping (MIT/Zlib).
// Everything animated is a pure function of frame.

const Scene3D: React.FC<{story: Story; scene: SceneSpec; localFrame: number}> = ({story, scene, localFrame}) => {
  const {fps} = useVideoConfig();
  const t = localFrame / fps;
  const progress = Math.min(1, t / scene.durationSec);
  const cam = lerp3(scene.camera.from, scene.camera.to, progress);
  return (
    <>
      <fog attach="fog" args={[scene.environment === 'river-dawn' ? '#c9d4de' : '#c7d6e8', 14, 46]} />
      <LightingRig preset={scene.lighting} />
      <Environment kind={scene.environment} seed={story.meta.seed} t={t} reflection={scene.effects.reflection} />
      {scene.actors.map((a, i) => (
        <Actor key={i} spec={a} t={t} progress={progress} motionBlur={scene.effects.motionBlur} />
      ))}
      <Particles kind={scene.effects.particles} seed={story.meta.seed} t={t} />
      <PerspectiveCamera makeDefault position={cam} fov={scene.camera.lens}
        onUpdate={(c) => c.lookAt(...scene.camera.lookAt)} />
      <EffectComposer multisampling={0}>
        <>
          {scene.effects.ao ? <N8AO aoRadius={0.6} intensity={1.6} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={1} intensity={scene.effects.bloom} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette darkness={0.42} offset={0.28} />
        </>
      </EffectComposer>
    </>
  );
};

const Captions: React.FC<{scene: SceneSpec; localFrame: number; fps: number}> = ({scene, localFrame, fps}) => {
  const words = scene.narration.split(/\s+/);
  const perWord = (scene.durationSec * fps) / Math.max(1, words.length);
  const active = Math.min(words.length - 1, Math.floor(localFrame / perWord));
  const start = Math.max(0, active - 3);
  const shown = words.slice(start, start + 7);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 260}}>
      <div style={{fontFamily: 'Arial, sans-serif', fontWeight: 800, fontSize: 58, lineHeight: 1.25,
        textAlign: 'center', color: '#fff', textShadow: '0 3px 14px rgba(0,0,0,0.75)', maxWidth: 920}}>
        {shown.map((w, i) => {
          const isKeyword = scene.captionKeywords.some((k) => w.toLowerCase().includes(k.toLowerCase()));
          const isActive = start + i === active;
          return (
            <span key={i} style={{color: isKeyword ? '#ffd84d' : '#fff', opacity: isActive ? 1 : 0.82}}>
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
    <AbsoluteFill style={{backgroundColor: '#9db9d9'}}>
      {story.scenes.map((scene) => {
        const dur = Math.round(scene.durationSec * fps);
        const from = offset; offset += dur;
        const local = frame - from;
        if (local < 0 || local >= dur) return null;
        return (
          <AbsoluteFill key={scene.id}>
            <ThreeCanvas width={story.meta.width} height={story.meta.height} shadows
              gl={{antialias: true, toneMapping: THREE.NoToneMapping}}
              camera={{position: scene.camera.from, fov: scene.camera.lens}}>
              <Scene3D story={story} scene={scene} localFrame={local} />
            </ThreeCanvas>
            <Captions scene={scene} localFrame={local} fps={fps} />
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};
