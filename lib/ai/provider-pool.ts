import { createHash } from 'node:crypto';
import type { AIProviderId } from '@/lib/rhetora/types';
import {
  GEMINI_TIER_FALLBACK_ORDER,
  GEMINI_TIER_MODELS,
  MAX_FAILOVER_MODELS,
  MAX_POOL_KEYS,
  normalizeFailoverModels,
  type GeminiPoolStatusSnapshot,
  type GeminiTierModel,
  type KeyTokenFormat,
  type PoolAttemptTrace,
  type PoolRoutingStrategy,
  type ProviderPoolSlotSnapshot,
  type ProviderPoolStatusSnapshot,
  type SlotModelStatus,
} from './tiers';

export interface PoolKeyEntry {
  slot: number;
  fingerprint: string;
  format: KeyTokenFormat;
  apiKey: string;
}

export type PoolFailureKind = 'rate_limit' | 'quota_exhausted' | 'invalid_key' | 'model_access' | 'transient' | 'fatal';

export interface PoolExecutionError extends Error {
  code?: string;
  status?: number;
  attemptsTrace?: PoolAttemptTrace[];
}

export interface PoolCallResult<T> {
  value: T;
  modelUsed: string;
  slotUsed: number;
  keyFormat: KeyTokenFormat;
  failovers: number;
  modelFallbackUsed: boolean;
  attemptsTrace: PoolAttemptTrace[];
}

const PLACEHOLDER_TOKENS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'GEMINI_API_KEY',
  'MY_CUSTOM_OPENAI_API_KEY',
  'MY_ANTHROPIC_API_KEY',
  'MY_OPENAI_API_KEY',
  'REPLACE_ME',
  'PLACEHOLDER',
  'TEST_KEY',
  'KEY_1',
  'KEY_2',
  'KEY_3',
  'KEY_4',
  'KEY_5',
  'KEY_6',
]);

const AQ_KEY_PATTERN = /^AQ\.[A-Za-z0-9._-]{24,}$/;
const AIZA_KEY_PATTERN = /^AIza[A-Za-z0-9_-]{24,}$/;
const SK_ANT_PATTERN = /^sk-ant-[A-Za-z0-9._-]{20,}$/;
const SK_PATTERN = /^sk-[A-Za-z0-9._-]{18,}$/;

