import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {JsonSchema, validateSchema} from '../schemas/schemas.js';
import {ENGINE_VERSION, StageName} from '../schemas/types.js';

export function sha256(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

export function normalizeForHash(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableStringify(obj[k])).join(',') + '}';
}

export function computeRunId(normalizedScript: string, presetName: string, engineVersion = ENGINE_VERSION): string {
  return sha256(`${normalizeForHash(normalizedScript)}|${engineVersion}|${presetName}`).slice(0, 16);
}

export function computeStageKey(runId: string, stage: StageName, stageInputHash: string): string {
  return sha256(`${runId}|${stage}|${stageInputHash}`);
}

export function writeTextAtomic(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), {recursive: true});
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, content, 'utf8');
  renameSync(tmpPath, filePath);
}

export function writeJsonAtomic(filePath: string, data: unknown, schema?: JsonSchema): string {
  if (schema) {
    const errors = validateSchema(data, schema);
    if (errors.length > 0) {
      throw new Error(`Schema validation failed before atomic write (${filePath}):\n  - ${errors.join('\n  - ')}`);
    }
  }
  const serialized = JSON.stringify(data, null, 2) + '\n';
  writeTextAtomic(filePath, serialized);
  return sha256(serialized);
}

export function readJsonIfExists<T>(filePath: string): T | null {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function stageArtifactPath(runDir: string, stage: StageName): string {
  const fileMap: Record<StageName, string> = {
    '01_ingest': 'normalized_script.json',
    '02_hooks': 'hooks.json',
    '03_narration': 'narration.json',
    '04_characters': 'character_bible.json',
    '05_ambience': 'ambience.json',
    '06_shotlist': 'shotlist.json',
    '07_validate': 'validation_report.json',
  };
  return join(runDir, fileMap[stage]);
}

export function stageArtifactFileName(stage: StageName): string {
  const fileMap: Record<StageName, string> = {
    '01_ingest': 'normalized_script.json',
    '02_hooks': 'hooks.json',
    '03_narration': 'narration.json',
    '04_characters': 'character_bible.json',
    '05_ambience': 'ambience.json',
    '06_shotlist': 'shotlist.json',
    '07_validate': 'validation_report.json',
  };
  return fileMap[stage];
}
