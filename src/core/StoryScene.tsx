import React, {useEffect, useState} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import {EffectComposer, N8AO, Bloom, ToneMapping, Vignette} from '@react-three/postprocessing';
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
  // Camera beat: eased tracking move, not a linear slide.
  const cam = lerp3(scene.camera.from, scene.camera.to, easeInOut(progress));
  return (
    <>
      <fog attach="fog" args={[scene.environment === 'river-dawn' ? '#c9d4de' : '#d3e0ee', 26, 78]} />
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
          {scene.effects.ao ? <N8AO aoRadius={0.6} intensity={1.4} /> : <></>}
          <Bloom mipmapBlur luminanceThreshold={1} intensity={scene.effects.bloom} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette darkness={0.38} offset={0.3} />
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
  const start = Math.max(0, Math.min(active - 2, words.length - 6));
  const shown = words.slice(start, start + 6);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 240}}>
      <div style={{
        fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 800, fontSize: 56,
        lineHeight: 1.3, textAlign: 'center', color: '#fff',
        backgroundColor: 'rgba(8, 14, 24, 0.62)', borderRadius: 28,
        padding: '22px 36px', maxWidth: 900,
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
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};
