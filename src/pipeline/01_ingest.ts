import {
  NarrativeBeat,
  NormalizedScriptArtifact,
  ProviderAdapters,
  StylePreset,
} from '../schemas/types.js';
import {normalizeForHash} from '../state/cache.js';

const SETTING_LEXICON = [
  'kashmir', 'gulmarg', 'snow', 'barf', 'mountain', 'pahad', 'jeep', 'forest', 'pine',
  'mumbai', 'chai', 'tapri', 'station', 'train', 'traffic', 'city', 'street', 'bazaar', 'rain', 'monsoon',
  'varanasi', 'ghat', 'ganga', 'river', 'boat', 'naav', 'diya', 'dawn', 'temple', 'aarti',
  'delhi', 'highway', 'night', 'cafe', 'desert', 'palace', 'village', 'market', 'ocean',
];

const STOPWORDS = new Set([
  'The', 'This', 'That', 'When', 'Where', 'While', 'Then', 'Suddenly', 'Every', 'Nobody',
  'Someone', 'Morning', 'Evening', 'Night', 'Today', 'Yesterday', 'Tomorrow', 'After', 'Before',
  'Inside', 'Outside', 'Under', 'Above', 'Across', 'Between', 'But', 'And', 'Yet', 'Still',
  'Ruko', 'Suno', 'Dekho', 'Subah', 'Shaam', 'Raat', 'Barf', 'Phir', 'Lekin', 'Bas', 'Ek',
  'Pehle', 'Aakhir', 'Poore', 'Yahan', 'Yeh', 'Har', 'Aur', 'Kya', 'Tyre', 'Door', 'Achanak',
  'Kashmir', 'Gulmarg', 'Mumbai', 'Varanasi', 'Kashi', 'Vishwanath', 'Delhi', 'Ganga', 'India',
  'Himalaya', 'Dashashwamedh', 'Manikarnika', 'Assi', 'Ghat', 'Ghats', 'Aarti', 'Banaras',
  'Storm', 'Ever', 'Boatman',
]);

function detectLanguage(text: string): 'hinglish' | 'hindi' | 'english' {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hinglishMarkers = /\b(hai|hain|thi|tha|ki|ke|ka|mein|par|nahi|kya|kyun|aur|phir|lekin|subah|shaam|raat|ruko|baje|barf|gaadi|chai|ghat|naav)\b/i;
  const hasHinglish = hinglishMarkers.test(text);
  if (hasDevanagari && !hasHinglish) return 'hindi';
  if (hasHinglish || hasDevanagari) return 'hinglish';
  return 'english';
}

function detectGenreAndTone(text: string): {genre: string; tone: string} {
  const lower = text.toLowerCase();
  const count = (re: RegExp) => (lower.match(re) ?? []).length;
  const mysteryScore = count(/\b(mystery|missing|vanish|disappear|khauf|thriller|shadow|ruko|storm|blizzard|phisal|trapped|gayab|khaufnaak)\b/g);
  const explainerScore = count(/\b(chai|tapri|mumbai|street|food|hack|why|kyun|culture|urban|rush|traffic|station|commuters)\b/g);
  const docScore = count(/\b(varanasi|ganga|ancient|history|centuries|century|ghat|temple|aarti|dawn|ritual|tradition|river|timeless|pilgrims)\b/g);

  if (docScore >= mysteryScore && docScore >= explainerScore && docScore > 0) {
    return {genre: 'historical-mini-doc', tone: 'warm, reflective, atmospheric'};
  }
  if (explainerScore >= mysteryScore && explainerScore > 0) {
    return {genre: 'urban-culture-explainer', tone: 'energetic, curious, conversational'};
  }
  if (mysteryScore > 0) {
    return {genre: 'mystery-thriller', tone: 'urgent, suspenseful, intimate'};
  }
  return {genre: 'narrative-explainer', tone: 'grounded, engaging, cinematic'};
}

function inferEmotion(sentence: string, index: number, total: number): NarrativeBeat['emotion'] {
  const s = sentence.toLowerCase();
  if (index === 0) return /!|\?|ruko|stop|never|secret/.test(s) ? 'urgency' : 'curiosity';
  if (/fear|dark|lost|trapped|broke|stuck|silent|slip|phisal|storm|cold|danger|gayab/.test(s)) return 'tension';
  if (/dawn|glow|gold|light|temple|diya|ganga|sky|mist|magic|ancient|aarti/.test(s)) return 'awe';
  if (/chai|laugh|smile|warm|friend|home|ghar|relief|calm|peace|saved|nikal/.test(s)) return 'warmth';
  if (index === total - 1) return 'relief';
  return /why|how|secret|reveal|nobody|truth/.test(s) ? 'wonder' : 'curiosity';
}

