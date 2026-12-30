export interface JsonSchema {
  type?: 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null' | Array<'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null'>;
  required?: string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  enum?: readonly (string | number | boolean | null)[];
  minLength?: number;
  minItems?: number;
  maximum?: number;
  minimum?: number;
  additionalProperties?: boolean | JsonSchema;
}

export function validateSchema(value: unknown, schema: JsonSchema, path = '$'): string[] {
  const errors: string[] = [];

  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    const actual = value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
    const isInt = actual === 'number' && Number.isInteger(value);
    const matches = allowed.some((t) => t === actual || (t === 'integer' && isInt));
    if (!matches) {
      errors.push(`${path}: expected ${allowed.join('|')}, got ${actual}`);
      return errors;
    }
  }

  if (schema.enum !== undefined && !schema.enum.includes(value as string | number | boolean | null)) {
    errors.push(`${path}: value ${JSON.stringify(value)} not in enum ${JSON.stringify(schema.enum)}`);
    return errors;
  }

  if (typeof value === 'string' && schema.minLength !== undefined && value.length < schema.minLength) {
    errors.push(`${path}: string length ${value.length} < minLength ${schema.minLength}`);
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${path}: number ${value} < minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${path}: number ${value} > maximum ${schema.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${path}: array length ${value.length} < minItems ${schema.minItems}`);
    }
    if (schema.items) {
      for (let i = 0; i < value.length; i++) {
        errors.push(...validateSchema(value[i], schema.items, `${path}[${i}]`));
      }
    }
  }

  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const obj = value as Record<string, unknown>;
    if (schema.required) {
      for (const req of schema.required) {
        if (!(req in obj)) errors.push(`${path}.${req}: required property missing`);
      }
    }
    if (schema.properties) {
      for (const [k, propSchema] of Object.entries(schema.properties)) {
        if (k in obj) {
          errors.push(...validateSchema(obj[k], propSchema, `${path}.${k}`));
        }
      }
    }
    if (schema.additionalProperties === false && schema.properties) {
      for (const k of Object.keys(obj)) {
        if (!(k in schema.properties)) {
          errors.push(`${path}.${k}: unexpected additional property`);
        }
      }
    } else if (typeof schema.additionalProperties === 'object') {
      for (const [k, v] of Object.entries(obj)) {
        if (!schema.properties || !(k in schema.properties)) {
          errors.push(...validateSchema(v, schema.additionalProperties, `${path}.${k}`));
        }
      }
    }
  }

  return errors;
}

export const NORMALIZED_SCRIPT_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'title', 'cleaned_text', 'language', 'tone', 'genre', 'word_count', 'beats', 'character_mentions', 'setting_keywords'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    title: {type: 'string', minLength: 1},
    cleaned_text: {type: 'string', minLength: 1},
    language: {enum: ['hinglish', 'hindi', 'english']},
    tone: {type: 'string', minLength: 1},
    genre: {type: 'string', minLength: 1},
    word_count: {type: 'integer', minimum: 1},
    beats: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['beat_id', 'index', 'raw_text', 'summary', 'emotion', 'estimated_duration_sec', 'role'],
        properties: {
          beat_id: {type: 'string', minLength: 1},
          index: {type: 'integer', minimum: 0},
          raw_text: {type: 'string', minLength: 1},
          summary: {type: 'string', minLength: 1},
          emotion: {enum: ['curiosity', 'tension', 'awe', 'relief', 'urgency', 'warmth', 'wonder']},
          estimated_duration_sec: {type: 'number', minimum: 0.5},
          role: {enum: ['hook', 'setup', 'escalation', 'twist', 'payoff']},
        },
      },
    },
    character_mentions: {type: 'array', items: {type: 'string', minLength: 1}},
    setting_keywords: {type: 'array', items: {type: 'string', minLength: 1}},
  },
};

export const HOOKS_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'hooks', 'recommended_hook_id', 'rationale'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    recommended_hook_id: {type: 'string', minLength: 1},
    rationale: {type: 'string', minLength: 1},
    hooks: {
      type: 'array',
      minItems: 3,
      items: {
        type: 'object',
        required: [
          'hook_id', 'archetype', 'spoken_line', 'on_screen_text', 'opening_visual_cue',
          'audio_sting', 'estimated_duration_sec', 'stop_scroll_score', 'clarity_score',
          'script_alignment_score', 'total_score',
        ],
        properties: {
          hook_id: {type: 'string', minLength: 1},
          archetype: {enum: ['curiosity_gap', 'bold_contrarian', 'visual_pattern_interrupt', 'in_medias_res_stakes', 'relatable_tension']},
          spoken_line: {type: 'string', minLength: 1},
          on_screen_text: {type: 'string', minLength: 1},
          opening_visual_cue: {type: 'string', minLength: 1},
          audio_sting: {type: 'string', minLength: 1},
          estimated_duration_sec: {type: 'number', minimum: 0.5, maximum: 6},
          stop_scroll_score: {type: 'number', minimum: 1, maximum: 10},
          clarity_score: {type: 'number', minimum: 1, maximum: 10},
          script_alignment_score: {type: 'number', minimum: 1, maximum: 10},
          total_score: {type: 'number', minimum: 3, maximum: 30},
        },
      },
    },
  },
};

export const NARRATION_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'preset', 'target_wpm', 'actual_wpm', 'total_words', 'total_duration_sec', 'segments'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    preset: {type: 'string', minLength: 1},
    target_wpm: {type: 'number', minimum: 80},
    actual_wpm: {type: 'number', minimum: 60},
    total_words: {type: 'integer', minimum: 1},
    total_duration_sec: {type: 'number', minimum: 1},
    segments: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['segment_id', 'beat_id', 'is_hook', 'spoken_text', 'clean_word_count', 'tone', 'energy', 'pacing', 'pronunciation_hints', 'duration_sec'],
        properties: {
          segment_id: {type: 'string', minLength: 1},
          beat_id: {type: 'string', minLength: 1},
          is_hook: {type: 'boolean'},
          spoken_text: {type: 'string', minLength: 1},
          clean_word_count: {type: 'integer', minimum: 1},
          tone: {type: 'string', minLength: 1},
          energy: {type: 'integer', minimum: 1, maximum: 5},
          pacing: {enum: ['fast', 'medium', 'measured']},
          pronunciation_hints: {type: 'object', additionalProperties: {type: 'string'}},
          duration_sec: {type: 'number', minimum: 0.5},
        },
      },
    },
  },
};

export const CHARACTER_BIBLE_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'characters', 'variations'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    characters: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: [
          'character_id', 'display_name', 'role', 'age_range', 'build', 'facial_features',
          'hair', 'signature_silhouette', 'voice_profile', 'identity_prompt_fragment',
        ],
        properties: {
          character_id: {type: 'string', minLength: 1},
          display_name: {type: 'string', minLength: 1},
          role: {enum: ['lead', 'supporting', 'background']},
          age_range: {type: 'string', minLength: 1},
          build: {type: 'string', minLength: 1},
          facial_features: {type: 'string', minLength: 1},
          hair: {type: 'string', minLength: 1},
          signature_silhouette: {type: 'string', minLength: 1},
          voice_profile: {type: 'string', minLength: 1},
          identity_prompt_fragment: {type: 'string', minLength: 1},
        },
      },
    },
    variations: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: [
          'character_id', 'beat_id', 'wardrobe_variant', 'expression', 'posture',
          'action_verb', 'lighting_interaction', 'continuity_notes', 'variation_prompt_fragment',
        ],
        properties: {
          character_id: {type: 'string', minLength: 1},
          beat_id: {type: 'string', minLength: 1},
          wardrobe_variant: {type: 'string', minLength: 1},
          expression: {type: 'string', minLength: 1},
          posture: {type: 'string', minLength: 1},
          action_verb: {type: 'string', minLength: 1},
          lighting_interaction: {type: 'string', minLength: 1},
          continuity_notes: {type: 'string', minLength: 1},
          variation_prompt_fragment: {type: 'string', minLength: 1},
        },
      },
    },
  },
};

export const AMBIENCE_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'scenes'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    scenes: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['scene_id', 'beat_id', 'setting', 'foreground', 'midground', 'background', 'soundscape', 'environment_prompt_fragment'],
        properties: {
          scene_id: {type: 'string', minLength: 1},
          beat_id: {type: 'string', minLength: 1},
          setting: {type: 'string', minLength: 1},
          foreground: {
            type: 'object',
            required: ['framing_props', 'depth_of_field', 'subtle_motion'],
            properties: {
              framing_props: {type: 'array', minItems: 1, items: {type: 'string'}},
              depth_of_field: {type: 'string', minLength: 1},
              subtle_motion: {type: 'array', minItems: 1, items: {type: 'string'}},
            },
          },
          midground: {
            type: 'object',
            required: ['secondary_props', 'architectural_details', 'era_textures', 'background_extras'],
            properties: {
              secondary_props: {type: 'array', minItems: 1, items: {type: 'string'}},
              architectural_details: {type: 'array', minItems: 1, items: {type: 'string'}},
              era_textures: {type: 'array', minItems: 1, items: {type: 'string'}},
              background_extras: {type: 'array', minItems: 1, items: {type: 'string'}},
            },
          },
          background: {
            type: 'object',
            required: ['lighting_temp', 'time_of_day', 'weather', 'sky_horizon', 'atmospheric_haze'],
            properties: {
              lighting_temp: {type: 'string', minLength: 1},
              time_of_day: {type: 'string', minLength: 1},
              weather: {type: 'string', minLength: 1},
              sky_horizon: {type: 'string', minLength: 1},
              atmospheric_haze: {type: 'string', minLength: 1},
            },
          },
          soundscape: {
            type: 'object',
            required: ['room_tone_bed', 'foley_cues', 'music_ducking'],
            properties: {
              room_tone_bed: {type: 'string', minLength: 1},
              foley_cues: {
                type: 'array',
                minItems: 1,
                items: {
                  type: 'object',
                  required: ['at_offset_sec', 'sound', 'intensity_db'],
                  properties: {
                    at_offset_sec: {type: 'number', minimum: 0},
                    sound: {type: 'string', minLength: 1},
                    intensity_db: {type: 'number', maximum: 0},
                  },
                },
              },
              music_ducking: {
                type: 'object',
                required: ['duck_db', 'attack_ms', 'release_ms', 'mood'],
                properties: {
                  duck_db: {type: 'number', maximum: 0},
                  attack_ms: {type: 'number', minimum: 10},
                  release_ms: {type: 'number', minimum: 50},
                  mood: {type: 'string', minLength: 1},
                },
              },
            },
          },
          environment_prompt_fragment: {type: 'string', minLength: 1},
        },
      },
    },
  },
};

export const SHOTLIST_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'fps', 'aspect_ratio', 'total_duration_sec', 'total_frames', 'narration_duration_sec', 'duration_delta_pct', 'shots'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    fps: {type: 'integer', minimum: 24},
    aspect_ratio: {enum: ['9:16', '16:9']},
    total_duration_sec: {type: 'number', minimum: 1},
    total_frames: {type: 'integer', minimum: 1},
    narration_duration_sec: {type: 'number', minimum: 1},
    duration_delta_pct: {type: 'number', minimum: 0},
    shots: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: [
          'shot_id', 'index', 'beat_id', 'scene_id', 'section', 'start_sec', 'end_sec',
          'duration_sec', 'start_frame', 'end_frame', 'camera_framing', 'camera_motion',
          'visual_action', 'on_screen_text', 'narration_excerpt', 'character_ids', 'audio_cue', 'prompt_fragment',
        ],
        properties: {
          shot_id: {type: 'string', minLength: 1},
          index: {type: 'integer', minimum: 0},
          beat_id: {type: 'string', minLength: 1},
          scene_id: {type: 'string', minLength: 1},
          section: {enum: ['hook', 'body']},
          start_sec: {type: 'number', minimum: 0},
          end_sec: {type: 'number', minimum: 0.1},
          duration_sec: {type: 'number', minimum: 0.5},
          start_frame: {type: 'integer', minimum: 0},
          end_frame: {type: 'integer', minimum: 1},
          camera_framing: {type: 'string', minLength: 1},
          camera_motion: {type: 'string', minLength: 1},
          visual_action: {type: 'string', minLength: 1},
          on_screen_text: {type: ['string', 'null']},
          narration_excerpt: {type: 'string', minLength: 1},
          character_ids: {type: 'array', items: {type: 'string'}},
          audio_cue: {type: 'string', minLength: 1},
          prompt_fragment: {type: 'string', minLength: 1},
        },
      },
    },
  },
};

export const VALIDATION_REPORT_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'verdict', 'checks', 'error_count', 'warning_count', 'metrics'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    verdict: {enum: ['PASS', 'FAIL']},
    error_count: {type: 'integer', minimum: 0},
    warning_count: {type: 'integer', minimum: 0},
    checks: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['check_id', 'passed', 'severity', 'message'],
        properties: {
          check_id: {type: 'string', minLength: 1},
          passed: {type: 'boolean'},
          severity: {enum: ['error', 'warning']},
          message: {type: 'string', minLength: 1},
        },
      },
    },
    metrics: {
      type: 'object',
      required: ['hook_duration_sec', 'narration_wpm', 'duration_delta_pct', 'shot_count', 'character_count', 'scene_count', 'recommended_hook_score'],
      properties: {
        hook_duration_sec: {type: 'number', minimum: 0},
        narration_wpm: {type: 'number', minimum: 0},
        duration_delta_pct: {type: 'number', minimum: 0},
        shot_count: {type: 'integer', minimum: 0},
        character_count: {type: 'integer', minimum: 0},
        scene_count: {type: 'integer', minimum: 0},
        recommended_hook_score: {type: 'number', minimum: 0},
      },
    },
  },
};

export const MANIFEST_SCHEMA: JsonSchema = {
  type: 'object',
  required: ['schema_version', 'run_id', 'engine_version', 'preset', 'script_hash', 'created_at', 'updated_at', 'stages', 'totals'],
  properties: {
    schema_version: {enum: ['1.0']},
    run_id: {type: 'string', minLength: 8},
    engine_version: {type: 'string', minLength: 1},
    preset: {type: 'string', minLength: 1},
    script_hash: {type: 'string', minLength: 8},
    created_at: {type: 'string', minLength: 1},
    updated_at: {type: 'string', minLength: 1},
    stages: {type: 'object'},
    totals: {
      type: 'object',
      required: ['recomputed_stages', 'cache_hits', 'duration_ms', 'tokens_in', 'tokens_out', 'cost_usd'],
      properties: {
        recomputed_stages: {type: 'integer', minimum: 0},
        cache_hits: {type: 'integer', minimum: 0},
        duration_ms: {type: 'number', minimum: 0},
        tokens_in: {type: 'integer', minimum: 0},
        tokens_out: {type: 'integer', minimum: 0},
        cost_usd: {type: 'number', minimum: 0},
      },
    },
  },
};

export const STAGE_SCHEMAS: Record<string, JsonSchema> = {
  '01_ingest': NORMALIZED_SCRIPT_SCHEMA,
  '02_hooks': HOOKS_SCHEMA,
  '03_narration': NARRATION_SCHEMA,
  '04_characters': CHARACTER_BIBLE_SCHEMA,
  '05_ambience': AMBIENCE_SCHEMA,
  '06_shotlist': SHOTLIST_SCHEMA,
  '07_validate': VALIDATION_REPORT_SCHEMA,
};
