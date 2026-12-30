import {
  AmbienceArtifact,
  CharacterBibleArtifact,
  HooksArtifact,
  NarrationArtifact,
  NormalizedScriptArtifact,
  ShotlistArtifact,
  StylePreset,
  ValidationReportArtifact,
} from '../schemas/types.js';
import {runDeterministicChecks} from '../validators/checks.js';

export async function runValidateStage(params: {
  runId: string;
  preset: StylePreset;
  script: NormalizedScriptArtifact;
  hooks: HooksArtifact;
  narration: NarrationArtifact;
  characters: CharacterBibleArtifact;
  ambience: AmbienceArtifact;
  shotlist: ShotlistArtifact;
}): Promise<{data: ValidationReportArtifact; meta: {tokens_in: number; tokens_out: number; cost_usd: number}}> {
  const report = runDeterministicChecks(params);
  return {
    data: report,
    meta: {tokens_in: 0, tokens_out: 0, cost_usd: 0},
  };
}
