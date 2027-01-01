#!/usr/bin/env node
// Story validator + asset licence quality gate. No dependencies.
import {readFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const registry = JSON.parse(readFileSync(join(root, 'assets/registry.json'), 'utf8'));
const byId = new Map(registry.assets.map((a) => [a.id, a]));
const ENVS = ['mountain', 'river', 'city'];
const LIGHTING = ['golden', 'dawn', 'day', 'dusk', 'night', 'winter'];
const PRESETS = ['hero-arc', 'river-drift', 'city-tracking', 'kashi-aerial', 'kedarnath-drone'];
const RENDERERS = ['3d', 'depth-image'];
export function validate(story) {
  const errors = [], warnings = [];
  const m = story.meta || {};
  if (!m.id) errors.push('meta.id missing');
  if (m.width !== 1080 || m.height !== 1920) errors.push('meta must be 1080x1920');
  if (![24, 30, 60].includes(m.fps)) errors.push('meta.fps must be 24/30/60');
  if (!story.audio?.narration || !story.audio?.sfx || !story.audio?.music)
    errors.push('audio narration/sfx/music paths required');
  if (!Array.isArray(story.scenes) || !story.scenes.length) errors.push('scenes empty');
  for (const a of registry.assets) {
    if (a.status === 'verified') {
      if (!a.licence || !/CC0|free/i.test(a.licence)) errors.push(`asset ${a.id} licence not CC0/free: ${a.licence}`);
      if (!a.licenceFile || !existsSync(join(root, a.licenceFile))) errors.push(`asset ${a.id} licence file missing`);
      if (!a.file || !existsSync(join(root, a.file))) errors.push(`asset ${a.id} file missing: ${a.file}`);
      if (!a.source) errors.push(`asset ${a.id} source missing`);
    }
  }
  (story.scenes || []).forEach((s, i) => {
    const p = `scenes[${i}](${s.id || '?'})`;
    if (!(s.durationSec > 0)) errors.push(`${p} durationSec must be > 0`);
    if (!s.narration) warnings.push(`${p} no narration`);
    // Narration gate: TTS text must be Devanagari (Roman input is
    // mispronounced as English by the Hindi phonemizer).
    if (!s.narrationTts) errors.push(`${p} narrationTts (Devanagari) missing`);
    else if (/[A-Za-z]/.test(s.narrationTts)) errors.push(`${p} narrationTts contains Latin letters`);
    else if (!/[ऀ-ॿ]/.test(s.narrationTts)) errors.push(`${p} narrationTts is not Devanagari`);
    const words = (s.narration || '').split(/\s+/).filter(Boolean).length;
    // v6 viral-reel gate (research/VIRAL_REEL_RESEARCH.md sections 1-2):
    // 22-26 words/10 s, hook sentence max 8 words, hookText required.
    if (words < 22 || words > 26) errors.push(`${p} narration ${words} words outside 22-26 budget for ${s.durationSec}s`);
    const hookWords = (s.narration || '').split(/[.!?]/)[0].split(/\s+/).filter(Boolean).length;
    if (hookWords > 8) errors.push(`${p} hook sentence ${hookWords} words > 8`);
    if (!s.hookText) errors.push(`${p} hookText missing (frame-1 hook)`);
    if (s.captionChunkStarts !== undefined) {
      const cs = s.captionChunkStarts;
      if (!Array.isArray(cs) || cs.some((v, i) => typeof v !== 'number' || v < 0 || v > s.durationSec || (i > 0 && v <= cs[i - 1])))
        errors.push(`${p} captionChunkStarts must be strictly increasing seconds within duration`);
    }
    if (s.directorShots !== undefined) {
      const ds = s.directorShots;
      if (!Array.isArray(ds) || ds.length < 4) errors.push(`${p} directorShots needs >=4 shots`);
      else {
        let prev = 0;
        ds.forEach((sh, j) => {
          if (!(sh.until > prev && sh.until <= 1.01)) errors.push(`${p} directorShots[${j}].until ${sh.until} not increasing`);
          if ((sh.until - prev) * s.durationSec > 2.6) errors.push(`${p} directorShots[${j}] longer than 2.6s (micro-movement rule)`);
          if (typeof sh.lineIndex !== 'number' || !sh.label) errors.push(`${p} directorShots[${j}] needs lineIndex+label`);
          prev = sh.until;
        });
        if (Math.abs(prev - 1) > 0.011) errors.push(`${p} directorShots must end at until=1, got ${prev}`);
      }
    }
    if (!RENDERERS.includes(s.renderer)) errors.push(`${p} unknown renderer ${s.renderer}`);
    if (!ENVS.includes(s.environment)) errors.push(`${p} unknown environment ${s.environment}`);
    if (!LIGHTING.includes(s.lighting)) errors.push(`${p} unknown lighting ${s.lighting}`);
    if (!PRESETS.includes(s.camera?.preset)) errors.push(`${p} unknown camera preset ${s.camera?.preset}`);
    if (s.renderer === 'depth-image' && !(s.layers?.length)) errors.push(`${p} depth-image needs layers`);
    (s.actors || []).forEach((a) => {
      const asset = byId.get(a.asset);
      if (!asset) errors.push(`${p} actor asset ${a.asset} not in registry`);
      else if (asset.status !== 'verified') errors.push(`${p} asset ${a.asset} not verified (licence gate)`);
      if (!Array.isArray(a.path) || !a.path.length) errors.push(`${p} actor ${a.asset} path missing`);
    });
  });
  return {errors, warnings};
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let fail = 0;
  for (const path of process.argv.slice(2)) {
    const story = JSON.parse(readFileSync(path, 'utf8'));
    const {errors, warnings} = validate(story);
    console.log(`${story.meta.id}: ${errors.length} errors, ${warnings.length} warnings`);
    errors.forEach((e) => console.log('  ERROR', e));
    warnings.forEach((w) => console.log('  WARN ', w));
    if (errors.length) fail = 1;
  }
  process.exit(fail);
}
