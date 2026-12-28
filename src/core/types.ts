// Story data contract. A story is pure data: the engine renders any story
// that validates, with no code change between stories.
export type Vec3 = [number, number, number];
export interface ActorSpec {
  asset: string;
  path: Vec3[];
  animation: 'drive' | 'float' | 'static';
  scale: number;
  rotationY?: number;
  paint?: string;
  keepMap?: boolean; // keep source texture under paint tint (boat wood)
}
export interface SceneSpec {
  id: string;
  durationSec: number;
  narration: string;        // Roman Hinglish, captions only
  narrationTts: string;     // Devanagari, Kokoro input only (never Roman)
  hookText: string;         // big upper-third hook, frame 1 to 2.5 s (v6)
  voiceStartSec?: number;   // measured narration window, caption sync
  voiceEndSec?: number;
  captionChunkStarts?: number[]; // measured chunk starts (tools/caption-timing.py, v8)
  renderer: '3d' | 'depth-image';
  environment: 'mountain' | 'river' | 'city';
  lighting: 'golden' | 'dawn' | 'day' | 'dusk' | 'night';
  camera: {preset: 'hero-arc' | 'river-drift' | 'city-tracking'; distance: number};
  actors: ActorSpec[];
  effects: {particles: 'snow' | 'dust' | null; fog: number; bloom: number};
  captionKeywords: string[];
  layers?: {file: string; depth: number; scale: number}[];
}
export interface Story {
  meta: {id: string; title: string; language: string; fps: number; width: number; height: number; seed: number};
  voice: {engine: string; voice: string; speed: number};
  audio: {narration: string; sfx: string; music: string; sfxVolume: number; musicVolume: number};
  scenes: SceneSpec[];
  facts: {claim: string; source: string}[];
}
export const seeded = (seed: number, i: number) => {
  const x = Math.sin((seed + i) * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
export const lerp3 = (a: Vec3, b: Vec3, k: number): Vec3 =>
  [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const pathAt = (path: Vec3[], k: number): Vec3 => {
  if (path.length < 2) return path[0] ?? [0, 0, 0];
  const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
  const local = k * (path.length - 1) - seg;
  return lerp3(path[seg], path[seg + 1], local);
};
export const easeInOut = (x: number) => x * x * (3 - 2 * x);
