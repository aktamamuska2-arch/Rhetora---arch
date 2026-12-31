import {
  createGeminiClient,
  isGatewayProxyError,
  type GeminiKeySource,
} from '@/lib/ai/gemini-client';
import {
  getServerGeminiKeys,
  sharedGeminiPool,
  type PoolFailureKind,
} from '@/lib/ai/gemini-pool';
import {
  parseUserSuppliedApiKeys,
  sanitizeSecretFromText,
  type PoolKeyEntry,
} from '@/lib/ai/provider-pool';
import {
  computeContentHash,
  EMBEDDING_MAX_INPUT_TOKENS,
  formatEmbeddingInput,
  GEMINI_EMBEDDING_2_MODEL,
  GEMINI_EMBEDDING_2_VERSION,
  guardEmbeddingLength,
  isAllowedDimension,
  validateVectorValues,
} from './task-format';
import {
  IntelligenceError,
  type EmbeddingBatchResult,
  type EmbeddingDimension,
  type EmbeddingHealthResult,
  type EmbeddingMetadata,
  type EmbeddingProvider,
  type EmbeddingTaskFormat,
  type EmbeddingVectorResult,
} from './types';

export const DEFAULT_EMBEDDING_DIMENSION: EmbeddingDimension = 768;
const EMBEDDING_API_VERSION = 'v1beta';
const DEFAULT_EMBED_TIMEOUT_MS = 30_000;

function resolveEmbeddingKeys(overrideApiKeys?: string): {
  keys: PoolKeyEntry[];
  source: GeminiKeySource;
} {
  const userKeys = parseUserSuppliedApiKeys(overrideApiKeys);
  if (userKeys.length > 0) {
    return { keys: userKeys, source: 'byok' };
  }
  return { keys: getServerGeminiKeys(), source: 'server_env' };
}

function createEmbeddingClient(apiKey: string, keySource: GeminiKeySource) {
  return createGeminiClient({
    apiKey,
    apiVersion: EMBEDDING_API_VERSION,
    keySource,
    forceDirectBaseUrl: true,
  });
}

function classifyEmbeddingPoolError(err: unknown): { kind: PoolFailureKind; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return { kind: 'rate_limit', message: raw };
  }
  if (lower.includes('api_key_invalid') || lower.includes('401') || lower.includes('permission_denied')) {
    return { kind: 'invalid_key', message: raw };
  }
  if (lower.includes('403') || lower.includes('404') || lower.includes('not found') || isGatewayProxyError(raw)) {
    return { kind: 'model_access', message: raw };
  }
  if (lower.includes('timeout') || lower.includes('aborted') || lower.includes('503') || lower.includes('500')) {
    return { kind: 'transient', message: raw };
  }
  return { kind: 'fatal', message: raw };
}

