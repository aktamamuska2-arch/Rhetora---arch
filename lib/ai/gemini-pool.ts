import {
  classifyTokenFormat,
  getGeminiLegacyPoolStatus,
  getProviderPool,
  getServerProviderKeys,
  parseProviderKeyPoolFromEnv,
  parseRetryDelayMs,
  ZeroWaitProviderPool,
  type PoolCallResult,
  type PoolExecutionError,
  type PoolFailureKind,
  type PoolKeyEntry,
} from './provider-pool';
import {
  GEMINI_TIER_FALLBACK_ORDER,
  GEMINI_TIER_MODELS,
  resolveGeminiModelForTask,
  resolveGenerationModelTier,
  type GeminiKeyFormat,
  type GeminiPoolStatusSnapshot,
  type GeminiTaskWeight,
  type GeminiTierDescriptor,
  type GeminiTierModel,
  type SlotModelStatus,
} from './tiers';

export {
  GEMINI_TIER_FALLBACK_ORDER,
  GEMINI_TIER_MODELS,
  parseRetryDelayMs,
  resolveGeminiModelForTask,
  resolveGenerationModelTier,
  type GeminiKeyFormat,
  type GeminiPoolStatusSnapshot,
  type GeminiTaskWeight,
  type GeminiTierDescriptor,
  type GeminiTierModel,
  type PoolCallResult,
  type PoolExecutionError,
  type PoolFailureKind,
  type SlotModelStatus,
};

export type GeminiPoolKeyEntry = PoolKeyEntry;

export function classifyGeminiKeyFormat(rawKey: string): GeminiKeyFormat | null {
  return classifyTokenFormat(rawKey);
}

export function parseGeminiKeyPoolFromEnv(
  env: Record<string, string | undefined> = process.env
): GeminiPoolKeyEntry[] {
  return parseProviderKeyPoolFromEnv('gemini', env);
}

export class GeminiZeroWaitPool extends ZeroWaitProviderPool {
  public async executeGemini<T>(opts: {
    keys: PoolKeyEntry[];
    preferredModel: string;
    allowModelFallback?: boolean;
    nowFn?: () => number;
    classifyError: (err: unknown) => { kind: PoolFailureKind; message: string };
    run: (key: PoolKeyEntry, model: string) => Promise<T>;
  }): Promise<PoolCallResult<T>> {
    const preferred = opts.preferredModel.trim() || 'gemini-helium';
    const tierFallback = GEMINI_TIER_FALLBACK_ORDER[preferred as GeminiTierModel];
    const models = opts.allowModelFallback && tierFallback ? [...tierFallback] : [preferred];
    return super.execute({
      keys: opts.keys,
      models,
      nowFn: opts.nowFn,
      classifyError: opts.classifyError,
      run: opts.run,
    });
  }
}

export const sharedGeminiPool = getProviderPool('gemini');

export function getServerGeminiKeys(): GeminiPoolKeyEntry[] {
  return getServerProviderKeys('gemini');
}

export function getServerGeminiPoolStatus(): GeminiPoolStatusSnapshot {
  return getGeminiLegacyPoolStatus();
}
