import {join} from 'node:path';
import {MANIFEST_SCHEMA} from '../schemas/schemas.js';
import {
  ENGINE_VERSION,
  Manifest,
  PipelineEvent,
  STAGE_ORDER,
  StageManifestEntry,
  StageName,
} from '../schemas/types.js';
import {readJsonIfExists, stageArtifactFileName, writeJsonAtomic} from './cache.js';

export function manifestPath(runDir: string): string {
  return join(runDir, 'manifest.json');
}

function emptyStageEntry(stage: StageName): StageManifestEntry {
  return {
    stage,
    stage_key: '',
    status: 'PENDING',
    artifact_file: stageArtifactFileName(stage),
    input_hash: '',
    output_hash: null,
    started_at: null,
    completed_at: null,
    duration_ms: 0,
    cache_hit: false,
    tokens_in: 0,
    tokens_out: 0,
    cost_usd: 0,
    error: null,
    validation_passed: null,
  };
}

export function loadOrInitManifest(
  runDir: string,
  runId: string,
  preset: string,
  scriptHash: string,
): Manifest {
  const existing = readJsonIfExists<Manifest>(manifestPath(runDir));
  if (existing && existing.run_id === runId && existing.engine_version === ENGINE_VERSION) {
    return existing;
  }
  const now = new Date().toISOString();
  const stages = {} as Record<StageName, StageManifestEntry>;
  for (const s of STAGE_ORDER) {
    stages[s] = emptyStageEntry(s);
  }
  const manifest: Manifest = {
    schema_version: '1.0',
    run_id: runId,
    engine_version: ENGINE_VERSION,
    preset,
    script_hash: scriptHash,
    created_at: now,
    updated_at: now,
    stages,
    totals: {
      recomputed_stages: 0,
      cache_hits: 0,
      duration_ms: 0,
      tokens_in: 0,
      tokens_out: 0,
      cost_usd: 0,
    },
  };
  saveManifest(runDir, manifest);
  return manifest;
}

export function saveManifest(runDir: string, manifest: Manifest): void {
  manifest.updated_at = new Date().toISOString();
  let recomputed = 0;
  let cacheHits = 0;
  let totalMs = 0;
  let tokensIn = 0;
  let tokensOut = 0;
  let cost = 0;
  for (const s of STAGE_ORDER) {
    const e = manifest.stages[s];
    if (e.status === 'COMPLETED') {
      if (e.cache_hit) cacheHits++;
      else recomputed++;
    }
    totalMs += e.duration_ms;
    tokensIn += e.tokens_in;
    tokensOut += e.tokens_out;
    cost += e.cost_usd;
  }
  manifest.totals = {
    recomputed_stages: recomputed,
    cache_hits: cacheHits,
    duration_ms: totalMs,
    tokens_in: tokensIn,
    tokens_out: tokensOut,
    cost_usd: Number(cost.toFixed(6)),
  };
  writeJsonAtomic(manifestPath(runDir), manifest, MANIFEST_SCHEMA);
}

export function logEvent(event: PipelineEvent, sink?: (e: PipelineEvent) => void): void {
  if (sink) {
    sink(event);
  } else {
    process.stdout.write(JSON.stringify(event) + '\n');
  }
}