function inferRole(index: number, total: number): NarrativeBeat['role'] {
  if (index === 0) return 'hook';
  if (index === total - 1) return 'payoff';
  if (total >= 4 && index === total - 2) return 'twist';
  if (index === 1) return 'setup';
  return 'escalation';
}

function extractTitle(cleaned: string): string {
  const firstLine = cleaned.split('\n')[0].trim();
  const short = firstLine.replace(/[.!?]+$/, '').split(/\s+/).slice(0, 7).join(' ');
  return short || 'Untitled Story';
}

function extractCharacters(text: string): string[] {
  const found = new Set<string>();
  const matches = text.match(/\b[A-Z][a-z]{2,14}\b/g) ?? [];
  for (const w of matches) {
    if (!STOPWORDS.has(w)) found.add(w);
  }
  // Common role mentions if no proper names were found.
  const roleMap: Array<[RegExp, string]> = [
    [/\b(driver|jeep driver)\b/i, 'Driver'],
    [/\b(boatman|majhi|rower)\b/i, 'Boatman'],
    [/\b(chaiwala|tea seller|vendor)\b/i, 'Chaiwala'],
    [/\b(commuter|passenger|traveler|traveller)\b/i, 'Traveler'],
    [/\b(priest|pandit)\b/i, 'Priest'],
  ];
  for (const [re, label] of roleMap) {
    if (re.test(text)) found.add(label);
  }
  if (found.size === 0) found.add('Narrator');
  return Array.from(found).sort();
}

function extractSettings(text: string): string[] {
  const lower = text.toLowerCase();
  const hits = SETTING_LEXICON.filter((k) => lower.includes(k));
  return hits.length > 0 ? Array.from(new Set(hits)) : ['urban-street'];
}

export async function runIngestStage(
  runId: string,
  rawScript: string,
  preset: StylePreset,
  providers: ProviderAdapters,
) {
  return providers.llm.generateStructured<NormalizedScriptArtifact>('01_ingest', {rawScript, preset: preset.name}, () => {
    const cleaned = normalizeForHash(rawScript)
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/([,.;!?])([^\s\d"'])/g, '$1 $2')
      .replace(/\.{4,}/g, '...')
      .replace(/\s{2,}/g, ' ')
      .trim();

    const rawSentences = cleaned
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Group into 4-6 crisp beats for predictable pacing.
    const groups: string[] = [];
    if (rawSentences.length <= 6) {
      groups.push(...rawSentences);
    } else {
      const target = 5;
      const chunkSize = Math.ceil(rawSentences.length / target);
      for (let i = 0; i < rawSentences.length; i += chunkSize) {
        groups.push(rawSentences.slice(i, i + chunkSize).join(' '));
      }
    }

    const avgWpm = (preset.target_wpm_min + preset.target_wpm_max) / 2;
    const beats: NarrativeBeat[] = groups.map((text, idx) => {
      const wc = text.split(/\s+/).filter(Boolean).length;
      const estSec = Number(Math.max(2.2, (wc / avgWpm) * 60 + 0.4).toFixed(2));
      const summary = text.split(/\s+/).slice(0, 10).join(' ') + (wc > 10 ? '...' : '');
      return {
        beat_id: `beat_${String(idx + 1).padStart(2, '0')}`,
        index: idx,
        raw_text: text,
        summary,
        emotion: inferEmotion(text, idx, groups.length),
        estimated_duration_sec: estSec,
        role: inferRole(idx, groups.length),
      };
    });

    const {genre, tone} = detectGenreAndTone(cleaned);
    const wordCount = cleaned.split(/\s+/).filter(Boolean).length;

    return {
      schema_version: '1.0',
      run_id: runId,
      title: extractTitle(cleaned),
      cleaned_text: cleaned,
      language: detectLanguage(cleaned),
      tone,
      genre,
      word_count: wordCount,
      beats,
      character_mentions: extractCharacters(cleaned),
      setting_keywords: extractSettings(cleaned),
    };
  });
}
