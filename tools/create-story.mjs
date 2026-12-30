#!/usr/bin/env node
// Idempotent Story Blueprint Generator for viral 2.5D Reels.
// Takes any viral script + metadata and produces a validated stories/<id>/story.json
// with optimal 2.5D camera, actor, grounded character, and expression timeline.
//
// Usage:
//   node tools/create-story.mjs --id my-story --env city --lighting night \
//     --hook "RAAT 2 BAJE: YEH KYA THA?" \
//     --narration "Ruko! Raat 2 baje, ..." \
//     --tts "रुको! रात दो बजे, ..." \
//     --keywords "raat,ruki,asli"
import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {validate} from './validate-story.mjs';

const ENV_DEFAULTS = {
  mountain: {
    preset: 'hero-arc',
    actor: {asset: 'jeep-proc', path: [[0, 0, -4], [0.2, 0, 26]], animation: 'drive', scale: 1.0, paint: '#0e7a72', rotationY: 0},
    particles: 'snow',
    character: {
      config: {
        skin: '#b07a52', hairStyle: 'short', hairColor: '#1c1512',
        outfit: 'jacket', outfitColor: '#e06a1e', outfitAccent: '#f0e2c8',
        innerColor: '#e8ddc8', bottom: 'pant', bottomColor: '#3a3f4a',
        headwear: 'cap', headwearColor: '#14524e', shoeColor: '#4a3423',
        height: 1.08, build: 1.18,
      },
      animation: 'steer',
      followLead: [-0.45, 0.1, -0.18],
      scale: 1.2,
      expressions: [{atSec: 0, expression: 'neutral'}, {atSec: 1.4, expression: 'scared'}, {atSec: 6.6, expression: 'smile'}],
    },
  },
  river: {
    preset: 'river-drift',
    actor: {asset: 'row-boat', path: [[0, 0.18, -3], [-0.3, 0.18, 19]], animation: 'float', scale: 1.0, paint: '#14666e'},
    particles: 'dust',
    character: {
      config: {
        skin: '#8a5a38', hairStyle: 'side-part', hairColor: '#2a2320',
        outfit: 'kurta', outfitColor: '#d96f26', outfitAccent: '#7a3b1e',
        bottom: 'dhoti', bottomColor: '#f0e6d2', headwear: 'none',
        beard: true, moustache: true, build: 1.12,
      },
      animation: 'row',
      followLead: [0, -0.17, -0.35],
      scale: 1.14,
      expressions: [{atSec: 0, expression: 'neutral'}, {atSec: 6.6, expression: 'smile'}],
    },
  },
  city: {
    preset: 'city-tracking',
    actor: {asset: 'car-proc', path: [[0, 0, -4], [0.2, 0, 26]], animation: 'drive', scale: 1.0, paint: '#1f5fa8', rotationY: 0},
    particles: 'dust',
    character: {
      config: {
        skin: '#c08a5e', hairStyle: 'wavy', hairColor: '#17120f',
        outfit: 'shirt', outfitColor: '#c23b4a', outfitAccent: '#dfe8f2',
        bottom: 'pant', bottomColor: '#2e3440', headwear: 'none',
        shoeColor: '#26221f', height: 1.08, build: 1.16,
      },
      animation: 'steer',
      followLead: [-0.42, 0.05, -0.08],
      scale: 1.0,
      expressions: [{atSec: 0, expression: 'neutral'}, {atSec: 1.4, expression: 'scared'}, {atSec: 6.6, expression: 'smile'}],
    },
  },
};

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      opts[k] = v;
    }
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.id || !opts.narration || !opts.tts || !opts.hook) {
  console.error('Usage: node tools/create-story.mjs --id <id> --env <mountain|river|city> --lighting <golden|dawn|day|dusk|night> --hook "<TEXT>" --narration "<Roman Hinglish>" --tts "<Devanagari>" [--keywords k1,k2,k3] [--paint #hex] [--duration 10]');
  process.exit(2);
}

const env = ENV_DEFAULTS[opts.env || 'city'] ? (opts.env || 'city') : 'city';
const tpl = ENV_DEFAULTS[env];
const dur = Number(opts.duration || 10);
const actor = structuredClone(tpl.actor);
if (opts.paint) actor.paint = opts.paint;

const story = {
  meta: {
    id: opts.id,
    title: opts.title || opts.id,
    language: 'hinglish',
    fps: 30,
    width: 1080,
    height: 1920,
    seed: Number(opts.seed || 7),
  },
  voice: {
    engine: 'chatterbox-multilingual-v3',
    voice: 'default-hi',
    exaggeration: 0.65,
    licence: 'MIT, PerTh watermark',
  },
  audio: {
    narration: `audio/${opts.id}/narration.wav`,
    sfx: `audio/${opts.id}/sfx.wav`,
    music: `audio/${opts.id}/music.wav`,
    sfxVolume: 1.0,
    musicVolume: 1.0,
  },
  scenes: [
    {
      id: `${opts.id}-main`,
      durationSec: dur,
      narration: opts.narration.trim(),
      narrationTts: opts.tts.trim(),
      hookText: opts.hook.trim().toUpperCase(),
      renderer: '3d',
      environment: env,
      lighting: opts.lighting || (env === 'mountain' ? 'golden' : env === 'river' ? 'dawn' : 'dusk'),
      camera: {preset: tpl.preset, distance: 1.0},
      actors: [actor],
      effects: {
        particles: tpl.particles,
        fog: 0.014,
        bloom: opts.lighting === 'night' ? 0.45 : 0.32,
      },
      captionKeywords: (opts.keywords || '').split(',').map((s) => s.trim()).filter(Boolean),
      voiceStartSec: 0.09,
      voiceEndSec: Math.max(2, dur - 2.2),
      characters: [structuredClone(tpl.character)],
    },
  ],
  facts: [],
};

const {errors, warnings} = validate(story);
warnings.forEach((w) => console.warn('WARN:', w));
if (errors.length) {
  console.error('VALIDATION FAILED:\n' + errors.join('\n'));
  process.exit(1);
}

const dir = join('stories', opts.id);
mkdirSync(dir, {recursive: true});
const outPath = join(dir, 'story.json');
writeFileSync(outPath, JSON.stringify(story, null, 2) + '\n');
console.log(`Created & validated ${outPath}`);
