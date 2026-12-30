import {StylePreset} from '../schemas/types.js';

export const STYLE_PRESETS: Record<string, StylePreset> = {
  'short-form-viral': {
    name: 'short-form-viral',
    description: 'High-retention vertical Reels/Shorts (9:16) with punchy hooks, 140-160 WPM, and fast cuts.',
    format: 'short-form',
    aspect_ratio: '9:16',
    fps: 30,
    target_wpm_min: 140,
    target_wpm_max: 160,
    max_hook_duration_sec: 5.0,
    hook_cut_interval_min_sec: 2.0,
    hook_cut_interval_max_sec: 4.0,
    body_cut_interval_min_sec: 4.0,
    body_cut_interval_max_sec: 7.0,
    ambience_density: 'high',
    visual_style: 'cinematic stylized 2.5D with rim lighting, atmospheric haze, shallow foreground depth',
  },
  'mid-form-explainer': {
    name: 'mid-form-explainer',
    description: 'Atmospheric storytelling & explainer (16:9), measured 125-145 WPM, richer ambience and breathing room.',
    format: 'mid-form',
    aspect_ratio: '16:9',
    fps: 30,
    target_wpm_min: 125,
    target_wpm_max: 145,
    max_hook_duration_sec: 5.0,
    hook_cut_interval_min_sec: 2.0,
    hook_cut_interval_max_sec: 4.0,
    body_cut_interval_min_sec: 4.0,
    body_cut_interval_max_sec: 7.0,
    ambience_density: 'high',
    visual_style: 'painterly cinematic 2.5D documentary, volumetric golden/dawn light, layered parallax',
  },
  'cinematic-doc': {
    name: 'cinematic-doc',
    description: 'Moody narrative mini-doc (16:9), deliberate 125-140 WPM, textured soundscape and slow reveals.',
    format: 'mid-form',
    aspect_ratio: '16:9',
    fps: 24,
    target_wpm_min: 125,
    target_wpm_max: 140,
    max_hook_duration_sec: 5.0,
    hook_cut_interval_min_sec: 2.0,
    hook_cut_interval_max_sec: 4.0,
    body_cut_interval_min_sec: 4.0,
    body_cut_interval_max_sec: 7.0,
    ambience_density: 'high',
    visual_style: 'anamorphic 2.5D cinema, moody split-tone color grade, rain/haze particles',
  },
};

export function resolvePreset(name: string): StylePreset {
  const preset = STYLE_PRESETS[name];
  if (!preset) {
    throw new Error(`Unknown preset "${name}". Valid presets: ${Object.keys(STYLE_PRESETS).join(', ')}`);
  }
  return preset;
}
