import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Img, staticFile, useCurrentFrame, useVideoConfig, useDelayRender} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {PerspectiveCamera} from '@react-three/drei';
import {EffectComposer, Bloom, Vignette, HueSaturation,
  BrightnessContrast, ToneMapping, SMAA} from '@react-three/postprocessing';
import {ToneMappingMode} from 'postprocessing';
import * as THREE from 'three';
import {Story, SceneSpec, pathAt, easeInOut} from './types';
import {Environment, LightingRig, LIGHTING, Particles} from '../components/Environments';
import {Actor} from '../components/Actors';
import {Character} from '../components/Character';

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

// v6 shot table (research/VIRAL_REEL_RESEARCH.md sections 1/5/8/9):
// extreme-close front punch-in (hook, subject huge frame 1) -> wide reveal
// -> low side tracking -> wheel/bow detail -> low front power (twist
// 6.6 s) -> payoff front 3/4 rhyming shot 1 (loop seam). Hard cuts at
// 1.4/3.4/5.2/6.6/8.4 s; audio whooshes sit on the same cuts (audio.py).
// Look height raised (0.9-1.0) + closer radii shrink the empty bottom
// foreground v5 frames showed (~40% featureless ground/water/asphalt).
// v17: close shots aur paas (chehra bada) + look height upar taaki
// bottom plain band (snow/pavement ~35%) sikude, subject frame me
// neeche aaye caption ke paas.
// v18 look height wide/side shots me halka aur upar (1.20->1.27):
// bottom plain band sikude, subject top cut nahi (still verify).
const VEHICLE_10S: CamShot[] = [
  {until: 0.14, az: [145, 136], r: [8.3, 7.7], h: [0.66, 0.72], look: [-0.15, 1.66, 0.55], fov: 47, ease: 'out'}, // v25 nose kinaare se andar
  {until: 0.34, az: [-38, -30], r: [9.9, 8.7], h: [1.32, 1.14], look: [0, 1.72, 1.0], fov: 45, ease: 'inOut'},
  {until: 0.52, az: [78, 98], r: [9.7, 9.3], h: [0.86, 0.82], look: [0, 1.84, 0.1], fov: 47, ease: 'track'}, // v25 side poori jeep frame me, chehra head-scale se bada
  {until: 0.66, az: [0, 0], r: [0, 0], h: [0.95, 0.88], look: [0.15, 0.92, 0.95], fov: 46, ease: 'out',
    off: [[4.75, 1.00, 5.85], [4.45, 0.92, 5.45]]},
  {until: 0.84, az: [162, 152], r: [7.9, 7.5], h: [0.60, 0.66], look: [-0.15, 1.68, 0.45], fov: 47, ease: 'out'}, // v25
  {until: 1.01, az: [140, 136], r: [8.2, 7.9], h: [0.72, 0.72], look: [-0.1, 1.66, 0.55], fov: 47, ease: 'inOut'}, // v25
];

// v13 river table: ghat steps rise to a 1.75 m promenade at |x| 9.4, so
// wide/tracking cameras fly above it looking down across the steps
// (steps + diyas fill the bottom foreground instead of the dark bank
// void); hook/detail/twist stay low over the water.
const RIVER_10S: CamShot[] = [
  {until: 0.14, az: [145, 136], r: [7.3, 6.6], h: [0.80, 0.86], look: [0, 1.52, 0.4], fov: 46, ease: 'out'}, // v25 look aur upar: front pale paani band aur sikuda
  {until: 0.34, az: [-38, -30], r: [9.6, 8.7], h: [2.05, 1.88], look: [0, 1.44, 1.0], fov: 45, ease: 'inOut'},
  {until: 0.52, az: [75, 94], r: [6.8, 6.5], h: [1.95, 1.84], look: [0, 1.52, 0.3], fov: 44, ease: 'track'}, // v24 side paani band aur sikuda
  {until: 0.66, az: [0, 0], r: [0, 0], h: [1.30, 1.20], look: [0, 0.82, 0.6], fov: 46, ease: 'out',
    off: [[4.85, 1.30, 5.8], [4.6, 1.20, 5.45]]},
  {until: 0.84, az: [162, 152], r: [7.1, 6.6], h: [0.52, 0.56], look: [0, 1.54, 0.3], fov: 46, ease: 'out'}, // v25
  {until: 1.01, az: [140, 136], r: [7.1, 6.8], h: [0.88, 0.88], look: [0, 1.52, 0.4], fov: 46, ease: 'inOut'}, // v25
];

