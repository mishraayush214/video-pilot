import {
  HookArchetype,
  HookCandidate,
  HooksArtifact,
  NormalizedScriptArtifact,
  ProviderAdapters,
  StylePreset,
} from '../schemas/types.js';

function trimWords(text: string, maxWords: number): string {
  return text.trim().split(/\s+/).filter(Boolean).slice(0, maxWords).join(' ');
}

function estimateHookSec(line: string, wpm: number): number {
  const words = line.trim().split(/\s+/).filter(Boolean).length;
  return Number(Math.max(1.8, Math.min(4.8, (words / wpm) * 60 + 0.35)).toFixed(2));
}

export async function runHooksStage(
  runId: string,
  script: NormalizedScriptArtifact,
  preset: StylePreset,
  providers: ProviderAdapters,
) {
  return providers.llm.generateStructured<HooksArtifact>('02_hooks', {script, preset: preset.name}, () => {
    const firstBeat = script.beats[0]?.raw_text ?? script.title;
    const primarySetting = script.setting_keywords[0] ?? 'scene';
    const isHinglish = script.language === 'hinglish' || script.language === 'hindi';
    const avgWpm = (preset.target_wpm_min + preset.target_wpm_max) / 2;

    const specs: Array<{
      archetype: HookArchetype;
      spoken_line: string;
      on_screen_text: string;
      opening_visual_cue: string;
      audio_sting: string;
      stop_scroll: number;
      clarity: number;
      alignment: number;
    }> = [
      {
        archetype: 'curiosity_gap',
        spoken_line: isHinglish
          ? `Ruko... ${primarySetting} mein us pal kya hua?`
          : `Wait—why does nobody talk about this ${primarySetting} moment?`,
        on_screen_text: isHinglish ? trimWords(`RUKO! ${primarySetting.toUpperCase()} KA RAAZ`, 6) : trimWords(`THE ${primarySetting.toUpperCase()} SECRET`, 6),
        opening_visual_cue: `Extreme close-up push-in toward the focal subject in ${primarySetting}, shallow DOF bokeh, dust/mist drifting past lens.`,
        audio_sting: 'Low sub-bass drop + soft breath riser at 0.0s',
        stop_scroll: 9,
        clarity: 9,
        alignment: 9,
      },
      {
        archetype: 'bold_contrarian',
        spoken_line: isHinglish
          ? `Jo tumne ${primarySetting} ke baare mein suna, galat tha.`
          : `Everything you think you know about ${primarySetting} is wrong.`,
        on_screen_text: isHinglish ? 'YEH SACH NAHI THA!' : 'YOU WERE TOLD WRONG',
        opening_visual_cue: `High-contrast split-lit frame snapping straight to the hero subject with rapid lens pull.`,
        audio_sting: 'Sharp vinyl stop + muted percussion hit at 0.0s',
        stop_scroll: 8,
        clarity: 8,
        alignment: 8,
      },
      {
        archetype: 'visual_pattern_interrupt',
        spoken_line: isHinglish
          ? `Bas 2 second — ye frame dhyan se dekho!`
          : `Freeze right here—watch what shifts in the background.`,
        on_screen_text: isHinglish ? '2 SECOND YE DEKHO!' : 'WATCH THIS FRAME CLOSELY',
        opening_visual_cue: `Fast whip-pan from blurred foreground prop into a crisp rim-lit reveal of the lead character.`,
        audio_sting: 'Airy whip-whoosh + crisp camera shutter click at 0.1s',
        stop_scroll: 9,
        clarity: 8,
        alignment: 8,
      },
      {
        archetype: 'in_medias_res_stakes',
        spoken_line: trimWords(firstBeat, 9),
        on_screen_text: trimWords(script.title.toUpperCase(), 5),
        opening_visual_cue: `Low-angle tracking shot already mid-motion with foreground framing props whipping past the lens.`,
        audio_sting: 'Tense pulse hit + ambient wind/room swell from frame 1',
        stop_scroll: script.genre === 'mystery-thriller' ? 10 : 8,
        clarity: 9,
        alignment: 10,
      },
      {
        archetype: 'relatable_tension',
        spoken_line: isHinglish
          ? `Har kisi ke saath ${primarySetting} mein ek baar hua hai.`
          : `Admit it—you have felt this exact quiet panic before.`,
        on_screen_text: isHinglish ? 'TUMHARE SAATH BHI HUA?' : 'EVER FELT THIS MOMENT?',
        opening_visual_cue: `Intimate eye-level close-up bathed in warm practical light, subtle handheld micro-drift.`,
        audio_sting: 'Warm muted chord swell + subtle heartbeat thump',
        stop_scroll: 7,
        clarity: 9,
        alignment: 8,
      },
    ];

    const hooks: HookCandidate[] = specs.map((s, idx) => {
      const total_score = s.stop_scroll + s.clarity + s.alignment;
      return {
        hook_id: `hook_${String(idx + 1).padStart(2, '0')}`,
        archetype: s.archetype,
        spoken_line: s.spoken_line,
        on_screen_text: trimWords(s.on_screen_text, 6),
        opening_visual_cue: s.opening_visual_cue,
        audio_sting: s.audio_sting,
        estimated_duration_sec: estimateHookSec(s.spoken_line, avgWpm),
        stop_scroll_score: s.stop_scroll,
        clarity_score: s.clarity,
        script_alignment_score: s.alignment,
        total_score,
      };
    });

    const best = hooks.slice().sort((a, b) => b.total_score - a.total_score || a.hook_id.localeCompare(b.hook_id))[0];
    const rationale =
      `Selected ${best.hook_id} (${best.archetype}, score ${best.total_score}/30) because it aligns tightly with ` +
      `the "${script.genre}" tone, delivers clear stakes in ${best.estimated_duration_sec}s (under ${preset.max_hook_duration_sec}s), ` +
      `and opens an immediate visual + verbal loop.`;

    return {
      schema_version: '1.0',
      run_id: runId,
      hooks,
      recommended_hook_id: best.hook_id,
      rationale,
    };
  });
}
