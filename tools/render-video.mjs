#!/usr/bin/env node
/**
 * Unified Render Entrypoint — One-flag switcher between Cinema Blender (default)
 * and Legacy Three.js WebGL fallback.
 *
 * Usage:
 *   node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine blender
 *   node tools/render-video.mjs --story stories/kedarnath-drone/story.json --engine threejs
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const args = process.argv.slice(2);
const getFlag = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const hasFlag = (name) => args.includes(name);

const storyPath = getFlag('--story', 'stories/kedarnath-drone/story.json');
const engine = getFlag('--engine', 'blender'); // DEFAULT = blender
const blenderBin = fs.existsSync('/usr/local/bin/blender') ? '/usr/local/bin/blender' : 'blender';
const blueprint = getFlag('--blueprint', '');
const samples = getFlag('--samples', '32');
const resScale = getFlag('--res-scale', '100');
const blenderEngine = getFlag('--blender-engine', 'cycles');
const stills = getFlag('--stills', '');
const outDir = getFlag('--out-dir', '');

const story = JSON.parse(fs.readFileSync(storyPath, 'utf8'));
const id = story.meta.id;
const workDir = outDir || path.join('out', `${engine}-${id}`);
fs.mkdirSync(workDir, {recursive: true});

if (engine === 'threejs') {
  console.log(`[render-video] Legacy fallback engine=threejs story=${id}`);
  const propsPath = path.join('out', `${id}.props.json`);
  fs.writeFileSync(propsPath, JSON.stringify({story}, null, 2));
  const rawOut = path.join(workDir, `${id}-raw.mp4`);
  execFileSync(
    'npx',
    [
      'remotion', 'render', 'src/index.ts', 'Story', rawOut,
      `--props=${propsPath}`, '--gl=swangle', '--concurrency=2',
      '--timeout=180000', '--codec=h264', '--crf=15', '--x264-preset=fast', '--overwrite',
    ],
    {stdio: 'inherit'},
  );
  process.exit(0);
}

console.log(`[render-video] Cinema engine=blender (${blenderEngine}) story=${id}`);
const blenderArgs = [
  '--background', '--python', 'tools/blender-render.py', '--',
  '--story', storyPath,
  '--save-blend', path.join('blender', `${id}_master.blend`),
  '--out-dir', path.join(workDir, 'frames'),
  '--engine', blenderEngine,
  '--samples', samples,
  '--res-scale', resScale,
];
if (blueprint) blenderArgs.push('--blueprint', blueprint);
if (stills) blenderArgs.push('--stills', stills);
if (hasFlag('--total-frames')) blenderArgs.push('--total-frames', getFlag('--total-frames', '450'));
if (hasFlag('--start')) blenderArgs.push('--start', getFlag('--start', '1'));
if (hasFlag('--end')) blenderArgs.push('--end', getFlag('--end', '450'));

execFileSync(blenderBin, blenderArgs, {stdio: 'inherit'});
console.log(`[render-video] Done -> ${path.join(workDir, 'frames')}`);