// v13 city table: twist shot (0.66-0.84) is a rear-three-quarter looking
// ahead past the car to the signal gantry, so the green lamps face the
// camera in frame while the caption says "signal hara" — from the old
// front shot the signal was geometrically out of frame (v12 fault).
// v15: shot 4/5 swapped vs v14. Caption "Phir signal hara..." runs
// 5.0-6.3 s (ASR chunk starts); v14 detail shot (5.2-6.6) put the
// signal behind the camera, green only appeared in the 6.6 s rear
// shot under the next caption — sync aadha. Now 5.2-6.6 is the rear
// signal shot (green lands 5.85 s inside the caption window) and
// 6.6-8.4 is low front power for "gaadi bhaag nikli!".
// v25 city nose-crop fix: portrait horiz FOV tang hai, gaadi lambi —
// front/side shots peeche (r +0.6-0.8), look nose (+z) ki taraf taaki
// poori gaadi frame kinaare ke andar rahe, fov -2 wala katauti hata.
const CITY_10S: CamShot[] = VEHICLE_10S.map((s, i) => {
  if (i === 3) return {until: 0.66, az: [18, 12], r: [8.9, 8.5], h: [1.66, 1.56],
     look: [0.2, 1.58, 2.2] as [number, number, number], fov: 45, ease: 'out' as const};
  if (i === 0) return {...s, r: [8.6, 8.0] as [number, number],
     look: [-0.1, 1.62, 0.50] as [number, number, number]};
  if (i === 2) return {...s, r: [9.7, 9.3] as [number, number],
     look: [0, 1.78, 0.15] as [number, number, number]};
  if (i === 4) return {...s, r: [8.2, 7.8] as [number, number],
     look: [-0.1, 1.64, 0.45] as [number, number, number]};
  if (i === 5) return {...s, r: [8.5, 8.2] as [number, number],
     look: [-0.05, 1.62, 0.50] as [number, number, number]};
  return {...s, fov: s.fov - 2};
});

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
          sprayColor={scene.environment === 'mountain' ? '#ffffff' : undefined}
          headlightBeams={scene.lighting === 'night' || scene.lighting === 'dusk' || scene.lighting === 'dawn'} />
      ))}
      {(scene.characters ?? []).map((c, i) => {
        const expr = c.expressions?.reduce<'neutral' | 'smile' | 'scared'>(
          (acc, e) => (t >= e.atSec ? e.expression : acc), 'neutral')
          ?? (t >= 6.6 ? 'smile'
            : scene.environment === 'mountain' && t >= 1.4 ? 'scared' : 'neutral');
        return (
          <Character key={i} config={c.config} animation={c.animation} t={t}
            expression={expr}
            mouthOpen={t > (scene.voiceStartSec ?? 0) && t < (scene.voiceEndSec ?? 8)
              ? 0.16 + 0.13 * Math.abs(Math.sin(t * 7.3)) : 0}
            position={c.followLead ? [lead[0] + c.followLead[0], lead[1] + c.followLead[1], lead[2] + c.followLead[2]] : (c.position ?? [0, 0, 0])}
            rotationY={c.rotationY ?? 0} scale={c.scale ?? 1} />
        );
      })}
      <Particles kind={scene.effects.particles} seed={story.meta.seed} t={t} />
      {/* v16 post chain (research/EFFECTS_PBR_GLOW_RESEARCH.md plan 1):
          HDR HalfFloat buffer, bloom threshold 1 so only emissive>1
          (diya/lamp/signal/headlight/windows) glows, snow/sky stay
          sharp. Renderer ACES does not apply into the composer target,
          so ToneMapping ACES runs here near-last; SMAA after it (LDR
          AA). multisampling 0: SMAA replaces MSAA on swangle.
          Grade is halka — ffmpeg finishing grade still runs in CI. */}
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.15}
          intensity={scene.effects.bloom} radius={0.55} />{/* v27 bloom radius kam: kinare soft nahi */}
        <HueSaturation saturation={0.09} />
        <BrightnessContrast contrast={0.075} />
        <Vignette offset={0.32} darkness={0.26} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA />
      </EffectComposer>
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
// voice window, one highlighted keyword per chunk, visible from frame 1.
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
  const start = scene.voiceStartSec ?? 0.05;
  const end = scene.voiceEndSec ?? scene.durationSec - 0.5;
  // v8: measured chunk starts (energy segmentation of the narration,
  // tools/caption-timing.py) when story data carries them; proportional
  // word-count timing drifted up to 0.25 s from the spoken twist line.
  let active = 0, chunkStart = start;
  if (scene.captionChunkStarts?.length === chunks.length) {
    for (let i = 0; i < chunks.length; i++) {
      if (t >= scene.captionChunkStarts[i]) { active = i; chunkStart = scene.captionChunkStarts[i]; }
    }
  } else {
    const frac = Math.min(1, Math.max(0, (t - start) / Math.max(0.1, end - start)));
    let acc = 0, chunkStartFrac = 0;
    active = chunks.length - 1;
    for (let i = 0; i < chunks.length; i++) {
      const prev = acc;
      acc += chunks[i].length / words.length;
      if (frac < acc) { active = i; chunkStartFrac = prev; break; }
    }
    chunkStart = start + chunkStartFrac * (end - start);
  }
  const shown = chunks[active] ?? [];
  // v16: last chunk used to sit stuck from voice end (~7-8 s) to 10 s
  // (v15 end-caption-repeat fault). Fade it out 0.5 s after the voice
  // window closes; payoff shot ends clean for the loop seam.
  const fadeOut = t > end + 0.5 ? Math.max(0, 1 - (t - end - 0.5) / 0.4) : 1;
  if (fadeOut <= 0) return null;
  // Pop-in: scale 1.18 -> 1.0 over the first 0.12 s of each chunk.
  const chunkAge = t - chunkStart;
  const pop = 1 + 0.18 * Math.max(0, 1 - chunkAge / 0.12);
  // Exactly one highlighted keyword per chunk (first match only).
  const kwIdx = shown.findIndex((w) => scene.captionKeywords.some(
    (k) => w.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase()));
  // Viral Reel caption bar: 76 px bold, lower-third safe zone (~70% height,
  // below hero subject and above bottom 20% social UI), crisp dark pill + accent keyword.
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: 1350}}>
      <div style={{
        fontFamily: "'Montserrat', 'Poppins', 'Arial Black', Arial, sans-serif",
        fontWeight: 900, fontSize: 74, lineHeight: 1.15, textAlign: 'center',
        color: '#ffffff', maxWidth: 940, letterSpacing: -0.5,
        transform: `scale(${pop})`, opacity: fadeOut,
        backgroundColor: 'rgba(10, 14, 22, 0.68)',
        border: '1.5px solid rgba(255, 255, 255, 0.14)',
        borderRadius: 22, padding: '12px 30px',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
        textShadow: '0 3px 8px rgba(0, 0, 0, 0.9)'}}>
        {shown.map((w, i) => (
          <span key={i} style={{color: i === kwIdx
            ? ['#ffd84d', '#4de3ff', '#ff7ad9', '#7dff6a'][active % 4] : '#ffffff'}}>{w}{' '}</span>
        ))}
      </div>
    </AbsoluteFill>
  );
};