export function classifyTokenFormat(rawKey: string): KeyTokenFormat | null {
  const cleaned = rawKey.trim().replace(/^["']|["']$/g, '');
  if (!cleaned || cleaned.length < 16) return null;
  if (PLACEHOLDER_TOKENS.has(cleaned.toUpperCase()) || cleaned.startsWith('MY_')) {
    return null;
  }
  if (AQ_KEY_PATTERN.test(cleaned)) return 'aq_token';
  if (AIZA_KEY_PATTERN.test(cleaned)) return 'aiza_token';
  if (SK_ANT_PATTERN.test(cleaned)) return 'sk_ant_token';
  if (SK_PATTERN.test(cleaned)) return 'sk_token';
  if (/^[A-Za-z0-9._:/-]{16,}$/.test(cleaned)) return 'custom_token';
  return null;
}

function fingerprintKey(apiKey: string): string {
  return createHash('sha256').update(apiKey).digest('hex').slice(0, 12);
}

function splitTokens(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\r\n,;]+/g)
    .map((part) => part.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
}

const ENV_PREFIX_MAP: Record<AIProviderId, string> = {
  gemini: 'GEMINI',
  custom_openai: 'CUSTOM_OPENAI',
  anthropic: 'ANTHROPIC',
  openai: 'OPENAI',
};

/**
 * Parses up to MAX_POOL_KEYS (6) unique server-side API keys for a provider:
 * - <PREFIX>_API_KEY (single or comma/newline-separated)
 * - <PREFIX>_API_KEYS (comma/semicolon/newline-separated)
 * - <PREFIX>_API_KEY_1 .. <PREFIX>_API_KEY_6
 */
export function parseProviderKeyPoolFromEnv(
  provider: AIProviderId,
  env: Record<string, string | undefined> = process.env,
  maxKeys = MAX_POOL_KEYS
): PoolKeyEntry[] {
  const prefix = ENV_PREFIX_MAP[provider];
  const rawCandidates: string[] = [
    ...splitTokens(env[`${prefix}_API_KEY`]),
    ...splitTokens(env[`${prefix}_API_KEYS`]),
  ];

  for (let i = 1; i <= maxKeys; i++) {
    rawCandidates.push(...splitTokens(env[`${prefix}_API_KEY_${i}`]));
  }

  if (provider === 'gemini') {
    rawCandidates.push(...splitTokens(env.GOOGLE_API_KEY));
  }

  const seen = new Set<string>();
  const entries: PoolKeyEntry[] = [];

  for (const candidate of rawCandidates) {
    const format = classifyTokenFormat(candidate);
    if (!format) continue;
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    entries.push({
      slot: entries.length + 1,
      fingerprint: fingerprintKey(candidate),
      format,
      apiKey: candidate,
    });
    if (entries.length >= maxKeys) break;
  }

  return entries;
}

/**
 * Parses up to MAX_POOL_KEYS (6) user-supplied BYOK API keys for per-request
 * proxy calls without storing plaintext keys on the server.
 */
export function parseUserSuppliedApiKeys(
  raw: string | undefined | null,
  maxKeys = MAX_POOL_KEYS
): PoolKeyEntry[] {
  if (!raw) return [];
  const rawCandidates = splitTokens(raw);
  const seen = new Set<string>();
  const entries: PoolKeyEntry[] = [];

  for (const candidate of rawCandidates) {
    if (candidate.length < 8 || candidate.length > 512) continue;
    // eslint-disable-next-line no-control-regex
    if (/[\s\x00-\x1f\x7f]/.test(candidate)) continue;
    if (PLACEHOLDER_TOKENS.has(candidate.toUpperCase()) || candidate.startsWith('MY_')) {
      continue;
    }
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    const format = classifyTokenFormat(candidate) ?? 'custom_token';
    entries.push({
      slot: entries.length + 1,
      fingerprint: fingerprintKey(candidate),
      format,
      apiKey: candidate,
    });
    if (entries.length >= maxKeys) break;
  }

  return entries;
}

/**
 * Redacts any supplied API keys from error messages returned to the browser.
 */
export function sanitizeSecretFromText(text: string, keys: PoolKeyEntry[]): string {
  let out = text;
  for (const entry of keys) {
    if (entry.apiKey && out.includes(entry.apiKey)) {
      out = out.split(entry.apiKey).join('[REDACTED]');
    }
  }
  return out;
}

export function getServerDefaultBaseUrlFromEnv(
  env: Record<string, string | undefined> = process.env
): string {
  return env.CUSTOM_OPENAI_BASE_URL?.trim() || '';
}

export function getServerDefaultModelsFromEnv(
  provider: AIProviderId,
  env: Record<string, string | undefined> = process.env
): string[] {
  const prefix = ENV_PREFIX_MAP[provider];
  const raw = env[`${prefix}_MODELS`] ?? env[`${prefix}_DEFAULT_MODEL`];
  return normalizeFailoverModels(splitTokens(raw)).slice(0, MAX_FAILOVER_MODELS);
}

export function parseRetryDelayMs(errorMessage: string, defaultMs = 60_000): number {
  const secMatch = errorMessage.match(
    /retry(?:\s+in|\s+after|Delay["':\s]+)?\s*(\d+(?:\.\d+)?)\s*s/i
  );
  if (secMatch && secMatch[1]) {
    const ms = Math.ceil(Number(secMatch[1]) * 1000);
    if (Number.isFinite(ms) && ms > 0) {
      return Math.min(180_000, Math.max(10_000, ms));
    }
  }
  return defaultMs;
}

const INVALID_KEY_TTL_MS = 5 * 60_000;

export class ZeroWaitProviderPool {
  private readonly cooldowns = new Map<string, { until: number; reason: string }>();
  private readonly invalidKeys = new Map<string, number>();
  private readonly cursors = new Map<string, number>();
  private totalRequests = 0;
  private zeroWaitFailovers = 0;

  private cooldownKey(fingerprint: string, model: string): string {
    return `${fingerprint}::${model}`;
  }

  private pruneExpired(now: number): void {
    for (const [k, entry] of this.cooldowns.entries()) {
      if (entry.until <= now) {
        this.cooldowns.delete(k);
      }
    }
    for (const [fp, until] of this.invalidKeys.entries()) {
      if (until <= now) {
        this.invalidKeys.delete(fp);
      }
    }
  }

  public isSlotModelReady(fingerprint: string, model: string, now = Date.now()): boolean {
    const invalidUntil = this.invalidKeys.get(fingerprint);
    if (invalidUntil !== undefined) {
      if (invalidUntil > now) return false;
      this.invalidKeys.delete(fingerprint);
    }
    const cd = this.cooldowns.get(this.cooldownKey(fingerprint, model));
    if (!cd) return true;
    if (cd.until <= now) {
      this.cooldowns.delete(this.cooldownKey(fingerprint, model));
      return true;
    }
    return false;
  }

  public markModelCooldown(
    fingerprint: string,
    model: string,
    cooldownMs: number,
    reason: string,
    now = Date.now()
  ): void {
    this.cooldowns.set(this.cooldownKey(fingerprint, model), {
      until: now + Math.max(1_000, cooldownMs),
      reason,
    });
  }

  public markKeyInvalid(fingerprint: string, now = Date.now(), ttlMs = INVALID_KEY_TTL_MS): void {
    this.invalidKeys.set(fingerprint, now + Math.max(5_000, ttlMs));
  }

  public clearStateForKeys(fingerprints: string[]): void {
    const target = new Set(fingerprints);
    for (const fp of target) {
      this.invalidKeys.delete(fp);
    }
    for (const k of this.cooldowns.keys()) {
      const fp = k.split('::')[0];
      if (fp && target.has(fp)) {
        this.cooldowns.delete(k);
      }
    }
  }

  public getShortestCooldownSec(
    keys: PoolKeyEntry[],
    models: readonly string[],
    now = Date.now()
  ): number {
    this.pruneExpired(now);
    let minMs = Infinity;
    for (const key of keys) {
      if ((this.invalidKeys.get(key.fingerprint) ?? 0) > now) continue;
      for (const model of models) {
        const cd = this.cooldowns.get(this.cooldownKey(key.fingerprint, model));
        if (!cd) return 0;
        const rem = cd.until - now;
        if (rem < minMs) minMs = rem;
      }
    }
    return Number.isFinite(minMs) ? Math.max(1, Math.ceil(minMs / 1000)) : 0;
  }

  private orderedKeysForModel(
    keys: PoolKeyEntry[],
    model: string,
    now: number,
    strategy: PoolRoutingStrategy
  ): PoolKeyEntry[] {
    const ready = keys.filter((k) => this.isSlotModelReady(k.fingerprint, model, now));
    if (ready.length <= 1 || strategy === 'priority') return ready;

    const cursor = (this.cursors.get(model) ?? 0) % ready.length;
    this.cursors.set(model, (cursor + 1) % ready.length);
    return [...ready.slice(cursor), ...ready.slice(0, cursor)];
  }

  public async execute<T>(opts: {
    keys: PoolKeyEntry[];
    models: string[];
    strategy?: PoolRoutingStrategy;
    nowFn?: () => number;
    classifyError: (err: unknown) => { kind: PoolFailureKind; message: string };
    run: (key: PoolKeyEntry, model: string) => Promise<T>;
  }): Promise<PoolCallResult<T>> {
    const nowFn = opts.nowFn ?? Date.now;
    const strategy: PoolRoutingStrategy = opts.strategy ?? 'round_robin';
    const now = nowFn();
    this.pruneExpired(now);
    this.totalRequests += 1;

    const candidateModels = normalizeFailoverModels(opts.models);
    if (candidateModels.length === 0) {
      const err: PoolExecutionError = new Error('Belum ada model yang dipilih untuk dieksekusi.');
      err.code = 'UPSTREAM_ERROR';
      err.status = 400;
      throw err;
    }

    const primaryModel = candidateModels[0];
    let failovers = 0;
    let lastError: unknown = null;
    let attemptedAny = false;
    const attemptsTrace: PoolAttemptTrace[] = [];

    for (const model of candidateModels) {
      const orderedKeys = this.orderedKeysForModel(opts.keys, model, nowFn(), strategy);
      for (const keyEntry of orderedKeys) {
        attemptedAny = true;
        const attemptStart = nowFn();
        try {
          const value = await opts.run(keyEntry, model);
          attemptsTrace.push({
            slot: keyEntry.slot,
            model,
            status: 'ok',
            latencyMs: Math.max(0, nowFn() - attemptStart),
          });
          if (failovers > 0) {
            this.zeroWaitFailovers += failovers;
          }
          return {
            value,
            modelUsed: model,
            slotUsed: keyEntry.slot,
            keyFormat: keyEntry.format,
            failovers,
            modelFallbackUsed: model !== primaryModel,
            attemptsTrace,
          };
        } catch (err) {
          lastError = err;
          const classified = opts.classifyError(err);
          const failureNow = nowFn();
          const attemptLatency = Math.max(0, failureNow - attemptStart);

          attemptsTrace.push({
            slot: keyEntry.slot,
            model,
            status: 'failed',
            reasonKind: classified.kind,
            latencyMs: attemptLatency,
          });

          if (classified.kind === 'rate_limit') {
            const delayMs = parseRetryDelayMs(classified.message);
            this.markModelCooldown(
              keyEntry.fingerprint,
              model,
              delayMs,
              classified.message,
              failureNow
            );
            failovers += 1;
            continue;
          }
          if (classified.kind === 'quota_exhausted') {
            this.markModelCooldown(
              keyEntry.fingerprint,
              model,
              180_000,
              classified.message,
              failureNow
            );
            failovers += 1;
            continue;
          }
          if (classified.kind === 'invalid_key') {
            this.markKeyInvalid(keyEntry.fingerprint, failureNow);
            failovers += 1;
            continue;
          }
          if (classified.kind === 'model_access') {
            this.markModelCooldown(
              keyEntry.fingerprint,
              model,
              120_000,
              classified.message,
              failureNow
            );
            failovers += 1;
            continue;
          }
          if (classified.kind === 'transient') {
            this.markModelCooldown(
              keyEntry.fingerprint,
              model,
              15_000,
              classified.message,
              failureNow
            );
            failovers += 1;
            continue;
          }
          if (err && typeof err === 'object') {
            (err as PoolExecutionError).attemptsTrace = attemptsTrace;
          }
          throw err;
        }
      }
    }

    if (!attemptedAny || lastError === null) {
      const waitSec = this.getShortestCooldownSec(opts.keys, candidateModels, nowFn());
      const allInvalid =
        opts.keys.length > 0 &&
        opts.keys.every((k) => (this.invalidKeys.get(k.fingerprint) ?? 0) > nowFn());
      const err: PoolExecutionError = new Error(
        allInvalid
          ? 'Semua API key pada pool ditolak sementara (401/403). Periksa kembali key atau tekan Reset Status Pool.'
          : `Semua ${opts.keys.length} API key & ${candidateModels.length} model failover sedang jeda kuota (tercepat siap dalam ${waitSec} dtk).`
      );
      err.code = allInvalid ? 'INVALID_KEY' : 'RATE_LIMITED';
      err.status = allInvalid ? 401 : 429;
      err.attemptsTrace = attemptsTrace;
      throw err;
    }

    if (failovers > 0) {
      this.zeroWaitFailovers += failovers;
    }
    if (lastError && typeof lastError === 'object') {
      (lastError as PoolExecutionError).attemptsTrace = attemptsTrace;
    }
    throw lastError;
  }

  public getStatusSnapshot(
    provider: AIProviderId,
    keys: PoolKeyEntry[],
    activeModels: string[],
    extra?: { defaultBaseUrl?: string; defaultModels?: string[] },
    now = Date.now()
  ): ProviderPoolStatusSnapshot {
    this.pruneExpired(now);
    const models = normalizeFailoverModels(activeModels);

    const slots: ProviderPoolSlotSnapshot[] = keys.map((key) => {
      const isInvalid = (this.invalidKeys.get(key.fingerprint) ?? 0) > now;
      const modelMap: Record<string, SlotModelStatus> = {};

      for (const m of models) {
        if (isInvalid) {
          modelMap[m] = { status: 'invalid', cooldownRemainingSec: 0 };
        } else {
          const cd = this.cooldowns.get(this.cooldownKey(key.fingerprint, m));
          if (cd && cd.until > now) {
            modelMap[m] = {
              status: 'cooldown',
              cooldownRemainingSec: Math.max(1, Math.ceil((cd.until - now) / 1000)),
            };
          } else {
            modelMap[m] = { status: 'ready', cooldownRemainingSec: 0 };
          }
        }
      }

      return {
        slot: key.slot,
        format: key.format,
        invalid: isInvalid,
        models: modelMap,
      };
    });

    const modelSummaries = models.map((m) => {
      const readyKeys = slots.filter((s) => s.models[m]?.status === 'ready').length;
      const shortestCooldownSec =
        readyKeys > 0 ? 0 : this.getShortestCooldownSec(keys, [m], now);
      return {
        model: m,
        readyKeys,
        totalKeys: keys.length,
        shortestCooldownSec,
      };
    });

    return {
      provider,
      configured: keys.length > 0,
      totalKeys: keys.length,
      maxKeys: MAX_POOL_KEYS,
      maxModels: MAX_FAILOVER_MODELS,
      activeModels: models,
      defaultBaseUrl: extra?.defaultBaseUrl,
      defaultModels: extra?.defaultModels,
      slots,
      modelSummaries,
      stats: {
        totalRequests: this.totalRequests,
        zeroWaitFailovers: this.zeroWaitFailovers,
        activeCooldownCount: this.cooldowns.size,
      },
    };
  }
}

const providerPools: Record<AIProviderId, ZeroWaitProviderPool> = {
  custom_openai: new ZeroWaitProviderPool(),
  anthropic: new ZeroWaitProviderPool(),
  gemini: new ZeroWaitProviderPool(),
  openai: new ZeroWaitProviderPool(),
};

export function getProviderPool(provider: AIProviderId): ZeroWaitProviderPool {
  return providerPools[provider];
}

export function getServerProviderKeys(provider: AIProviderId): PoolKeyEntry[] {
  return parseProviderKeyPoolFromEnv(provider, process.env, MAX_POOL_KEYS);
}

export function getProviderPoolStatus(
  provider: AIProviderId,
  requestedModels?: string[]
): ProviderPoolStatusSnapshot {
  const keys = getServerProviderKeys(provider);
  const envModels = getServerDefaultModelsFromEnv(provider);
  const activeModels =
    requestedModels && requestedModels.length > 0
      ? normalizeFailoverModels(requestedModels)
      : envModels.length > 0
        ? envModels
        : provider === 'gemini'
          ? GEMINI_TIER_MODELS.map((t) => t.model)
          : provider === 'anthropic'
            ? ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest']
            : provider === 'openai'
              ? ['gpt-4o-mini']
              : [];

  return providerPools[provider].getStatusSnapshot(provider, keys, activeModels, {
    defaultBaseUrl: provider === 'custom_openai' ? getServerDefaultBaseUrlFromEnv() : undefined,
    defaultModels: envModels,
  });
}

export function resolveProviderModelsForCall(
  provider: AIProviderId,
  primaryModel: string,
  fallbackModels?: string[],
  allowModelFallback = true
): string[] {
  const explicit = normalizeFailoverModels([primaryModel, ...(fallbackModels ?? [])]);
  if (provider === 'gemini' && allowModelFallback && explicit.length === 1) {
    const tierFallback = GEMINI_TIER_FALLBACK_ORDER[explicit[0] as GeminiTierModel];
    if (tierFallback) return [...tierFallback];
  }
  return explicit;
}

export function getGeminiLegacyPoolStatus(): GeminiPoolStatusSnapshot {
  const snap = getProviderPoolStatus(
    'gemini',
    GEMINI_TIER_MODELS.map((t) => t.model)
  );
  const modelsSummary = {} as GeminiPoolStatusSnapshot['models'];
  for (const desc of GEMINI_TIER_MODELS) {
    const found = snap.modelSummaries.find((m) => m.model === desc.model);
    modelsSummary[desc.model] = {
      tier: desc.tier,
      shortName: desc.shortName,
      label: desc.label,
      readyKeys: found?.readyKeys ?? 0,
      totalKeys: snap.totalKeys,
      shortestCooldownSec: found?.shortestCooldownSec ?? 0,
    };
  }
  return {
    configured: snap.configured,
    totalKeys: snap.totalKeys,
    slots: snap.slots.map((s) => ({
      slot: s.slot,
      format: s.format,
      invalid: s.invalid,
      models: s.models as Record<GeminiTierModel, SlotModelStatus>,
    })),
    models: modelsSummary,
    stats: snap.stats,
  };
}
