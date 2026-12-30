import {join} from 'node:path';
import {STAGE_SCHEMAS, validateSchema} from '../schemas/schemas.js';
import {
  AmbienceArtifact,
  CharacterBibleArtifact,
  ENGINE_VERSION,
  HooksArtifact,
  Manifest,
  NarrationArtifact,
  NormalizedScriptArtifact,
  PipelineEvent,
  ProviderAdapters,
  STAGE_ORDER,
  ShotlistArtifact,
  StageName,
  ValidationReportArtifact,
  VideoBlueprintArtifact,
} from '../schemas/types.js';
import {
  computeRunId,
  computeStageKey,
  normalizeForHash,
  readJsonIfExists,
  sha256,
  stableStringify,
  stageArtifactPath,
  writeJsonAtomic,
} from '../state/cache.js';
import {loadOrInitManifest, logEvent, saveManifest} from '../state/manifest.js';
import {assertIdempotentManifest} from '../validators/checks.js';
import {runIngestStage} from './01_ingest.js';
import {runHooksStage} from './02_hooks.js';
import {runNarrationStage} from './03_narration.js';
import {runCharactersStage} from './04_characters.js';
import {runAmbienceStage} from './05_ambience.js';
import {runShotlistStage} from './06_shotlist.js';
import {runValidateStage} from './07_validate.js';
import {writeFinalDeliverables} from './director_sheet.js';
import {resolvePreset} from './presets.js';
import {createMockProviders} from './providers.js';

export interface RunOptions {
  rawScript: string;
  presetName: string;
  runsRoot?: string;
  resume?: boolean;
  fromStage?: StageName;
  forceStage?: StageName;
  selfTest?: boolean;
  providers?: ProviderAdapters;
  onEvent?: (e: PipelineEvent) => void;
  /** Test-only hook to simulate a stage failure cleanly before commit. */
  failOnStage?: StageName;
}

export interface RunResult {
  runId: string;
  runDir: string;
  manifest: Manifest;
  blueprint: VideoBlueprintArtifact;
  blueprintPath: string;
  directorSheetPath: string;
  idempotencyCheck?: {passed: boolean; message: string};
}

function shouldForceInvalidate(
  stage: StageName,
  fromStage?: StageName,
  forceStage?: StageName,
  alreadyInvalidated = false,
): boolean {
  if (alreadyInvalidated) return true;
  if (fromStage && STAGE_ORDER.indexOf(stage) >= STAGE_ORDER.indexOf(fromStage)) return true;
  if (forceStage && stage === forceStage) return true;
  return false;
}

