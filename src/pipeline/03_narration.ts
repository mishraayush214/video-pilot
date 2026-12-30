import {
  HooksArtifact,
  NarrationArtifact,
  NarrationSegment,
  NormalizedScriptArtifact,
  ProviderAdapters,
  StylePreset,
} from '../schemas/types.js';

const PRONUNCIATION_DICT: Record<string, string> = {
  Gulmarg: 'gool-marg',
  Varanasi: 'vaa-raa-na-see',
  Ganga: 'gun-gaa',
  Kashmir: 'kash-meer',
  Mumbai: 'mum-bai',
  aarti: 'aar-tee',
  tapri: 'tap-ree',
  ghat: 'ghaatt',
  chaiwala: 'chai-waa-laa',
  phisal: 'phi-sal',
  diya: 'dee-yaa',
};

function addNaturalCadence(raw: string, isHook: boolean, role: string): string {
  let text = raw
    .replace(/\bhowever\b/gi, 'But')
    .replace(/\btherefore\b/gi, 'So')
    .replace(/\bin addition\b/gi, 'And')
    .replace(/\s+/g, ' ')
    .trim();

  // Add emphasis on one high-impact word per segment.
  const emphMatch = text.match(/\b(secret|never|suddenly|silence|golden|frozen|phisal|ruko|gayab|last|first|real|truth|heart|magic|dawn|storm)\b/i);
  if (emphMatch) {
    text = text.replace(emphMatch[0], `*${emphMatch[0]}*`);
  }

  // Insert natural micro-pauses after sentence punctuation or dramatic dashes.
  text = text
    .replace(/—\s*/g, ' [pause: 0.4s] ')
    .replace(/\.\.\.\s*/g, '... [pause: 0.4s] ');

  if (isHook) {
    return `${text} [pause: 0.3s]`;
  }
  if (role === 'twist') {
    return `[breath] ${text} [pause: 0.4s]`;
  }
  if (role === 'payoff') {
    return `[breath] ${text} [pause: 0.5s]`;
  }
  return `${text} [pause: 0.3s]`;
}

function countSpokenWords(text: string): number {
  return text
    .replace(/\[pause:\s*[\d.]+s\]/gi, ' ')
    .replace(/\[breath\]/gi, ' ')
    .replace(/\*/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function findPronunciationHints(text: string): Record<string, string> {
  const hints: Record<string, string> = {};
  for (const [term, hint] of Object.entries(PRONUNCIATION_DICT)) {
    if (new RegExp(`\\b${term}\\b`, 'i').test(text)) {
      hints[term] = hint;
    }
  }
  return hints;
}

export async function runNarrationStage(
  runId: string,
  script: NormalizedScriptArtifact,
  hooks: HooksArtifact,
  preset: StylePreset,
  providers: ProviderAdapters,
) {
  const targetWpm = Math.round((preset.target_wpm_min + preset.target_wpm_max) / 2);
  const selectedHook = hooks.hooks.find((h) => h.hook_id === hooks.recommended_hook_id) ?? hooks.hooks[0];

  const segments: NarrationSegment[] = [];
  for (let i = 0; i < script.beats.length; i++) {
    const beat = script.beats[i];
    const isHook = i === 0;
    const baseText = isHook ? selectedHook.spoken_line : beat.raw_text;
    const spokenText = addNaturalCadence(baseText, isHook, beat.role);
    const est = await providers.tts.estimateDuration(spokenText, targetWpm, `voice_${script.language}_lead`);
    const energy = isHook ? 5 : beat.role === 'twist' ? 5 : beat.emotion === 'tension' ? 4 : beat.emotion === 'warmth' ? 3 : 3;
    const pacing: NarrationSegment['pacing'] = isHook || beat.role === 'twist' ? 'fast' : preset.format === 'mid-form' ? 'measured' : 'medium';

    segments.push({
      segment_id: `nar_${String(i + 1).padStart(2, '0')}`,
      beat_id: beat.beat_id,
      is_hook: isHook,
      spoken_text: spokenText,
      clean_word_count: countSpokenWords(spokenText),
      tone: isHook ? 'punchy, urgent, intriguing' : beat.emotion === 'awe' ? 'reverent, warm, spacious' : script.tone,
      energy,
      pacing,
      pronunciation_hints: findPronunciationHints(spokenText),
      duration_sec: est.duration_sec,
    });
  }

  return providers.llm.generateStructured<NarrationArtifact>(
    '03_narration',
    {script_id: script.run_id, hook: selectedHook.hook_id, preset: preset.name},
    () => {
      const totalWords = segments.reduce((a, s) => a + s.clean_word_count, 0);
      const totalDur = Number(segments.reduce((a, s) => a + s.duration_sec, 0).toFixed(2));
      const actualWpm = Number(((totalWords / Math.max(0.1, totalDur)) * 60).toFixed(1));
      return {
        schema_version: '1.0',
        run_id: runId,
        preset: preset.name,
        target_wpm: targetWpm,
        actual_wpm: actualWpm,
        total_words: totalWords,
        total_duration_sec: totalDur,
        segments,
      };
    },
  );
}
