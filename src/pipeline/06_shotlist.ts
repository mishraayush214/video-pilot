import {
  AmbienceArtifact,
  CharacterBibleArtifact,
  HooksArtifact,
  NarrationArtifact,
  ProviderAdapters,
  ShotSpec,
  ShotlistArtifact,
  StylePreset,
} from '../schemas/types.js';

const HOOK_FRAMINGS = [
  {framing: 'Extreme Close-Up (ECU)', motion: 'fast push-in toward eyes/subject'},
  {framing: 'Low-Angle Tight 3/4', motion: 'whip-pan settle with parallax drift'},
];

const BODY_FRAMINGS = [
  {framing: 'Wide Establishing Shot', motion: 'slow lateral tracking drift'},
  {framing: 'Medium Tracking Shot', motion: 'smooth gimbal follow alongside hero'},
  {framing: 'Over-the-Shoulder Detail', motion: 'subtle rack focus push'},
  {framing: 'Close-Up Reaction', motion: 'gentle handheld micro-push'},
  {framing: 'Low Power 3/4', motion: 'steady arc orbit around subject'},
  {framing: 'Insert Macro Detail', motion: 'slow dolly slide across texture'},
];

function splitDurations(total: number, minCut: number, maxCut: number): number[] {
  if (total <= maxCut) return [Number(total.toFixed(2))];
  const target = (minCut + maxCut) / 2;
  let count = Math.max(2, Math.round(total / target));
  while (total / count > maxCut) count++;
  while (count > 1 && total / count < minCut) count--;
  const base = Math.floor((total / count) * 100) / 100;
  const parts = Array.from({length: count}, () => base);
  const diff = Number((total - base * count).toFixed(2));
  parts[parts.length - 1] = Number((parts[parts.length - 1] + diff).toFixed(2));
  return parts;
}

export async function runShotlistStage(
  runId: string,
  hooks: HooksArtifact,
  narration: NarrationArtifact,
  characters: CharacterBibleArtifact,
  ambience: AmbienceArtifact,
  preset: StylePreset,
  providers: ProviderAdapters,
) {
  const selectedHook = hooks.hooks.find((h) => h.hook_id === hooks.recommended_hook_id) ?? hooks.hooks[0];
  const shots: ShotSpec[] = [];
  let cursorSec = 0;
  let bodyPatternIdx = 0;

  for (let sIdx = 0; sIdx < narration.segments.length; sIdx++) {
    const seg = narration.segments[sIdx];
    const scene = ambience.scenes.find((sc) => sc.beat_id === seg.beat_id) ?? ambience.scenes[0];
    const beatChars = characters.variations.filter((v) => v.beat_id === seg.beat_id);
    const charIds = beatChars.map((v) => v.character_id);
    const isHook = seg.is_hook;
    const parts = splitDurations(
      seg.duration_sec,
      isHook ? preset.hook_cut_interval_min_sec : preset.body_cut_interval_min_sec,
      isHook ? preset.hook_cut_interval_max_sec : preset.body_cut_interval_max_sec,
    );

    const words = seg.spoken_text
      .replace(/\[pause:\s*[\d.]+s\]/gi, '')
      .replace(/\[breath\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);

    for (let pIdx = 0; pIdx < parts.length; pIdx++) {
      const dur = parts[pIdx];
      const startSec = Number(cursorSec.toFixed(2));
      const endSec = Number((cursorSec + dur).toFixed(2));
      const startFrame = Math.round(startSec * preset.fps);
      const endFrame = Math.round(endSec * preset.fps);
      const cam = isHook
        ? HOOK_FRAMINGS[pIdx % HOOK_FRAMINGS.length]
        : BODY_FRAMINGS[bodyPatternIdx++ % BODY_FRAMINGS.length];
      const sliceStart = Math.floor((pIdx / parts.length) * words.length);
      const sliceEnd = Math.max(sliceStart + 1, Math.floor(((pIdx + 1) / parts.length) * words.length));
      const excerpt = words.slice(sliceStart, sliceEnd).join(' ');
      const shotId = `shot_${String(shots.length + 1).padStart(2, '0')}`;
      const leadVar = beatChars[0];
      const visualAction = isHook && pIdx === 0
        ? selectedHook.opening_visual_cue
        : `${leadVar ? `${leadVar.action_verb} (${leadVar.expression})` : 'Dynamic environmental progression'} in ${scene.setting}`;
      const audioCue = isHook && pIdx === 0
        ? selectedHook.audio_sting
        : scene.soundscape.foley_cues[pIdx % scene.soundscape.foley_cues.length]?.sound ?? scene.soundscape.room_tone_bed;
      const rawPrompt = `${preset.visual_style} | ${cam.framing}, ${cam.motion} | ${leadVar ? leadVar.variation_prompt_fragment + ' | ' : ''}${scene.environment_prompt_fragment}`;
      const prepared = await providers.media.prepareShotPrompt(shotId, rawPrompt);

      shots.push({
        shot_id: shotId,
        index: shots.length,
        beat_id: seg.beat_id,
        scene_id: scene.scene_id,
        section: isHook ? 'hook' : 'body',
        start_sec: startSec,
        end_sec: endSec,
        duration_sec: dur,
        start_frame: startFrame,
        end_frame: Math.max(startFrame + 1, endFrame),
        camera_framing: cam.framing,
        camera_motion: cam.motion,
        visual_action: visualAction,
        on_screen_text: isHook && pIdx === 0 ? selectedHook.on_screen_text : null,
        narration_excerpt: excerpt,
        character_ids: charIds,
        audio_cue: audioCue,
        prompt_fragment: `${prepared.prompt} [ref:${prepared.artifact_ref}]`,
      });
      cursorSec = endSec;
    }
  }

  return providers.llm.generateStructured<ShotlistArtifact>(
    '06_shotlist',
    {runId, preset: preset.name, narration_dur: narration.total_duration_sec, shots: shots.length},
    () => {
      const totalDur = Number(shots.reduce((a, sh) => a + sh.duration_sec, 0).toFixed(2));
      const deltaPct = Number(
        (Math.abs(totalDur - narration.total_duration_sec) / Math.max(0.1, narration.total_duration_sec) * 100).toFixed(2),
      );
      return {
        schema_version: '1.0',
        run_id: runId,
        fps: preset.fps,
        aspect_ratio: preset.aspect_ratio,
        total_duration_sec: totalDur,
        total_frames: Math.round(totalDur * preset.fps),
        narration_duration_sec: narration.total_duration_sec,
        duration_delta_pct: deltaPct,
        shots,
      };
    },
  );
}
