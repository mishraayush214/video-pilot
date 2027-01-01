// Story data contract. A story is pure data: the engine renders any story
// that validates, with no code change between stories.
export type Vec3 = [number, number, number];
// Procedural character contract (v11, research/CHARACTER_V11.md). A story
// describes its people as data; src/components/Character.tsx builds and
// animates them, so no external character asset is needed per story.
export type CharacterAnimation =
  | 'idle' | 'walk' | 'steer' | 'row' | 'wave' | 'point' | 'scared';
export interface CharacterConfig {
  skin: string;
  hairStyle: 'short' | 'side-part' | 'wavy' | 'bun' | 'bald';
  hairColor: string;
  outfit: 'jacket' | 'kurta' | 'shirt';
  outfitColor: string;
  outfitAccent?: string;   // collar / hem / cuff / pocket trim
  innerColor?: string;     // shirt visible under an open jacket
  bottom: 'pant' | 'dhoti';
  bottomColor: string;
  headwear: 'none' | 'cap' | 'turban';
  headwearColor?: string;
  height?: number;         // overall scale, 1 = ~1.72 m (clamp 0.85-1.12)
  build?: number;          // width scale, 1 = average (clamp 0.82-1.25)
  beard?: boolean;
  moustache?: boolean;
  glasses?: boolean;
  shoeColor?: string;
}
export interface CharacterSpec {
  config: CharacterConfig;
  animation: CharacterAnimation;
  position?: Vec3;
  rotationY?: number;
  scale?: number;
  headScale?: number;
  expressions?: {atSec: number; expression: 'neutral' | 'smile' | 'scared'}[];
}
export interface ActorSpec {
  asset: string;
  path: Vec3[];
  animation: 'drive' | 'float' | 'static';
  scale: number;
  rotationY?: number;
  paint?: string;
  keepMap?: boolean; // keep source texture under paint tint (boat wood)
}
// Director layer (engine-v59): a scene may carry an explicit director
// shot plan (tools/director.py builds it from director.json, cuts timed
// to measured narration lines). When present it overrides the camera
// preset table; expression/animation follow the shot, not hard-coded t.
export interface DirectorShot {
  until: number;              // fraction of scene duration (cut point)
  label: string;              // director intent, for plan-vs-build audit
  lineIndex: number;          // narration line spoken during this shot
  expression: 'neutral' | 'smile' | 'scared';
  leadAnimation: CharacterAnimation;
  sideAnimation: CharacterAnimation;
  az: [number, number]; r: [number, number]; h: [number, number];
  look: [number, number, number]; fov: number;
  ease: 'out' | 'inOut' | 'track';
  off?: [[number, number, number], [number, number, number]];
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
  lighting: 'golden' | 'dawn' | 'day' | 'dusk' | 'night' | 'winter';
  camera: {preset: 'hero-arc' | 'river-drift' | 'city-tracking' | 'kashi-aerial' | 'kedarnath-drone'; distance: number};
  actors: ActorSpec[];
  characters?: (CharacterSpec & {followLead?: Vec3})[]; // offset from lead actor
  effects: {particles: 'snow' | 'dust' | null; fog: number; bloom: number};
  captionKeywords: string[];
  directorShots?: DirectorShot[]; // v59 director plan, overrides camera preset
  layers?: {
    file: string;
    depth: number;
    scale: number;
    label?: string;
    zoomFrom?: number;
    zoomTo?: number;
    panX?: [number, number];
    panY?: [number, number];
  }[];
}
export interface Story {
  meta: {id: string; title: string; language: string; fps: number; width: number; height: number; seed: number};
  voice: {engine: string; voice: string; speed?: number; exaggeration?: number; licence?: string};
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
