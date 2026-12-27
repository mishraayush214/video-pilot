#!/usr/bin/env node
// QC report: validate story, summarise scenes/effects/assets, check rendered file if given.
import {readFileSync, existsSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {validate} from './validate-story.mjs';

const [storyPath, videoPath] = process.argv.slice(2);
const story = JSON.parse(readFileSync(storyPath, 'utf8'));
const {errors, warnings} = validate(story);
const report = {
  story: story.meta.id,
  scenes: story.scenes.map((s) => ({id: s.id, durationSec: s.durationSec, environment: s.environment,
    effects: s.effects, actors: s.actors.map((a) => a.asset + (a.fallback ? ` (fallback ${a.fallback})` : ''))})),
  totalDurationSec: story.scenes.reduce((a, s) => a + s.durationSec, 0),
  validation: {errors, warnings},
  video: null,
  verdict: errors.length ? 'FAIL - fix validation errors' : 'PASS input gate; visual/human gate still required',
};
if (videoPath && existsSync(videoPath)) {
  try {
    const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size',
      '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', videoPath], {encoding: 'utf8'});
    report.video = {...JSON.parse(out), bytes: statSync(videoPath).size};
  } catch (e) { report.video = {error: String(e.message)}; }
}
console.log(JSON.stringify(report, null, 2));
process.exit(errors.length ? 1 : 0);
