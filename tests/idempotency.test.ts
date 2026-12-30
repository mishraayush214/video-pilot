import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {runPipeline} from '../src/pipeline/runner.js';
import {STAGE_ORDER} from '../src/schemas/types.js';
import {computeRunId, writeJsonAtomic} from '../src/state/cache.js';
import {HOOKS_SCHEMA} from '../src/schemas/schemas.js';
import {assertIdempotentManifest} from '../src/validators/checks.js';

const SAMPLE_SCRIPT = `
Ruko! Gulmarg, subah 6 baje, barf par jeep achanak phisal gayi!
Tyre ice par ghumte rahe aur driver Arjun ne sans rok li.
Door se thandi hawa chal rahi thi aur pahadon par sirf gehra fog tha.
Achanak Arjun ne steering ulta ghumaya — aur jeep seedhi track par nikal gayi!
`;

function withTempDir(fn: (dir: string) => Promise<void>) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'video-pilot-test-'));
    try {
      await fn(dir);
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  };
}

test('computeRunId is deterministic across whitespace differences', () => {
  const a = computeRunId('Hello   world.\r\n\r\nNext line.', 'short-form-viral');
  const b = computeRunId('Hello world.\n\nNext line.', 'short-form-viral');
  const c = computeRunId('Hello world.\n\nNext line.', 'mid-form-explainer');
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test('safe rerun achieves 100% cache hit and identical manifest output hashes', withTempDir(async (runsRoot) => {
  const first = await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    onEvent: () => {},
  });
  assert.equal(first.blueprint.validation.verdict, 'PASS');
  assert.equal(first.manifest.totals.recomputed_stages, STAGE_ORDER.length);
  assert.equal(first.manifest.totals.cache_hits, 0);

  const second = await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    resume: true,
    onEvent: () => {},
  });
  const check = assertIdempotentManifest(first.manifest, second.manifest);
  assert.equal(check.passed, true, check.message);
  assert.equal(second.manifest.totals.recomputed_stages, 0);
  assert.equal(second.manifest.totals.cache_hits, STAGE_ORDER.length);
}));

test('resume after failure skips already completed stages', withTempDir(async (runsRoot) => {
  await assert.rejects(
    () => runPipeline({
      rawScript: SAMPLE_SCRIPT,
      presetName: 'short-form-viral',
      runsRoot,
      failOnStage: '04_characters',
      onEvent: () => {},
    }),
    /Injected failure at stage 04_characters/,
  );

  const resumed = await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    resume: true,
    onEvent: () => {},
  });
  assert.equal(resumed.blueprint.validation.verdict, 'PASS');
  assert.equal(resumed.manifest.stages['01_ingest'].cache_hit, true);
  assert.equal(resumed.manifest.stages['02_hooks'].cache_hit, true);
  assert.equal(resumed.manifest.stages['03_narration'].cache_hit, true);
  assert.equal(resumed.manifest.stages['04_characters'].cache_hit, false);
  assert.equal(resumed.manifest.stages['07_validate'].status, 'COMPLETED');
}));

test('selective invalidation via --from-stage and --force-stage recomputes only target and downstream', withTempDir(async (runsRoot) => {
  await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    onEvent: () => {},
  });

  const fromNarration = await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    fromStage: '03_narration',
    onEvent: () => {},
  });
  assert.equal(fromNarration.manifest.stages['01_ingest'].cache_hit, true);
  assert.equal(fromNarration.manifest.stages['02_hooks'].cache_hit, true);
  assert.equal(fromNarration.manifest.stages['03_narration'].cache_hit, false);
  assert.equal(fromNarration.manifest.stages['06_shotlist'].cache_hit, false);
  assert.equal(fromNarration.manifest.stages['07_validate'].cache_hit, false);

  const forceAmbience = await runPipeline({
    rawScript: SAMPLE_SCRIPT,
    presetName: 'short-form-viral',
    runsRoot,
    forceStage: '05_ambience',
    onEvent: () => {},
  });
  assert.equal(forceAmbience.manifest.stages['01_ingest'].cache_hit, true);
  assert.equal(forceAmbience.manifest.stages['04_characters'].cache_hit, true);
  assert.equal(forceAmbience.manifest.stages['05_ambience'].cache_hit, false);
  assert.equal(forceAmbience.manifest.stages['06_shotlist'].cache_hit, false);
  assert.equal(forceAmbience.manifest.stages['07_validate'].cache_hit, false);
}));

test('atomic write rejects invalid schema without writing corrupted output', withTempDir(async (runsRoot) => {
  const target = join(runsRoot, 'bad_hooks.json');
  assert.throws(
    () => writeJsonAtomic(target, {schema_version: '1.0', hooks: []}, HOOKS_SCHEMA),
    /Schema validation failed/,
  );
}));
