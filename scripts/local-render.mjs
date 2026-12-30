#!/usr/bin/env node
// Local laptop render helper (GPU route).
//
// Usage:
//   node scripts/local-render.mjs still      -> gate still, frame 150
//   node scripts/local-render.mjs motion3s   -> 3s motion test, frames 0-89
//   node scripts/local-render.mjs video10s   -> full 10s video, frames 0-299
//
// All run Remotion with --gl=angle (local GPU) and then the full
// blank/blue frame scan (tools/blank-scan.py). The scan must pass;
// one blank frame fails the command. The absolute output path is
// printed at the end.
//
// --gl=swangle is ONLY for GitHub Actions (no GPU there). Never use
// swangle locally: it is slow and was the source of intermittent
// blank/blue frames.
import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

const mode = process.argv[2];
const comp = process.argv[3] || 'MountainJeep';
if (mode !== 'still' && mode !== 'motion3s' && mode !== 'video10s') {
  console.error('Usage: node scripts/local-render.mjs still|motion3s|video10s [CompositionId]');
  process.exit(2);
}

const isWindows = process.platform === 'win32';
const npx = isWindows ? 'npx.cmd' : 'npx';

mkdirSync('out', {recursive: true});

const slug = comp.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const output =
  mode === 'still'
    ? `out/gate-still-${slug}-local.png`
    : mode === 'motion3s'
      ? `out/${slug}-3s-local.mp4`
      : `out/${slug}-10s-local.mp4`;

const remotionArgs =
  mode === 'still'
    ? [
        'remotion', 'still', 'src/index.ts', comp, output,
        '--frame=150', '--gl=angle', '--concurrency=1',
        '--timeout=180000', '--overwrite',
      ]
    : [
        'remotion', 'render', 'src/index.ts', comp, output,
        mode === 'motion3s' ? '--frames=0-89' : '--frames=0-299',
        '--gl=angle', '--concurrency=1',
        '--codec=h264', '--crf=16', '--x264-preset=medium', '--overwrite',
      ];

console.log(`> ${npx} ${remotionArgs.join(' ')}`);
const render = spawnSync(npx, remotionArgs, {stdio: 'inherit', shell: isWindows});
if (render.status !== 0) {
  console.error(`Render failed (exit ${render.status}).`);
  process.exit(render.status ?? 1);
}

// Blank/blue scan of EVERY frame (still = the one image).
// Needs Python 3 + Pillow, and ffmpeg on PATH for video scans.
const pythonCandidates = isWindows ? ['python', 'py', 'python3'] : ['python3', 'python'];
let scanned = false;
for (const python of pythonCandidates) {
  const probe = spawnSync(python, ['--version'], {stdio: 'ignore', shell: isWindows});
  if (probe.status !== 0) continue;
  console.log(`> ${python} tools/blank-scan.py ${output}`);
  const scan = spawnSync(python, ['tools/blank-scan.py', output], {
    stdio: 'inherit',
    shell: isWindows,
  });
  if (scan.status !== 0) {
    console.error('BLANK SCAN FAIL: output has blank/blue frame(s). Do not use it.');
    process.exit(scan.status ?? 1);
  }
  scanned = true;
  break;
}
if (!scanned) {
  console.error(
    'Python 3 not found, blank scan could not run. ' +
      'Install Python 3 + Pillow (pip install pillow) and ffmpeg, then re-run.',
  );
  process.exit(1);
}

console.log(`OUTPUT: ${resolve(output)}`);
