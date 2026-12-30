import {
  CharacterAnchor,
  CharacterBeatVariation,
  CharacterBibleArtifact,
  NormalizedScriptArtifact,
  ProviderAdapters,
} from '../schemas/types.js';
import {sha256} from '../state/cache.js';

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const ARCHETYPE_PALETTES = [
  {age: '26-34', build: 'lean athletic, broad shoulders', face: 'defined jawline, warm brown eyes, subtle stubble', hair: 'short textured dark hair', silhouette: 'high-collar weatherproof jacket + structured cap', voice: 'warm baritone, grounded conversational cadence'},
  {age: '42-55', build: 'sturdy medium build', face: 'weathered smile lines, expressive dark eyes, trimmed moustache', hair: 'salt-and-pepper side-parted hair', silhouette: 'layered kurta/apron shawl drape', voice: 'rich raspy tenor, calm storyteller cadence'},
  {age: '22-28', build: 'compact energetic build', face: 'bright attentive eyes, sharp eyebrows', hair: 'wavy jet-black hair swept back', silhouette: 'rolled-sleeve cotton shirt + messenger sling', voice: 'crisp mid-range voice, brisk curious rhythm'},
];

const EXPRESSION_BY_EMOTION: Record<string, string> = {
  urgency: 'wide focused eyes, brows knitted tight',
  tension: 'jaw clenched, glancing intently ahead',
  curiosity: 'raised brow, slight forward lean, attentive gaze',
  wonder: 'softened eyes, parted lips in quiet amazement',
  awe: 'still reverence, warm golden catchlights in eyes',
  warmth: 'relaxed genuine smile, crinkles around eyes',
  relief: 'slow exhale, softened shoulders, relieved half-smile',
};

const ACTION_BY_ROLE: Record<string, string> = {
  hook: 'freezing mid-motion toward camera',
  setup: 'scanning the environment carefully',
  escalation: 'gripping controls and leaning forward',
  twist: 'reacting sharply and turning the wheel/head',
  payoff: 'settling back with quiet control',
};

export async function runCharactersStage(
  runId: string,
  script: NormalizedScriptArtifact,
  providers: ProviderAdapters,
) {
  return providers.llm.generateStructured<CharacterBibleArtifact>('04_characters', {script}, () => {
    const names = script.character_mentions.slice(0, 4);
    const characters: CharacterAnchor[] = names.map((name, idx) => {
      const p = ARCHETYPE_PALETTES[idx % ARCHETYPE_PALETTES.length];
      const charId = `char_${slug(name)}`;
      const seedTag = sha256(`${runId}|${charId}`).slice(0, 6);
      const role: CharacterAnchor['role'] = idx === 0 ? 'lead' : idx === 1 ? 'supporting' : 'background';
      const identity_prompt_fragment =
        `[ID:${charId}-${seedTag}] ${name}, ${p.age}, ${p.build}, ${p.face}, ${p.hair}, silhouette: ${p.silhouette}`;
      return {
        character_id: charId,
        display_name: name,
        role,
        age_range: p.age,
        build: p.build,
        facial_features: p.face,
        hair: p.hair,
        signature_silhouette: p.silhouette,
        voice_profile: p.voice,
        identity_prompt_fragment,
      };
    });

    const isCold = script.setting_keywords.some((k) => ['snow', 'barf', 'kashmir', 'gulmarg', 'mountain'].includes(k));
    const isRiver = script.setting_keywords.some((k) => ['river', 'ganga', 'varanasi', 'boat', 'ghat'].includes(k));
    const baseWardrobe = isCold
      ? 'insulated deep-teal expedition jacket, wool scarf, leather gloves'
      : isRiver
        ? 'handloom saffron-ochre kurta, rolled cuffs, ivory cotton dhoti'
        : 'crisp slate-blue overshirt, dark denim, worn leather watch';

    const variations: CharacterBeatVariation[] = [];
    for (const beat of script.beats) {
      for (const ch of characters) {
        const expr = EXPRESSION_BY_EMOTION[beat.emotion] ?? 'focused neutral gaze';
        const action = ACTION_BY_ROLE[beat.role] ?? 'moving deliberately through frame';
        const posture = beat.emotion === 'tension' || beat.emotion === 'urgency'
          ? 'tense forward-leaning posture'
          : beat.emotion === 'relief' || beat.emotion === 'warmth'
            ? 'open relaxed upright posture'
            : 'balanced attentive posture';
        const lightInt = beat.emotion === 'awe' || beat.role === 'payoff'
          ? 'warm golden rim light carving shoulder and cheek contour'
          : 'cool ambient fill with soft directional key across face';
        const continuity = `Lock ${ch.display_name} (${ch.character_id}) hair/face/silhouette unchanged from ${script.beats[0].beat_id}; maintain wardrobe wear state.`;

        variations.push({
          character_id: ch.character_id,
          beat_id: beat.beat_id,
          wardrobe_variant: ch.role === 'lead' ? baseWardrobe : `complementary muted earth-tone variant of ${baseWardrobe}`,
          expression: expr,
          posture,
          action_verb: action,
          lighting_interaction: lightInt,
          continuity_notes: continuity,
          variation_prompt_fragment: `${ch.identity_prompt_fragment}; wearing ${ch.role === 'lead' ? baseWardrobe : 'muted supporting attire'}; ${expr}; ${posture}; ${action}; ${lightInt}`,
        });
      }
    }

    return {
      schema_version: '1.0',
      run_id: runId,
      characters,
      variations,
    };
  });
}
