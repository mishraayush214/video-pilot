#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {STAGE_ORDER, StageName} from '../schemas/types.js';
import {runPipeline} from './runner.js';

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const k = tok.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        out[k] = next;
        i++;
      } else {
        out[k] = true;
      }
    }
  }
  return out;
}

function asStage(val: string | boolean | undefined, flag: string): StageName | undefined {
  if (!val || typeof val !== 'string') return undefined;
  if (!STAGE_ORDER.includes(val as StageName)) {
    throw new Error(`Invalid ${flag} value "${val}". Valid stages: ${STAGE_ORDER.join(', ')}`);
  }
  return val as StageName;
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (command !== 'run') {
    console.error('Usage: pilot run --script <path> --preset <name> [--resume] [--from-stage <stage>] [--force-stage <stage>] [--self-test] [--runs-dir <dir>]');
    process.exit(2);
  }
  const args = parseArgs(rest);
  const scriptPath = args.script;
  const presetName = (typeof args.preset === 'string' ? args.preset : 'short-form-viral');
  if (typeof scriptPath !== 'string') {
    console.error('ERROR: --script <path> is required');
    process.exit(2);
  }
  const rawScript = readFileSync(scriptPath, 'utf8');
  const result = await runPipeline({
    rawScript,
    presetName,
    runsRoot: typeof args['runs-dir'] === 'string' ? args['runs-dir'] : undefined,
    resume: Boolean(args.resume),
    fromStage: asStage(args['from-stage'], '--from-stage'),
    forceStage: asStage(args['force-stage'], '--force-stage'),
    selfTest: Boolean(args['self-test']),
  });

  if (result.blueprint.validation.verdict !== 'PASS') {
    console.error(`VALIDATION FAIL: ${result.blueprint.validation.error_count} error(s)`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