function normalizeEmbeddingError(err: unknown, activeKeys: PoolKeyEntry[] = []): IntelligenceError {
  if (err instanceof IntelligenceError) {
    return new IntelligenceError({
      code: err.code,
      status: err.status,
      service: err.service,
      message: sanitizeSecretFromText(err.message, activeKeys),
    });
  }
  const raw = sanitizeSecretFromText(err instanceof Error ? err.message : String(err), activeKeys);
  const lower = raw.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new IntelligenceError({
      code: 'TIMEOUT',
      status: 504,
      service: 'embedding',
      message: 'Permintaan Gemini Embedding 2 melebihi batas waktu.',
    });
  }
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    return new IntelligenceError({
      code: 'RATE_LIMITED',
      status: 429,
      service: 'embedding',
      message: 'Kuota API Gemini Embedding 2 tercapai (429). Coba lagi beberapa saat.',
    });
  }
  if (isGatewayProxyError(raw)) {
    return new IntelligenceError({
      code: 'PREVIEW_UNAVAILABLE',
      status: 400,
      service: 'embedding',
      message:
        'Permintaan gemini-embedding-2 terdeteksi melewati AI gateway/proxy (mis. Netlify AI Gateway) yang tidak mendukung model ini. Model ini wajib terhubung langsung ke Google Gemini Developer API (generativelanguage.googleapis.com, v1beta).',
    });
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid')
  ) {
    return new IntelligenceError({
      code: 'AUTH_ERROR',
      status: 403,
      service: 'embedding',
      message: 'Kunci API Gemini ditolak untuk Embedding API (401/403). Pastikan memakai API key asli dari Google AI Studio.',
    });
  }
  if (lower.includes('404') || lower.includes('not found')) {
    return new IntelligenceError({
      code: 'PREVIEW_UNAVAILABLE',
      status: 404,
      service: 'embedding',
      message: 'Model gemini-embedding-2 tidak ditemukan pada endpoint saat ini (404).',
    });
  }
  return new IntelligenceError({
    code: 'UPSTREAM_ERROR',
    status: 502,
    service: 'embedding',
    message: `Gagal menghasilkan embedding: ${raw.slice(0, 260)}`,
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout after ${timeoutMs}ms`)),
      timeoutMs
    );
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export class GeminiEmbedding2Provider implements EmbeddingProvider {
  public readonly model = GEMINI_EMBEDDING_2_MODEL;
  public readonly embeddingVersion = GEMINI_EMBEDDING_2_VERSION;

  getEmbeddingMetadata(dimensions: EmbeddingDimension = DEFAULT_EMBEDDING_DIMENSION): EmbeddingMetadata {
    return {
      model: this.model,
      apiVersion: EMBEDDING_API_VERSION,
      dimensions,
      embeddingVersion: this.embeddingVersion,
      maxInputTokens: EMBEDDING_MAX_INPUT_TOKENS,
    };
  }

  private async embedSingleRaw(
    formattedInput: string,
    originalHashSource: string,
    dimensions: EmbeddingDimension,
    overrideApiKeys?: string
  ): Promise<EmbeddingVectorResult> {
    if (!isAllowedDimension(dimensions)) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Dimensi embedding harus 768, 1536, atau 3072.',
      });
    }

    const { keys, source } = resolveEmbeddingKeys(overrideApiKeys);
    if (keys.length === 0) {
      throw new IntelligenceError({
        code: 'MISSING_KEY',
        status: 400,
        service: 'embedding',
        message:
          'API key Gemini belum tersedia. Isi API key di Pengaturan Rhetora atau atur GEMINI_API_KEY / GOOGLE_API_KEY di environment server.',
      });
    }

    const guarded = guardEmbeddingLength(formattedInput);
    const started = Date.now();

    try {
      const poolRes = await sharedGeminiPool.execute({
        keys,
        models: [this.model],
        classifyError: classifyEmbeddingPoolError,
        run: async (keyEntry) => {
          const ai = createEmbeddingClient(keyEntry.apiKey, source);
          const res = await withTimeout(
            ai.models.embedContent({
              model: this.model,
              contents: guarded.text,
              config: {
                outputDimensionality: dimensions,
              },
            }),
            DEFAULT_EMBED_TIMEOUT_MS
          );

          const rawValues = res.embeddings?.[0]?.values;
          const validation = validateVectorValues(rawValues, dimensions);
          if (!validation.valid || !rawValues) {
            throw new IntelligenceError({
              code: 'DIMENSION_MISMATCH',
              status: 502,
              service: 'embedding',
              message: validation.reason ?? 'Embedding yang diterima tidak valid.',
            });
          }
          return rawValues;
        },
      });

      return {
        vector: poolRes.value,
        dimensions: poolRes.value.length,
        model: this.model,
        contentHash: computeContentHash(originalHashSource),
        estimatedTokens: guarded.estimatedTokens,
        truncatedWarning: guarded.truncatedWarning,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      throw normalizeEmbeddingError(err, keys);
    }
  }

  async embedDocument(
    title: string,
    text: string,
    dimensions: EmbeddingDimension = DEFAULT_EMBEDDING_DIMENSION,
    overrideApiKeys?: string
  ): Promise<EmbeddingVectorResult> {
    if (!text.trim()) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Teks dokumen tidak boleh kosong.',
      });
    }
    const formatted = formatEmbeddingInput('search_document', text, title);
    return this.embedSingleRaw(formatted, `${title}\n${text}`, dimensions, overrideApiKeys);
  }

  async embedQuery(
    query: string,
    taskFormat: Exclude<EmbeddingTaskFormat, 'search_document'> = 'search_query',
    dimensions: EmbeddingDimension = DEFAULT_EMBEDDING_DIMENSION,
    overrideApiKeys?: string
  ): Promise<EmbeddingVectorResult> {
    if (!query.trim()) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Query pencarian tidak boleh kosong.',
      });
    }
    const formatted = formatEmbeddingInput(taskFormat, query);
    return this.embedSingleRaw(formatted, `${taskFormat}:${query}`, dimensions, overrideApiKeys);
  }

  async embedBatch(
    items: Array<{ title?: string; text: string }>,
    taskFormat: EmbeddingTaskFormat,
    dimensions: EmbeddingDimension = DEFAULT_EMBEDDING_DIMENSION,
    overrideApiKeys?: string
  ): Promise<EmbeddingBatchResult> {
    if (!Array.isArray(items) || items.length === 0) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Daftar dokumen batch tidak boleh kosong.',
      });
    }
    if (items.length > 64) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Maksimal 64 dokumen per permintaan batch embedding.',
      });
    }
    if (!isAllowedDimension(dimensions)) {
      throw new IntelligenceError({
        code: 'INVALID_INPUT',
        status: 400,
        service: 'embedding',
        message: 'Dimensi embedding harus 768, 1536, atau 3072.',
      });
    }

    const { keys, source } = resolveEmbeddingKeys(overrideApiKeys);
    if (keys.length === 0) {
      throw new IntelligenceError({
        code: 'MISSING_KEY',
        status: 400,
        service: 'embedding',
        message:
          'API key Gemini belum tersedia. Isi API key di Pengaturan Rhetora atau atur GEMINI_API_KEY / GOOGLE_API_KEY di environment server.',
      });
    }

    const started = Date.now();
    const prepared = items.map((item) => {
      const formatted = formatEmbeddingInput(taskFormat, item.text, item.title);
      const guarded = guardEmbeddingLength(formatted);
      return {
        hashSource: `${item.title ?? ''}\n${item.text}`,
        ...guarded,
      };
    });

    try {
      const poolRes = await sharedGeminiPool.execute({
        keys,
        models: [this.model],
        classifyError: classifyEmbeddingPoolError,
        run: async (keyEntry) => {
          const ai = createEmbeddingClient(keyEntry.apiKey, source);
          const res = await withTimeout(
            ai.models.embedContent({
              model: this.model,
              contents: prepared.map((p) => ({
                role: 'user',
                parts: [{ text: p.text }],
              })),
              config: {
                outputDimensionality: dimensions,
              },
            }),
            DEFAULT_EMBED_TIMEOUT_MS
          );

          const embeddings = res.embeddings ?? [];
          if (embeddings.length !== prepared.length) {
            throw new IntelligenceError({
              code: 'UPSTREAM_ERROR',
              status: 502,
              service: 'embedding',
              message: `Jumlah embedding tidak cocok: diterima ${embeddings.length}, diharapkan ${prepared.length}.`,
            });
          }
          return embeddings;
        },
      });

      const embeddings = poolRes.value;
      const elapsed = Date.now() - started;
      const vectors: EmbeddingVectorResult[] = embeddings.map((emb, i) => {
        const vals = emb.values ?? [];
        const check = validateVectorValues(vals, dimensions);
        if (!check.valid) {
          throw new IntelligenceError({
            code: 'DIMENSION_MISMATCH',
            status: 502,
            service: 'embedding',
            message: `Item #${i + 1}: ${check.reason}`,
          });
        }
        return {
          vector: vals,
          dimensions: vals.length,
          model: this.model,
          contentHash: computeContentHash(prepared[i].hashSource),
          estimatedTokens: prepared[i].estimatedTokens,
          truncatedWarning: prepared[i].truncatedWarning,
          latencyMs: Math.round(elapsed / prepared.length),
        };
      });

      return {
        vectors,
        model: this.model,
        dimensions,
        totalLatencyMs: elapsed,
      };
    } catch (err) {
      throw normalizeEmbeddingError(err, keys);
    }
  }

  async healthCheck(overrideApiKeys?: string): Promise<EmbeddingHealthResult> {
    const checkedAt = new Date().toISOString();
    const { keys } = resolveEmbeddingKeys(overrideApiKeys);
    if (keys.length === 0) {
      return {
        available: false,
        configured: false,
        model: this.model,
        apiVersion: EMBEDDING_API_VERSION,
        dimensions: DEFAULT_EMBEDDING_DIMENSION,
        errorCode: 'MISSING_KEY',
        message: 'API key Gemini belum dikonfigurasi (isi di Pengaturan atau env GEMINI_API_KEY / GOOGLE_API_KEY).',
        checkedAt,
      };
    }
    try {
      const probe = await this.embedQuery(
        'academic reading comprehension inference check',
        'search_query',
        DEFAULT_EMBEDDING_DIMENSION,
        overrideApiKeys
      );
      return {
        available: true,
        configured: true,
        model: this.model,
        apiVersion: EMBEDDING_API_VERSION,
        dimensions: DEFAULT_EMBEDDING_DIMENSION,
        latencyMs: probe.latencyMs,
        message: `Terhubung ke Gemini Embedding 2 (${probe.dimensions} dimensi) dalam ${probe.latencyMs} ms.`,
        checkedAt,
      };
    } catch (err) {
      const normalized = normalizeEmbeddingError(err, keys);
      return {
        available: false,
        configured: true,
        model: this.model,
        apiVersion: EMBEDDING_API_VERSION,
        dimensions: DEFAULT_EMBEDDING_DIMENSION,
        errorCode: normalized.code,
        message: normalized.message,
        checkedAt,
      };
    }
  }
}

export const embeddingProvider = new GeminiEmbedding2Provider();
