#!/usr/bin/env node
// One command per story: validate -> audio -> render -> QC.
// Usage: node tools/build-story.mjs stories/<id>/story.json [out.mp4]
// The render step changes only --props; engine code is identical per story.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {validate} from './validate-story.mjs';
const storyPath = process.argv[2];
const story = JSON.parse(readFileSync(storyPath, 'utf8'));
const out = process.argv[3] || `out/${story.meta.id}.mp4`;
const {errors} = validate(story);
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const run = (cmd, args) => { console.log('+', cmd, args.join(' ')); execFileSync(cmd, args, {stdio: 'inherit'}); };
const t0 = Date.now();
run('python3', ['tools/audio.py', storyPath]);
mkdirSync('out', {recursive: true});
const propsPath = `out/${story.meta.id}.props.json`;
writeFileSync(propsPath, JSON.stringify({story}));
run('npx', ['remotion', 'render', 'src/index.ts', 'Story', out,
  `--props=${propsPath}`, '--gl=swangle', '--concurrency=2', '--timeout=180000']);
const renderSec = Math.round((Date.now() - t0) / 1000);
run('python3', ['tools/qc-video.py', out]);
console.log(JSON.stringify({story: story.meta.id, out, totalSec: renderSec}));
