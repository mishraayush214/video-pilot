#!/usr/bin/env node
// QC report: validate story (or all stories if omitted), summarise scenes/effects/assets, check rendered file if given.
import {readFileSync, existsSync, statSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {validate} from './validate-story.mjs';

function findFfprobe() {
  for (const cand of [
    'ffprobe',
    'node_modules/@remotion/compositor-linux-x64-gnu/ffprobe',
    'node_modules/@remotion/compositor-linux-x64-musl/ffprobe',
  ]) {
    try {
      execFileSync(cand, ['-version'], {stdio: 'ignore'});
      return cand;
    } catch {}
  }
  return 'ffprobe';
}

const [argStory, videoPath] = process.argv.slice(2);
const storyPaths = argStory
  ? [argStory]
  : readdirSync('stories')
      .map((d) => join('stories', d, 'story.json'))
      .filter((p) => existsSync(p))
      .sort();

if (!storyPaths.length) {
  console.error('Usage: node tools/qc-report.mjs <story.json> [video.mp4]');
  process.exit(2);
}

const ffprobe = findFfprobe();
const reports = [];
let hasError = false;

for (const storyPath of storyPaths) {
  const story = JSON.parse(readFileSync(storyPath, 'utf8'));
  const {errors, warnings} = validate(story);
  if (errors.length) hasError = true;
  const report = {
    story: story.meta?.id || storyPath,
    scenes: (story.scenes || []).map((s) => ({
      id: s.id,
      durationSec: s.durationSec,
      environment: s.environment,
      effects: s.effects,
      actors: (s.actors || []).map((a) => a.asset + (a.fallback ? ` (fallback ${a.fallback})` : '')),
    })),
    totalDurationSec: (story.scenes || []).reduce((a, s) => a + (s.durationSec || 0), 0),
    validation: {errors, warnings},
    video: null,
    verdict: errors.length ? 'FAIL - fix validation errors' : 'PASS input gate; visual/human gate still required',
  };
  if (videoPath && existsSync(videoPath)) {
    try {
      const out = execFileSync(ffprobe, [
        '-v', 'error', '-show_entries', 'format=duration,size',
        '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', videoPath,
      ], {encoding: 'utf8'});
      report.video = {...JSON.parse(out), bytes: statSync(videoPath).size};
    } catch (e) {
      report.video = {error: String(e.message)};
    }
  }
  reports.push(report);
}

console.log(JSON.stringify(reports.length === 1 ? reports[0] : reports, null, 2));
process.exit(hasError ? 1 : 0);