export async function runPipeline(options: RunOptions): Promise<RunResult> {
  const preset = resolvePreset(options.presetName);
  const providers = options.providers ?? createMockProviders();
  const normalizedRaw = normalizeForHash(options.rawScript);
  const scriptHash = sha256(normalizedRaw);
  const runId = computeRunId(normalizedRaw, preset.name, ENGINE_VERSION);
  const runsRoot = options.runsRoot ?? join(process.cwd(), 'runs');
  const runDir = join(runsRoot, runId);
  const manifest = loadOrInitManifest(runDir, runId, preset.name, scriptHash);

  let downstreamInvalidated = false;

  const execStage = async <T>(
    stage: StageName,
    inputObj: unknown,
    compute: () => Promise<{data: T; meta: {tokens_in: number; tokens_out: number; cost_usd: number}}>,
  ): Promise<T> => {
    const inputHash = sha256(stableStringify(inputObj));
    const stageKey = computeStageKey(runId, stage, inputHash);
    const outPath = stageArtifactPath(runDir, stage);
    const entry = manifest.stages[stage];
    const forced = shouldForceInvalidate(stage, options.fromStage, options.forceStage, downstreamInvalidated);

    // Content-addressed cache lookup: reuse only if COMPLETED, matching stage_key, file valid.
    if (!forced && entry.status === 'COMPLETED' && entry.stage_key === stageKey) {
      const cached = readJsonIfExists<T>(outPath);
      if (cached !== null) {
        const schemaErrs = validateSchema(cached, STAGE_SCHEMAS[stage]);
        if (schemaErrs.length === 0) {
          entry.cache_hit = true;
          entry.duration_ms = 0;
          saveManifest(runDir, manifest);
          logEvent({
            ts: new Date().toISOString(),
            run_id: runId,
            stage,
            stage_key: stageKey,
            cache_hit: true,
            duration_ms: 0,
            status: 'COMPLETED',
          }, options.onEvent);
          return cached;
        }
      }
    }

    // Once a stage is forced or recomputed, downstream stages must re-evaluate.
    if (forced || entry.stage_key !== stageKey) {
      downstreamInvalidated = true;
    }

    const t0 = Date.now();
    entry.stage_key = stageKey;
    entry.input_hash = inputHash;
    entry.status = 'RUNNING';
    entry.cache_hit = false;
    entry.started_at = new Date().toISOString();
    entry.error = null;
    saveManifest(runDir, manifest);

    try {
      if (options.failOnStage === stage) {
        throw new Error(`Injected failure at stage ${stage}`);
      }
      const {data, meta} = await compute();
      const outputHash = writeJsonAtomic(outPath, data, STAGE_SCHEMAS[stage]);
      const durMs = Date.now() - t0;

      entry.status = 'COMPLETED';
      entry.output_hash = outputHash;
      entry.completed_at = new Date().toISOString();
      entry.duration_ms = durMs;
      entry.tokens_in = meta.tokens_in;
      entry.tokens_out = meta.tokens_out;
      entry.cost_usd = meta.cost_usd;
      entry.validation_passed = stage === '07_validate'
        ? (data as ValidationReportArtifact).verdict === 'PASS'
        : true;
      saveManifest(runDir, manifest);

      logEvent({
        ts: new Date().toISOString(),
        run_id: runId,
        stage,
        stage_key: stageKey,
        cache_hit: false,
        duration_ms: durMs,
        status: 'COMPLETED',
      }, options.onEvent);
      return data;
    } catch (err) {
      const durMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : String(err);
      entry.status = 'FAILED';
      entry.duration_ms = durMs;
      entry.error = msg;
      entry.validation_passed = false;
      saveManifest(runDir, manifest);

      logEvent({
        ts: new Date().toISOString(),
        run_id: runId,
        stage,
        stage_key: stageKey,
        cache_hit: false,
        duration_ms: durMs,
        status: 'FAILED',
        message: msg,
      }, options.onEvent);
      throw err;
    }
  };

  // Strict DAG execution (01 -> 02 -> 03 -> 04/05 -> 06 -> 07)
  const script = await execStage<NormalizedScriptArtifact>(
    '01_ingest',
    {scriptHash, preset: preset.name},
    () => runIngestStage(runId, options.rawScript, preset, providers),
  );

  const hooks = await execStage<HooksArtifact>(
    '02_hooks',
    {script_hash: manifest.stages['01_ingest'].output_hash, preset: preset.name},
    () => runHooksStage(runId, script, preset, providers),
  );

  const narration = await execStage<NarrationArtifact>(
    '03_narration',
    {
      script_hash: manifest.stages['01_ingest'].output_hash,
      hooks_hash: manifest.stages['02_hooks'].output_hash,
      preset: preset.name,
    },
    () => runNarrationStage(runId, script, hooks, preset, providers),
  );

  // 04_characters and 05_ambience are independent once 01_ingest completes.
  const characters = await execStage<CharacterBibleArtifact>(
    '04_characters',
    {script_hash: manifest.stages['01_ingest'].output_hash},
    () => runCharactersStage(runId, script, providers),
  );

  const ambience = await execStage<AmbienceArtifact>(
    '05_ambience',
    {script_hash: manifest.stages['01_ingest'].output_hash},
    () => runAmbienceStage(runId, script, providers),
  );

  const shotlist = await execStage<ShotlistArtifact>(
    '06_shotlist',
    {
      hooks_hash: manifest.stages['02_hooks'].output_hash,
      narration_hash: manifest.stages['03_narration'].output_hash,
      characters_hash: manifest.stages['04_characters'].output_hash,
      ambience_hash: manifest.stages['05_ambience'].output_hash,
      preset: preset.name,
    },
    () => runShotlistStage(runId, hooks, narration, characters, ambience, preset, providers),
  );

  const validation = await execStage<ValidationReportArtifact>(
    '07_validate',
    {
      script_hash: manifest.stages['01_ingest'].output_hash,
      hooks_hash: manifest.stages['02_hooks'].output_hash,
      narration_hash: manifest.stages['03_narration'].output_hash,
      characters_hash: manifest.stages['04_characters'].output_hash,
      ambience_hash: manifest.stages['05_ambience'].output_hash,
      shotlist_hash: manifest.stages['06_shotlist'].output_hash,
      preset: preset.name,
    },
    () => runValidateStage({runId, preset, script, hooks, narration, characters, ambience, shotlist}),
  );

  const blueprint: VideoBlueprintArtifact = {
    schema_version: '1.0',
    run_id: runId,
    engine_version: ENGINE_VERSION,
    preset,
    normalized_script: script,
    hooks,
    narration,
    character_bible: characters,
    ambience,
    shotlist,
    validation,
  };

  const {blueprintPath, directorSheetPath} = writeFinalDeliverables(runDir, blueprint);

  let idempotencyCheck: {passed: boolean; message: string} | undefined;
  if (options.selfTest) {
    const firstSnapshot = structuredClone(manifest);
    const secondRun = await runPipeline({
      rawScript: options.rawScript,
      presetName: options.presetName,
      runsRoot,
      resume: true,
      providers,
      onEvent: options.onEvent,
    });
    idempotencyCheck = assertIdempotentManifest(firstSnapshot, secondRun.manifest);
    logEvent({
      ts: new Date().toISOString(),
      run_id: runId,
      stage: 'pipeline',
      stage_key: runId,
      cache_hit: idempotencyCheck.passed,
      duration_ms: 0,
      status: idempotencyCheck.passed ? 'SELF_TEST_PASS' : 'SELF_TEST_FAIL',
      message: idempotencyCheck.message,
    }, options.onEvent);
    if (!idempotencyCheck.passed) {
      throw new Error(idempotencyCheck.message);
    }
  }

  return {
    runId,
    runDir,
    manifest,
    blueprint,
    blueprintPath,
    directorSheetPath,
    idempotencyCheck,
  };
}
