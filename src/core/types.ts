export type Vec3 = [number, number, number];
export interface ActorSpec {asset: string; fallback?: string; start: Vec3; path: Vec3[]; animation: string; scale: number}
export interface SceneSpec {
  id: string; durationSec: number; narration: string;
  environment: 'snow-mountains' | 'river-dawn' | 'room' | 'street-night';
  hdri: string; lighting: 'golden' | 'dawn' | 'day' | 'night' | 'indoor';
  camera: {type: string; from: Vec3; to: Vec3; lookAt: Vec3; lens: number};
  actors: ActorSpec[];
  effects: {particles: string | null; reflection: string | null; fog: number; motionBlur: boolean; grade: string; ao: boolean; bloom: number};
  captionKeywords: string[];
  sfx: {id: string; atSec: number; gainDb: number}[];
}
export interface Story {
  meta: {id: string; title: string; language: string; fps: number; width: number; height: number; seed: number};
  voice: {engine: string; voice: string; speed: number; overrideFile: string | null};
  music: {preset: string | null; duckDb: number};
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
