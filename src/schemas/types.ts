export type StageName =
  | '01_ingest'
  | '02_hooks'
  | '03_narration'
  | '04_characters'
  | '05_ambience'
  | '06_shotlist'
  | '07_validate';

export const STAGE_ORDER: readonly StageName[] = [
  '01_ingest',
  '02_hooks',
  '03_narration',
  '04_characters',
  '05_ambience',
  '06_shotlist',
  '07_validate',
] as const;

export const ENGINE_VERSION = '2.0.0-pilot';

export type StageStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface StylePreset {
  name: string;
  description: string;
  format: 'short-form' | 'mid-form';
  aspect_ratio: '9:16' | '16:9';
  fps: number;
  target_wpm_min: number;
  target_wpm_max: number;
  max_hook_duration_sec: number;
  hook_cut_interval_min_sec: number;
  hook_cut_interval_max_sec: number;
  body_cut_interval_min_sec: number;
  body_cut_interval_max_sec: number;
  ambience_density: 'high' | 'medium';
  visual_style: string;
}

// 01_ingest
export interface NarrativeBeat {
  beat_id: string;
  index: number;
  raw_text: string;
  summary: string;
  emotion: 'curiosity' | 'tension' | 'awe' | 'relief' | 'urgency' | 'warmth' | 'wonder';
  estimated_duration_sec: number;
  role: 'hook' | 'setup' | 'escalation' | 'twist' | 'payoff';
}

export interface NormalizedScriptArtifact {
  schema_version: '1.0';
  run_id: string;
  title: string;
  cleaned_text: string;
  language: 'hinglish' | 'hindi' | 'english';
  tone: string;
  genre: string;
  word_count: number;
  beats: NarrativeBeat[];
  character_mentions: string[];
  setting_keywords: string[];
}

// 02_hooks
export type HookArchetype =
  | 'curiosity_gap'
  | 'bold_contrarian'
  | 'visual_pattern_interrupt'
  | 'in_medias_res_stakes'
  | 'relatable_tension';

export interface HookCandidate {
  hook_id: string;
  archetype: HookArchetype;
  spoken_line: string;
  on_screen_text: string;
  opening_visual_cue: string;
  audio_sting: string;
  estimated_duration_sec: number;
  stop_scroll_score: number;
  clarity_score: number;
  script_alignment_score: number;
  total_score: number;
}

export interface HooksArtifact {
  schema_version: '1.0';
  run_id: string;
  hooks: HookCandidate[];
  recommended_hook_id: string;
  rationale: string;
}

// 03_narration
export interface NarrationSegment {
  segment_id: string;
  beat_id: string;
  is_hook: boolean;
  spoken_text: string;
  clean_word_count: number;
  tone: string;
  energy: number; // 1-5
  pacing: 'fast' | 'medium' | 'measured';
  pronunciation_hints: Record<string, string>;
  duration_sec: number;
}

export interface NarrationArtifact {
  schema_version: '1.0';
  run_id: string;
  preset: string;
  target_wpm: number;
  actual_wpm: number;
  total_words: number;
  total_duration_sec: number;
  segments: NarrationSegment[];
}

// 04_characters
export interface CharacterAnchor {
  character_id: string;
  display_name: string;
  role: 'lead' | 'supporting' | 'background';
  age_range: string;
  build: string;
  facial_features: string;
  hair: string;
  signature_silhouette: string;
  voice_profile: string;
  identity_prompt_fragment: string;
}

export interface CharacterBeatVariation {
  character_id: string;
  beat_id: string;
  wardrobe_variant: string;
  expression: string;
  posture: string;
  action_verb: string;
  lighting_interaction: string;
  continuity_notes: string;
  variation_prompt_fragment: string;
}

export interface CharacterBibleArtifact {
  schema_version: '1.0';
  run_id: string;
  characters: CharacterAnchor[];
  variations: CharacterBeatVariation[];
}

// 05_ambience
export interface FoleyCue {
  at_offset_sec: number;
  sound: string;
  intensity_db: number;
}

