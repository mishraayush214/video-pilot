import {MediaPromptAsset, ProviderAdapters, TtsEstimate} from '../schemas/types.js';
import {sha256, stableStringify} from '../state/cache.js';

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const maxRetries = opts.maxRetries ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 120;
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) break;
      const delay = baseDelayMs * Math.pow(2, attempt);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

export function createMockProviders(): ProviderAdapters {
  return {
    llm: {
      name: 'mock-deterministic-llm',
      async generateStructured<T>(task: string, input: unknown, build: () => T) {
        return withRetry(async () => {
          const data = build();
          const inChars = stableStringify(input).length;
          const outChars = stableStringify(data).length;
          const tokens_in = Math.max(12, Math.ceil(inChars / 4));
          const tokens_out = Math.max(24, Math.ceil(outChars / 4));
          // Mock adapter reports zero API cost while tracking synthetic token counts for budgeting.
          return {
            data,
            meta: {
              tokens_in,
              tokens_out,
              cost_usd: 0,
            },
          };
        }, {maxRetries: 2, baseDelayMs: 50});
      },
    },
    tts: {
      name: 'mock-tts-estimator',
      async estimateDuration(text: string, wpm: number, voiceId: string): Promise<TtsEstimate> {
        const cleanWords = text
          .replace(/\[pause:\s*[\d.]+s\]/gi, ' ')
          .replace(/\[breath\]/gi, ' ')
          .replace(/\*/g, '')
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
        let pauseSec = 0;
        const matches = text.matchAll(/\[pause:\s*([\d.]+)s\]/gi);
        for (const m of matches) pauseSec += Number(m[1]);
        const breaths = (text.match(/\[breath\]/gi) ?? []).length;
        pauseSec += breaths * 0.18;
        const speechSec = (cleanWords / Math.max(80, wpm)) * 60;
        return {
          duration_sec: Number((speechSec + pauseSec).toFixed(2)),
          provider: 'mock-tts-estimator',
          voice_id: voiceId,
          mock: true,
        };
      },
    },
    media: {
      name: 'mock-media-prompt-adapter',
      async prepareShotPrompt(shotId: string, prompt: string): Promise<MediaPromptAsset> {
        const hash = sha256(`${shotId}|${prompt}`).slice(0, 12);
        return {
          shot_id: shotId,
          prompt,
          provider: 'mock-media-prompt-adapter',
          mock: true,
          artifact_ref: `local-mock://${shotId}-${hash}`,
        };
      },
    },
  };
}
