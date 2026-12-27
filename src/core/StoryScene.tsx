import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame, useVideoConfig, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import * as THREE from 'three';
import {Story, SceneSpec, pathAt, easeInOut} from './types';
import {Environment, LightingRig, LIGHTING, Particles} from '../components/Environments';
import {Actor} from '../components/Actors';

// preserveDrawingBuffer: without it Chrome screenshots can land after the
// WebGL buffer swap -> blank frames (root cause of 177/300 defective frames).
// No `flat` prop: it forces NoToneMapping and silently overrides ACES
// (research/VISUAL_RESEARCH.md D1). ACES exposure 1.0.
const GL = {preserveDrawingBuffer: true, antialias: true,
  toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0} as const;

// Camera: 6 moving shots per 10 s (research/CAMERA_RESEARCH.md section 5).
// Polar arc/push around the lead actor, metres at actor scale 1.0, forward
// = +Z, azimuth 0 = behind, 90 = right side, 180 = in front. Every shot
// moves; easing shapes velocity; cuts every <=1.8 s.
interface CamShot {
  until: number;                 // fraction of scene duration (cut point)
  az: [number, number];          // degrees
  r: [number, number];           // metres from lead centre
  h: [number, number];           // camera height, metres
  look: [number, number, number];// offset from lead centre
  fov: number;                   // Three.js vertical FOV
  ease: 'out' | 'inOut' | 'track';
  off?: [[number, number, number], [number, number, number]]; // detail-shot override
}

// Loop-1 stills pulled shots 1/2/3/4/6 back: the research occupancy maths
// used look distance and ignored vehicle depth toward camera, so the rear
// chase and wheel shots cropped hard. Azimuths/heights/FOV unchanged.
const VEHICLE_10S: CamShot[] = [
  {until: 0.18, az: [-18, -12], r: [10.8, 9.2], h: [0.70, 0.60], look: [0, 0.70, 0.6], fov: 52, ease: 'out'},
  {until: 0.36, az: [138, 122], r: [10.2, 9.6], h: [0.65, 0.80], look: [0, 0.75, 0.3], fov: 50, ease: 'inOut'},
  {until: 0.52, az: [78, 102], r: [9.8, 9.4], h: [0.75, 0.70], look: [0, 0.75, 0.5], fov: 46, ease: 'track'},
  {until: 0.64, az: [0, 0], r: [0, 0], h: [0.42, 0.38], look: [0.87, 0.44, 1.54], fov: 42, ease: 'out',
    off: [[3.40, 0.42, 4.40], [3.00, 0.38, 3.90]]},
  {until: 0.82, az: [-32, -38], r: [13, 18], h: [2.0, 4.5], look: [0, 0.80, 1.2], fov: 48, ease: 'inOut'},
  {until: 1.01, az: [-140, -134], r: [9.6, 9.0], h: [0.55, 0.50], look: [0, 0.75, 0.4], fov: 48, ease: 'out'},
];

// River variant: same azimuths, height +0.2, radius x0.98 (boat is smaller
// than the SUV), wheel close becomes a bow/wake close.
const RIVER_10S: CamShot[] = VEHICLE_10S.map((s, i) => i === 3
  ? {...s, h: [0.8, 0.7] as [number, number], look: [0, 0.6, 1.4] as [number, number, number],
     off: [[3.2, 0.8, 4.2], [2.8, 0.7, 3.6]] as CamShot['off']}
  : {...s, r: [s.r[0] * 0.98, s.r[1] * 0.98] as [number, number],
     h: [s.h[0] + 0.2, s.h[1] + 0.2] as [number, number],
     look: [s.look[0], Math.min(s.look[1], 0.65), s.look[2]] as [number, number, number]});

// City variant: vFOV -4 (compression against buildings), radius x1.1.
const CITY_10S: CamShot[] = VEHICLE_10S.map((s) => ({
  ...s, fov: s.fov - 4,
  r: [s.r[0] * 1.05, s.r[1] * 1.05] as [number, number],
  off: s.off ? [[s.off[0][0] * 1.05, s.off[0][1], s.off[0][2] * 1.05],
                [s.off[1][0] * 1.05, s.off[1][1], s.off[1][2] * 1.05]] as CamShot['off'] : undefined,
}));

const PRESETS: Record<string, CamShot[]> = {
  'hero-arc': VEHICLE_10S,
  'river-drift': RIVER_10S,
  'city-tracking': CITY_10S,
};