export interface SceneAmbience {
  scene_id: string;
  beat_id: string;
  setting: string;
  foreground: {
    framing_props: string[];
    depth_of_field: string;
    subtle_motion: string[];
  };
  midground: {
    secondary_props: string[];
    architectural_details: string[];
    era_textures: string[];
    background_extras: string[];
  };
  background: {
    lighting_temp: string;
    time_of_day: string;
    weather: string;
    sky_horizon: string;
    atmospheric_haze: string;
  };
  soundscape: {
    room_tone_bed: string;
    foley_cues: FoleyCue[];
    music_ducking: {
      duck_db: number;
      attack_ms: number;
      release_ms: number;
      mood: string;
    };
  };
  environment_prompt_fragment: string;
}

export interface AmbienceArtifact {
  schema_version: '1.0';
  run_id: string;
  scenes: SceneAmbience[];
}

// 06_shotlist
export interface ShotSpec {
  shot_id: string;
  index: number;
  beat_id: string;
  scene_id: string;
  section: 'hook' | 'body';
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  start_frame: number;
  end_frame: number;
  camera_framing: string;
  camera_motion: string;
  visual_action: string;
  on_screen_text: string | null;
  narration_excerpt: string;
  character_ids: string[];
  audio_cue: string;
  prompt_fragment: string;
}

export interface ShotlistArtifact {
  schema_version: '1.0';
  run_id: string;
  fps: number;
  aspect_ratio: '9:16' | '16:9';
  total_duration_sec: number;
  total_frames: number;
  narration_duration_sec: number;
  duration_delta_pct: number;
  shots: ShotSpec[];
}

// 07_validate
export interface ValidationCheckResult {
  check_id: string;
  passed: boolean;
  severity: 'error' | 'warning';
  message: string;
  details?: Record<string, unknown>;
}

export interface ValidationReportArtifact {
  schema_version: '1.0';
  run_id: string;
  verdict: 'PASS' | 'FAIL';
  checks: ValidationCheckResult[];
  error_count: number;
  warning_count: number;
  metrics: {
    hook_duration_sec: number;
    narration_wpm: number;
    duration_delta_pct: number;
    shot_count: number;
    character_count: number;
    scene_count: number;
    recommended_hook_score: number;
  };
}

// Final combined blueprint
export interface VideoBlueprintArtifact {
  schema_version: '1.0';
  run_id: string;
  engine_version: string;
  preset: StylePreset;
  normalized_script: NormalizedScriptArtifact;
  hooks: HooksArtifact;
  narration: NarrationArtifact;
  character_bible: CharacterBibleArtifact;
  ambience: AmbienceArtifact;
  shotlist: ShotlistArtifact;
  validation: ValidationReportArtifact;
}

// State / manifest
export interface StageManifestEntry {
  stage: StageName;
  stage_key: string;
  status: StageStatus;
  artifact_file: string;
  input_hash: string;
  output_hash: string | null;
  started_at: string | null;
  completed_at: string | null;
  duration_ms: number;
  cache_hit: boolean;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  error: string | null;
  validation_passed: boolean | null;
}

export interface Manifest {
  schema_version: '1.0';
  run_id: string;
  engine_version: string;
  preset: string;
  script_hash: string;
  created_at: string;
  updated_at: string;
  stages: Record<StageName, StageManifestEntry>;
  totals: {
    recomputed_stages: number;
    cache_hits: number;
    duration_ms: number;
    tokens_in: number;
    tokens_out: number;
    cost_usd: number;
  };
}

export interface PipelineEvent {
  ts: string;
  run_id: string;
  stage: StageName | 'pipeline';
  stage_key: string;
  cache_hit: boolean;
  duration_ms: number;
  status: StageStatus | 'SELF_TEST_PASS' | 'SELF_TEST_FAIL';
  message?: string;
}

// Provider Adapters
export interface LlmResponse {
  text: string;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
}

export interface TtsEstimate {
  duration_sec: number;
  provider: string;
  voice_id: string;
  mock: boolean;
}

export interface MediaPromptAsset {
  shot_id: string;
  prompt: string;
  provider: string;
  mock: boolean;
  artifact_ref: string;
}

export interface ProviderAdapters {
  llm: {
    name: string;
    generateStructured: <T>(task: string, input: unknown, build: () => T) => Promise<{data: T; meta: Omit<LlmResponse, 'text'>}>;
  };
  tts: {
    name: string;
    estimateDuration: (text: string, wpm: number, voiceId: string) => Promise<TtsEstimate>;
  };
  media: {
    name: string;
    prepareShotPrompt: (shotId: string, prompt: string) => Promise<MediaPromptAsset>;
  };
}
