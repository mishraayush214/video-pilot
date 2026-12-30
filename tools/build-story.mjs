#!/usr/bin/env node
// Idempotent one-command story builder: validate -> audio (skip if up-to-date) -> render -> grade -> QC.
// Usage: node tools/build-story.mjs <stories/<id>/story.json> [out.mp4] [--still] [--no-render] [--grade] [--gl=swangle|angle]
// The render step changes only --props; engine code is identical per story.
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {validate} from './validate-story.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const pos = args.filter((a) => !a.startsWith('--'));
const storyPath = pos[0];
if (!storyPath) {
  console.error('Usage: node tools/build-story.mjs <story.json> [out.mp4] [--still] [--no-render] [--grade] [--gl=swangle|angle]');
  process.exit(2);
}

const story = JSON.parse(readFileSync(storyPath, 'utf8'));
const id = story.meta.id;
const isStill = flags.has('--still');
const noRender = flags.has('--no-render');
const doGrade = flags.has('--grade');
const glFlag = args.find((a) => a.startsWith('--gl=')) || '--gl=swangle';
const out = pos[1] || (isStill ? `out/${id}-still.png` : `out/${id}.mp4`);

const {errors, warnings} = validate(story);
warnings.forEach((w) => console.warn('WARN:', w));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const run = (cmd, cmdArgs) => {
  console.log('+', cmd, cmdArgs.join(' '));
  execFileSync(cmd, cmdArgs, {stdio: 'inherit'});
};

function findFfmpeg() {
  for (const cand of [
    'ffmpeg',
    'node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg',
    'node_modules/@remotion/compositor-linux-x64-musl/ffmpeg',
  ]) {
    try {
      execFileSync(cand, ['-version'], {stdio: 'ignore'});
      return cand;
    } catch {}
  }
  return null;
}

// Idempotent audio check: hash TTS text + voice + env + durations.
const audioDir = join('public', 'audio', id);
const wavs = [
  join('public', story.audio.narration),
  join('public', story.audio.sfx),
  join('public', story.audio.music),
];
const allAudioPresent = wavs.every((p) => existsSync(p));
const audioFingerprint = createHash('sha256')
  .update(JSON.stringify({
    voice: story.voice,
    scenes: story.scenes.map((s) => ({
      id: s.id,
      durationSec: s.durationSec,
      environment: s.environment,
      narrationTts: s.narrationTts,
    })),
  }))
  .digest('hex')
  .slice(0, 16);
const hashFile = join(audioDir, '.audio-hash');
const prevHash = existsSync(hashFile) ? readFileSync(hashFile, 'utf8').trim() : '';

const t0 = Date.now();
if (allAudioPresent && (prevHash === audioFingerprint || !prevHash)) {
  console.log(`+ audio up-to-date (${id}, ${wavs.length} wavs present) — skipping synthesis`);
  if (!prevHash && existsSync(audioDir)) writeFileSync(hashFile, audioFingerprint + '\n');
} else {
  const canKokoro = spawnSync('python3', ['-c', 'import numpy, kokoro_onnx'], {stdio: 'ignore'}).status === 0;
  if (canKokoro) {
    run('python3', ['tools/audio.py', storyPath]);
    if (existsSync(audioDir)) writeFileSync(hashFile, audioFingerprint + '\n');
  } else if (allAudioPresent) {
    console.warn(`WARN: narrationTts changed for ${id}, but local Kokoro/numpy is unavailable; using existing wavs.`);
  } else {
    console.error(`ERROR: missing audio wavs for ${id} and no local TTS engine (kokoro_onnx + numpy) available.`);
    console.error('Run TTS synthesis (tools/audio.py with KOKORO_DIR, or CI tts-narration workflow) first.');
    process.exit(1);
  }
}

if (noRender) {
  console.log(JSON.stringify({story: id, validated: true, audioReady: allAudioPresent, skippedRender: true}));
  process.exit(0);
}

mkdirSync('out', {recursive: true});
const propsPath = `out/${id}.props.json`;
writeFileSync(propsPath, JSON.stringify({story}));

if (isStill) {
  run('npx', [
    'remotion', 'still', 'src/index.ts', 'Story', out,
    `--props=${propsPath}`, '--frame=15', glFlag, '--timeout=180000', '--overwrite',
  ]);
  run('python3', ['tools/blank-scan.py', out]);
} else {
  const rawOut = doGrade ? `out/${id}-raw.mp4` : out;
  run('npx', [
    'remotion', 'render', 'src/index.ts', 'Story', rawOut,
    `--props=${propsPath}`, glFlag, '--concurrency=2', '--timeout=180000',
    '--codec=h264', '--crf=15', '--x264-preset=fast', '--overwrite',
  ]);
  if (doGrade) {
    const ffmpeg = findFfmpeg();
    if (!ffmpeg) {
      console.error('ERROR: --grade requested but ffmpeg not found');
      process.exit(1);
    }
    run(ffmpeg, [
      '-v', 'error', '-y', '-i', rawOut,
      '-vf', "scale=1080:1920:flags=lanczos,curves=m='0/0 0.25/0.21 0.5/0.5 0.75/0.79 1/1',eq=saturation=1.18:contrast=1.08:gamma=1.0:brightness=0.01,colorbalance=rs=-0.02:bs=0.03:rh=0.04:bh=-0.03,unsharp=5:5:1.10:5:5:0.0,vignette=PI/8,noise=alls=1:allf=t+u,format=yuv420p",
      '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-c:a', 'copy', out,
    ]);
  }
  run('python3', ['tools/qc-video.py', out]);
}

const renderSec = Math.round((Date.now() - t0) / 1000);
console.log(JSON.stringify({story: id, out, totalSec: renderSec}));
