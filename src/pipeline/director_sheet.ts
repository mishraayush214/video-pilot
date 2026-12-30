import {join} from 'node:path';
import {ENGINE_VERSION, VideoBlueprintArtifact} from '../schemas/types.js';
import {writeJsonAtomic, writeTextAtomic} from '../state/cache.js';

export function renderDirectorSheet(bp: VideoBlueprintArtifact): string {
  const recHook = bp.hooks.hooks.find((h) => h.hook_id === bp.hooks.recommended_hook_id) ?? bp.hooks.hooks[0];
  const lines: string[] = [
    `# Director Sheet — ${bp.normalized_script.title}`,
    '',
    `- **Run ID:** \`${bp.run_id}\``,
    `- **Engine:** \`${ENGINE_VERSION}\``,
    `- **Preset:** \`${bp.preset.name}\` (${bp.preset.aspect_ratio}, ${bp.preset.fps} fps, ${bp.preset.format})`,
    `- **Genre / Tone / Language:** ${bp.normalized_script.genre} · ${bp.normalized_script.tone} · ${bp.normalized_script.language}`,
    `- **Duration:** ${bp.shotlist.total_duration_sec}s (${bp.shotlist.total_frames} frames) · **Narration WPM:** ${bp.narration.actual_wpm} (target ${bp.narration.target_wpm})`,
    `- **Validation Verdict:** **${bp.validation.verdict}** (${bp.validation.error_count} errors, ${bp.validation.warning_count} warnings)`,
    '',
    '## 1. Recommended Hook',
    `- **ID / Archetype:** \`${recHook.hook_id}\` (${recHook.archetype}) — **${recHook.total_score}/30**`,
    `- **Spoken Line (${recHook.estimated_duration_sec}s):** "${recHook.spoken_line}"`,
    `- **On-Screen Text:** **${recHook.on_screen_text}**`,
    `- **Opening Visual:** ${recHook.opening_visual_cue}`,
    `- **Audio Sting:** ${recHook.audio_sting}`,
    `- **Rationale:** ${bp.hooks.rationale}`,
    '',
    '## 2. Character Bible (Locked Identity Anchors)',
    ...bp.character_bible.characters.map((c) =>
      `- **${c.display_name}** (\`${c.character_id}\`, ${c.role}): ${c.age_range}, ${c.build}, ${c.facial_features}; hair: ${c.hair}; silhouette: ${c.signature_silhouette}; voice: ${c.voice_profile}`,
    ),
    '',
    '## 3. Narration Script (Spoken-Word + TTS Cues)',
    ...bp.narration.segments.map((s) =>
      `- **${s.segment_id}** (\`${s.beat_id}\`, ${s.duration_sec}s, energy ${s.energy}/5, ${s.pacing}): ${s.spoken_text}`,
    ),
    '',
    '## 4. Shotlist & Timing',
    '| Shot | Time | Frames | Framing & Motion | On-Screen | Audio Cue |',
    '| --- | --- | --- | --- | --- | --- |',
    ...bp.shotlist.shots.map((sh) =>
      `| \`${sh.shot_id}\` | ${sh.start_sec.toFixed(2)}–${sh.end_sec.toFixed(2)}s | ${sh.start_frame}–${sh.end_frame} | ${sh.camera_framing} — ${sh.camera_motion} | ${sh.on_screen_text ?? '—'} | ${sh.audio_cue} |`,
    ),
    '',
    '## 5. Ambient World Layers',
    ...bp.ambience.scenes.map((sc) =>
      `### ${sc.scene_id} — ${sc.setting}\n` +
      `- **FG:** ${sc.foreground.framing_props.join(', ')} (${sc.foreground.subtle_motion.join(', ')})\n` +
      `- **MG:** ${sc.midground.architectural_details.join(', ')} · Extras: ${sc.midground.background_extras.join(', ')}\n` +
      `- **BG:** ${sc.background.time_of_day}, ${sc.background.lighting_temp}, ${sc.background.atmospheric_haze}\n` +
      `- **Soundscape:** ${sc.soundscape.room_tone_bed} | Music duck ${sc.soundscape.music_ducking.duck_db} dB (${sc.soundscape.music_ducking.mood})`,
    ),
    '',
    '## 6. Quality Gate Checks',
    ...bp.validation.checks.map((c) => `- [${c.passed ? 'x' : ' '}] **${c.check_id}** (${c.severity}): ${c.message}`),
    '',
  ];
  return lines.join('\n');
}

export function writeFinalDeliverables(runDir: string, blueprint: VideoBlueprintArtifact): {blueprintPath: string; directorSheetPath: string} {
  const blueprintPath = join(runDir, 'video_blueprint.json');
  const directorSheetPath = join(runDir, 'director_sheet.md');
  writeJsonAtomic(blueprintPath, blueprint);
  writeTextAtomic(directorSheetPath, renderDirectorSheet(blueprint));
  return {blueprintPath, directorSheetPath};
}