// Frame-1 hook text: punchy upper-third badge for the first 2.5 s, pop-in, fade out 2.3-2.5 s.
const HookText: React.FC<{scene: SceneSpec; localFrame: number; fps: number}> =
({scene, localFrame, fps}) => {
  const t = localFrame / fps;
  if (!scene.hookText || t >= 2.5) return null;
  const pop = 1 + 0.22 * Math.max(0, 1 - t / 0.15);
  const opacity = t > 2.3 ? Math.max(0, (2.5 - t) / 0.2) : 1;
  return (
    <AbsoluteFill style={{justifyContent: 'flex-start', alignItems: 'center', paddingTop: 150}}>
      <div style={{
        fontFamily: "'Montserrat', 'Poppins', 'Arial Black', Arial, sans-serif",
        fontWeight: 900, fontSize: 76, lineHeight: 1.08, textAlign: 'center',
        color: '#ffffff', maxWidth: 920, textTransform: 'uppercase', letterSpacing: 0.5,
        transform: `scale(${pop})`, opacity,
        backgroundColor: 'rgba(10, 14, 22, 0.80)',
        border: '2px solid rgba(255, 216, 77, 0.72)',
        borderRadius: 20, padding: '14px 32px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.60)',
        textShadow: '0 4px 12px rgba(0, 0, 0, 0.9)'}}>
        {scene.hookText}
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
            <HookText scene={scene} localFrame={local} fps={fps} />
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
