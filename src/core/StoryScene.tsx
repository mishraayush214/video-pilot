import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import * as THREE from 'three';
import {Story, SceneSpec, pathAt, easeInOut} from './types';
import {Environment, LightingRig, Particles} from '../components/Environments';
import {Actor} from '../components/Actors';

// preserveDrawingBuffer: without it Chrome screenshots can land after the
// WebGL buffer swap -> blank frames (root cause of 177/300 defective frames).
const GL = {preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05} as const;

// Camera presets: offsets relative to the lead actor. Distances keep the
// vehicle readable (35-55% frame width), never cropped, no tyre ECU.
const PRESETS: Record<string, {until: number; off: [number, number, number]; fov: number}[]> = {
  'hero-arc': [
    {until: 0.3, off: [6.8, 2.7, -12.5], fov: 40},
    {until: 0.55, off: [13.5, 2.5, 0.6], fov: 38},
    {until: 0.8, off: [8.4, 3.3, 14.5], fov: 40},
    {until: 1.01, off: [-12.5, 6.8, -15], fov: 44},
  ],
  'river-drift': [
    {until: 0.4, off: [-7.5, 3.0, -12.5], fov: 40},
    {until: 0.75, off: [11.5, 2.7, 1.5], fov: 38},
    {until: 1.01, off: [-11, 6.2, -13.5], fov: 44},
  ],
  'city-tracking': [
    {until: 0.35, off: [6.8, 2.8, -12.5], fov: 40},
    {until: 0.7, off: [12.5, 2.6, 2.2], fov: 38},
    {until: 1.01, off: [-9.5, 5.2, 14], fov: 42},
  ],
};

const Scene3D: React.FC<{story: Story; scene: SceneSpec; localFrame: number}> =
({story, scene, localFrame}) => {
  const {fps} = useVideoConfig();
  const t = localFrame / fps;
  const progress = Math.min(1, t / scene.durationSec);
  const lead = scene.actors[0] ? pathAt(scene.actors[0].path, progress) : [0, 0, 0] as [number, number, number];
  const shots = PRESETS[scene.camera.preset] ?? PRESETS['hero-arc'];
  const shot = shots.find((s) => progress < s.until) ?? shots[shots.length - 1];
  const d = scene.camera.distance;
  const shake = Math.sin(t * 11) * 0.015;
  const cam: [number, number, number] = [lead[0] + shot.off[0] * d, shot.off[1] * d + shake, lead[2] + shot.off[2] * d];
  const look: [number, number, number] = [lead[0], 0.95, lead[2] + 0.4];
  const fogColor = scene.environment === 'city' ? '#d8b28c' : scene.environment === 'river' ? '#d9c9a8' : '#e8c9a0';
  return (
    <>
      <fog attach="fog" args={[fogColor, 36, 115]} />
      <LightingRig preset={scene.lighting} />
      <Environment kind={scene.environment} seed={story.meta.seed} t={t} />
      {scene.actors.map((a, i) => (
        <Actor key={i} spec={a} t={t} progress={progress}
          sprayColor={scene.environment === 'mountain' ? '#ffffff' : undefined} />
      ))}
      <Particles kind={scene.effects.particles} seed={story.meta.seed} t={t} />
      <PerspectiveCamera makeDefault position={cam} fov={shot.fov}
        onUpdate={(c) => c.lookAt(...look)} />
    </>
  );
};

// Hybrid depth-parallax renderer: image layers move by depth (story data).
// Generated images stay local; they are never pushed to the public repo.
const DepthScene: React.FC<{scene: SceneSpec; localFrame: number; fps: number}> =
({scene, localFrame, fps}) => {
  const progress = Math.min(1, localFrame / fps / scene.durationSec);
  const pan = (easeInOut(progress) - 0.5) * 2;
  return (
    <AbsoluteFill style={{backgroundColor: '#101820', overflow: 'hidden'}}>
      {(scene.layers ?? []).map((layer, i) => {
        const shift = pan * 46 * layer.depth;
        const zoom = layer.scale * (1 + progress * 0.05 * layer.depth);
        return (
          <Img key={i} src={staticFile(layer.file)}
            style={{position: 'absolute', width: '100%', height: '100%', objectFit: 'cover',
              transform: `translateX(${shift}px) scale(${zoom})`}} />
        );
      })}
    </AbsoluteFill>
  );
};

// One caption block, fixed safe-zone position, max 6 words: overlap impossible.
const Captions: React.FC<{scene: SceneSpec; localFrame: number; fps: number}> =
({scene, localFrame, fps}) => {
  const {delayRender, continueRender} = useDelayRender();
  const [handle] = useState(() => delayRender('wait fonts', {timeoutInMilliseconds: 30000}));
  useEffect(() => {
    let done = false;
    const release = () => { if (!done) { done = true; continueRender(handle); } };
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(release).catch(release);
    } else release();
    const timer = setTimeout(release, 5000);
    return () => clearTimeout(timer);
  }, [handle, continueRender]);
  const words = scene.narration.split(/\s+/).filter(Boolean);
  const perWord = (scene.durationSec * fps) / Math.max(1, words.length);
  const active = Math.min(words.length - 1, Math.floor(localFrame / perWord));
  const start = Math.floor(active / 6) * 6;
  const shown = words.slice(start, start + 6);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 360}}>
      <div style={{fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 800, fontSize: 56,
        lineHeight: 1.3, textAlign: 'center', color: '#fff', maxWidth: 920,
        backgroundColor: 'rgba(8,12,18,0.34)', borderRadius: 22, padding: '14px 26px',
        textShadow: '0 3px 6px rgba(0,0,0,0.9)'}}>
        {shown.map((w, i) => {
          const isKeyword = scene.captionKeywords.some((k) => w.toLowerCase().includes(k.toLowerCase()));
          return (
            <span key={start + i} style={{color: isKeyword ? '#ffd84d' : '#fff',
              opacity: start + i === active ? 1 : 0.85}}>{w}{' '}</span>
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
            {scene.renderer === 'depth-image' ? (
              <DepthScene scene={scene} localFrame={local} fps={fps} />
            ) : (
              <ThreeCanvas width={story.meta.width} height={story.meta.height} shadows dpr={1}
                gl={GL} flat camera={{position: [5, 2, -9], fov: 40}}>
                <Scene3D story={story} scene={scene} localFrame={local} />
              </ThreeCanvas>
            )}
            <Captions scene={scene} localFrame={local} fps={fps} />
          </AbsoluteFill>
        );
      })}
      <Sequence from={6}><Audio src={staticFile(story.audio.narration)} /></Sequence>
      <Audio src={staticFile(story.audio.sfx)} volume={story.audio.sfxVolume} />
      <Audio src={staticFile(story.audio.music)} volume={story.audio.musicVolume} />
    </AbsoluteFill>
  );
};
