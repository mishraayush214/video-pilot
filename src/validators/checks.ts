import {
  AMBIENCE_SCHEMA,
  CHARACTER_BIBLE_SCHEMA,
  HOOKS_SCHEMA,
  NARRATION_SCHEMA,
  NORMALIZED_SCRIPT_SCHEMA,
  SHOTLIST_SCHEMA,
  validateSchema,
} from '../schemas/schemas.js';
import {
  AmbienceArtifact,
  CharacterBibleArtifact,
  HooksArtifact,
  Manifest,
  NarrationArtifact,
  NormalizedScriptArtifact,
  STAGE_ORDER,
  ShotlistArtifact,
  StylePreset,
  ValidationCheckResult,
  ValidationReportArtifact,
} from '../schemas/types.js';

export function runDeterministicChecks(params: {
  runId: string;
  preset: StylePreset;
  script: NormalizedScriptArtifact;
  hooks: HooksArtifact;
  narration: NarrationArtifact;
  characters: CharacterBibleArtifact;
  ambience: AmbienceArtifact;
  shotlist: ShotlistArtifact;
}): ValidationReportArtifact {
  const {runId, preset, script, hooks, narration, characters, ambience, shotlist} = params;
  const checks: ValidationCheckResult[] = [];

  // 1. JSON Schema validation on every upstream artifact.
  const schemaPairs: Array<[string, unknown, typeof NORMALIZED_SCRIPT_SCHEMA]> = [
    ['normalized_script.json', script, NORMALIZED_SCRIPT_SCHEMA],
    ['hooks.json', hooks, HOOKS_SCHEMA],
    ['narration.json', narration, NARRATION_SCHEMA],
    ['character_bible.json', characters, CHARACTER_BIBLE_SCHEMA],
    ['ambience.json', ambience, AMBIENCE_SCHEMA],
    ['shotlist.json', shotlist, SHOTLIST_SCHEMA],
  ];
  const schemaErrors: string[] = [];
  for (const [label, data, schema] of schemaPairs) {
    for (const err of validateSchema(data, schema)) {
      schemaErrors.push(`${label}: ${err}`);
    }
  }
  checks.push({
    check_id: 'schema_validation',
    passed: schemaErrors.length === 0,
    severity: 'error',
    message: schemaErrors.length === 0 ? 'All 6 upstream artifacts passed strict JSON Schema validation' : schemaErrors.join('; '),
    details: {error_count: schemaErrors.length},
  });

  // 2. Missing character / scene / beat reference check.
  const beatIds = new Set(script.beats.map((b) => b.beat_id));
  const charIds = new Set(characters.characters.map((c) => c.character_id));
  const sceneIds = new Set(ambience.scenes.map((s) => s.scene_id));
  const missingRefs: string[] = [];
  for (const v of characters.variations) {
    if (!charIds.has(v.character_id)) missingRefs.push(`character_variation->missing character ${v.character_id}`);
    if (!beatIds.has(v.beat_id)) missingRefs.push(`character_variation->missing beat ${v.beat_id}`);
  }
  for (const sh of shotlist.shots) {
    if (!beatIds.has(sh.beat_id)) missingRefs.push(`${sh.shot_id}->missing beat ${sh.beat_id}`);
    if (!sceneIds.has(sh.scene_id)) missingRefs.push(`${sh.shot_id}->missing scene ${sh.scene_id}`);
    for (const cid of sh.character_ids) {
      if (!charIds.has(cid)) missingRefs.push(`${sh.shot_id}->missing character ${cid}`);
    }
  }
  checks.push({
    check_id: 'reference_integrity',
    passed: missingRefs.length === 0,
    severity: 'error',
    message: missingRefs.length === 0 ? 'Zero missing beat, scene, or character references' : missingRefs.join('; '),
  });

  // 3. Hook length check (<= 5s spoken) & on-screen text <= 6 words.
  const recHook = hooks.hooks.find((h) => h.hook_id === hooks.recommended_hook_id);
  const hookWords = recHook ? recHook.on_screen_text.trim().split(/\s+/).filter(Boolean).length : 99;
  const hookDur = recHook?.estimated_duration_sec ?? 99;
  checks.push({
    check_id: 'hook_length_gate',
    passed: Boolean(recHook && hookDur <= preset.max_hook_duration_sec && hookWords <= 6),
    severity: 'error',
    message: recHook
      ? `Recommended hook ${recHook.hook_id}: ${hookDur}s spoken (max ${preset.max_hook_duration_sec}s), ${hookWords} on-screen words (max 6)`
      : `Recommended hook ${hooks.recommended_hook_id} not found`,
  });

  // 4. Narration WPM and total duration alignment (±5%).
  const wpmOk = narration.actual_wpm >= preset.target_wpm_min - 25 && narration.actual_wpm <= preset.target_wpm_max + 25;
  checks.push({
    check_id: 'narration_wpm_band',
    passed: wpmOk,
    severity: 'warning',
    message: `Narration WPM ${narration.actual_wpm} (target ${preset.target_wpm_min}-${preset.target_wpm_max} WPM including pauses)`,
  });

  const deltaOk = shotlist.duration_delta_pct <= 5.0;
  checks.push({
    check_id: 'duration_alignment',
    passed: deltaOk,
    severity: 'error',
    message: `Shotlist ${shotlist.total_duration_sec}s vs narration ${narration.total_duration_sec}s (delta ${shotlist.duration_delta_pct}%, max 5.0%)`,
  });

  // 5. Duplicate-shot and static-frame monotony check.
  const duplicateShots: string[] = [];
  const staticShots: string[] = [];
  for (let i = 0; i < shotlist.shots.length; i++) {
    const sh = shotlist.shots[i];
    if (!sh.camera_motion || /static|freeze/i.test(sh.camera_motion)) {
      staticShots.push(sh.shot_id);
    }
    if (i > 0) {
      const prev = shotlist.shots[i - 1];
      if (prev.camera_framing === sh.camera_framing && prev.visual_action === sh.visual_action) {
        duplicateShots.push(`${prev.shot_id}=${sh.shot_id}`);
      }
    }
  }
  checks.push({
    check_id: 'no_duplicate_or_static_shots',
    passed: duplicateShots.length === 0 && staticShots.length === 0,
    severity: 'error',
    message: duplicateShots.length === 0 && staticShots.length === 0
      ? `All ${shotlist.shots.length} shots have distinct framing/action and active motion`
      : `Duplicates: [${duplicateShots.join(', ')}], Static: [${staticShots.join(', ')}]`,
  });

  const errorCount = checks.filter((c) => !c.passed && c.severity === 'error').length;
  const warningCount = checks.filter((c) => !c.passed && c.severity === 'warning').length;

  return {
    schema_version: '1.0',
    run_id: runId,
    verdict: errorCount === 0 ? 'PASS' : 'FAIL',
    checks,
    error_count: errorCount,
    warning_count: warningCount,
    metrics: {
      hook_duration_sec: hookDur,
      narration_wpm: narration.actual_wpm,
      duration_delta_pct: shotlist.duration_delta_pct,
      shot_count: shotlist.shots.length,
      character_count: characters.characters.length,
      scene_count: ambience.scenes.length,
      recommended_hook_score: recHook?.total_score ?? 0,
    },
  };
}

export function assertIdempotentManifest(first: Manifest, second: Manifest): {passed: boolean; message: string} {
  if (second.totals.recomputed_stages !== 0) {
    return {
      passed: false,
      message: `Idempotency failed: expected 0 recomputed stages on rerun, got ${second.totals.recomputed_stages}`,
    };
  }
  if (second.totals.cache_hits !== STAGE_ORDER.length) {
    return {
      passed: false,
      message: `Idempotency failed: expected ${STAGE_ORDER.length} cache hits on rerun, got ${second.totals.cache_hits}`,
    };
  }
  for (const stage of STAGE_ORDER) {
    const h1 = first.stages[stage].output_hash;
    const h2 = second.stages[stage].output_hash;
    if (!h1 || h1 !== h2) {
      return {
        passed: false,
        message: `Output hash mismatch on ${stage}: first=${h1}, second=${h2}`,
      };
    }
  }
  return {
    passed: true,
    message: `Idempotency PASS: 0/${STAGE_ORDER.length} stages recomputed, 100% cache hit, identical output hashes`,
  };
}