const easeK = (ease: CamShot['ease'], x: number) => {
  const c = Math.min(1, Math.max(0, x));
  if (ease === 'out') return 1 - Math.pow(1 - c, 3);
  if (ease === 'inOut') return c * c * (3 - 2 * c);
  return 0.35 * c + 0.65 * (1 - Math.pow(1 - c, 3)); // track
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

const Scene3D: React.FC<{story: Story; scene: SceneSpec; localFrame: number}> =
({story, scene, localFrame}) => {
  const {fps} = useVideoConfig();
  const t = localFrame / fps;
  const progress = Math.min(1, t / scene.durationSec);
  const lead = scene.actors[0] ? pathAt(scene.actors[0].path, progress) : [0, 0, 0] as [number, number, number];
  const shots = PRESETS[scene.camera.preset] ?? VEHICLE_10S;
  const shotIdx = Math.max(0, shots.findIndex((s) => progress < s.until));
  const shot = shots[shotIdx === -1 ? shots.length - 1 : shotIdx];
  const shotStart = shotIdx <= 0 ? 0 : shots[shotIdx - 1].until;
  const local = (progress - shotStart) / (shot.until - shotStart);
  const k = easeK(shot.ease, local);
  const d = scene.camera.distance;
  let off: [number, number, number];
  if (shot.off) {
    off = [lerp(shot.off[0][0], shot.off[1][0], k) * d,
           lerp(shot.off[0][1], shot.off[1][1], k),
           lerp(shot.off[0][2], shot.off[1][2], k) * d];
  } else {
    const az = (lerp(shot.az[0], shot.az[1], k) * Math.PI) / 180;
    const r = lerp(shot.r[0], shot.r[1], k) * d;
    off = [r * Math.sin(az), lerp(shot.h[0], shot.h[1], k), -r * Math.cos(az)];
  }
  // Subtle two-axis texture on chase/detail shots only, fading before cut.
  const shotDurSec = (shot.until - shotStart) * scene.durationSec;
  const fade = Math.min(1, Math.max(0, (shotDurSec - local * shotDurSec) / 0.3));
  const shakeAmp = (shotIdx === 0 || shotIdx === 3) ? 0.02 * fade : 0;
  const shakeX = Math.sin(t * 2 * Math.PI * 0.7) * shakeAmp;
  const shakeY = Math.sin(t * 2 * Math.PI * 1.1 + 1.3) * shakeAmp;
  const cam: [number, number, number] = [
    lead[0] + off[0] + shakeX, off[1] + shakeY, lead[2] + off[2]];
  const look: [number, number, number] = [
    lead[0] + shot.look[0], shot.look[1], lead[2] + shot.look[2]];
  const conf = LIGHTING[scene.lighting] ?? LIGHTING.day;
  return (
    <>
      {/* Fog colour is exactly the sky horizon colour. */}
      <fog attach="fog" args={[conf.horizon, conf.fogNear, conf.fogFar]} />
      <LightingRig preset={scene.lighting} lead={lead} />
      <Environment kind={scene.environment} seed={story.meta.seed} t={t} lead={lead} />
      {scene.actors.map((a, i) => (
        <Actor key={i} spec={a} t={t} progress={progress} durationSec={scene.durationSec}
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

// Kinetic captions: 2-3 word Roman Hinglish chunks timed across the measured
// voice window, one highlighted keyword per chunk, hook visible from 0.0 s.
const chunkWords = (words: string[]): string[][] => {
  // Chunk within sentences so a caption never crosses a full stop.
  const sentences: string[][] = [[]];
  for (const w of words) {
    sentences[sentences.length - 1].push(w);
    if (/[.!?]$/.test(w) || w.endsWith('...')) sentences.push([]);
  }
  const chunks: string[][] = [];
  for (const sentence of sentences) {
    let i = 0;
    while (i < sentence.length) {
      const remaining = sentence.length - i;
      const size = remaining <= 3 ? remaining : (chunks.length % 2 === 0 ? 3 : 2);
      chunks.push(sentence.slice(i, i + size));
      i += size;
    }
  }
  return chunks.filter((c) => c.length);
};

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
  const chunks = chunkWords(words);
  const t = localFrame / fps;
  const start = scene.voiceStartSec ?? 0.15;
  const end = scene.voiceEndSec ?? scene.durationSec - 0.5;
  const frac = Math.min(1, Math.max(0, (t - start) / Math.max(0.1, end - start)));
  // Chunk boundaries proportional to word count within the voice window.
  let acc = 0, active = chunks.length - 1;
  for (let i = 0; i < chunks.length; i++) {
    acc += chunks[i].length / words.length;
    if (frac < acc) { active = i; break; }
  }
  const shown = chunks[active] ?? [];
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 330}}>
      <div style={{fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: 800, fontSize: 64,
        lineHeight: 1.25, textAlign: 'center', color: '#fff', maxWidth: 920,
        backgroundColor: 'rgba(8,12,18,0.34)', borderRadius: 22, padding: '14px 30px',
        textShadow: '0 3px 6px rgba(0,0,0,0.9)'}}>
        {shown.map((w, i) => {
          const isKeyword = scene.captionKeywords.some(
            (k) => w.toLowerCase().replace(/[^a-z]/g, '').includes(k.toLowerCase()));
          return (
            <span key={i} style={{color: isKeyword ? '#ffd84d' : '#fff'}}>{w}{' '}</span>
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
              <ThreeCanvas width={story.meta.width} height={story.meta.height}
                shadows="percentage" dpr={1} gl={GL}
                camera={{position: [5, 2, -9], fov: 48}}>
                <Scene3D story={story} scene={scene} localFrame={local} />
              </ThreeCanvas>
            )}
            <Captions scene={scene} localFrame={local} fps={fps} />
          </AbsoluteFill>
        );
      })}
      <Audio src={staticFile(story.audio.narration)} />
      <Audio src={staticFile(story.audio.sfx)} volume={story.audio.sfxVolume} />
      <Audio src={staticFile(story.audio.music)} volume={story.audio.musicVolume} />
    </AbsoluteFill>
  );
};
