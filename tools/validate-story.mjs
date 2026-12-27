#!/usr/bin/env node
// Story validator: schema + asset licence gate. No dependencies.
import {readFileSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const registry = JSON.parse(readFileSync(join(root, 'assets/registry.json'), 'utf8'));
const byId = new Map(registry.assets.map((a) => [a.id, a]));
const ENVS = ['snow-mountains', 'river-dawn', 'room', 'street-night'];
const LIGHTING = ['golden', 'dawn', 'day', 'night', 'indoor'];
const CAMERAS = ['tracking', 'push-in', 'wide', 'closeup', 'orbit'];
const PARTICLES = ['snow', 'rain', 'dust', 'spray', 'sparks', null];
const REFLECTIONS = ['ice-road', 'water', 'mirror', null];

export function validate(story) {
  const errors = [], warnings = [];
  const m = story.meta || {};
  if (!m.id) errors.push('meta.id missing');
  if (m.width !== 1080 || m.height !== 1920) errors.push('meta must be 1080x1920');
  if (![24, 30, 60].includes(m.fps)) errors.push('meta.fps must be 24/30/60');
  if (!Array.isArray(story.scenes) || !story.scenes.length) errors.push('scenes empty');
  (story.scenes || []).forEach((s, i) => {
    const p = `scenes[${i}](${s.id || '?'})`;
    if (!(s.durationSec > 0)) errors.push(`${p} durationSec must be > 0`);
    if (!s.narration) warnings.push(`${p} no narration`);
    if (!ENVS.includes(s.environment)) errors.push(`${p} unknown environment ${s.environment}`);
    if (!LIGHTING.includes(s.lighting)) errors.push(`${p} unknown lighting ${s.lighting}`);
    if (!CAMERAS.includes(s.camera?.type)) errors.push(`${p} unknown camera ${s.camera?.type}`);
    if (!PARTICLES.includes(s.effects?.particles ?? null)) errors.push(`${p} unknown particles`);
    if (!REFLECTIONS.includes(s.effects?.reflection ?? null)) errors.push(`${p} unknown reflection`);
    for (const a of registry.assets) {
      if (a.status === 'verified') {
        if (!a.licenceFile || !existsSync(join(root, a.licenceFile)))
          errors.push(`asset ${a.id} verified but licence file missing: ${a.licenceFile}`);
        if (!a.file || !existsSync(join(root, a.file)))
          errors.push(`asset ${a.id} verified but file missing: ${a.file}`);
      }
    }
    const hdri = byId.get(s.hdri);
    if (s.hdri && !hdri) errors.push(`${p} hdri ${s.hdri} not in registry`);
    if (hdri && hdri.status !== 'verified') errors.push(`${p} hdri ${s.hdri} not verified`);
    (s.actors || []).forEach((a) => {
      const asset = byId.get(a.asset);
      if (!asset) errors.push(`${p} actor asset ${a.asset} not in registry`);
      else if (asset.status !== 'verified')
        errors.push(`${p} asset ${a.asset} not verified (no fallback actors allowed)`);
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
