import {
  createGeminiClient,
  isGatewayProxyError,
  type GeminiKeySource,
} from './gemini-client';
import { validateExternalEndpointUrl } from '@/lib/rhetora/url-safety';
import {
  getProviderPool,
  getServerDefaultBaseUrlFromEnv,
  getServerDefaultModelsFromEnv,
  getServerProviderKeys,
  parseUserSuppliedApiKeys,
  resolveProviderModelsForCall,
  sanitizeSecretFromText,
  type PoolFailureKind,
  type PoolKeyEntry,
} from './provider-pool';
import { normalizeFailoverModels, resolveGeminiModelForTask, type KeyTokenFormat } from './tiers';
import { AIGatewayError, type ProviderRequestOptions, type ProviderTextResponse } from './types';

const DEFAULT_TIMEOUT_MS = 45_000;

export function isGeminiServerConfigured(): boolean {
  return getServerProviderKeys('gemini').length > 0;
}

function createGeminiClientForKey(
  apiKey: string,
  keySource: GeminiKeySource,
  keyFormat: KeyTokenFormat
) {
  return createGeminiClient({
    apiKey,
    apiVersion: 'v1beta',
    keySource,
    keyFormat,
  });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs);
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

export function classifyProviderPoolError(err: unknown): { kind: PoolFailureKind; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (
    lower.includes('402') ||
    lower.includes('insufficient_quota') ||
    lower.includes('insufficient credit') ||
    lower.includes('insufficient balance') ||
    lower.includes('billing') ||
    lower.includes('payment_required') ||
    lower.includes('credit')
  ) {
    return { kind: 'quota_exhausted', message: raw };
  }
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota')
  ) {
    return { kind: 'rate_limit', message: raw };
  }
  if (
    lower.includes('api_key_invalid') ||
    lower.includes('invalid_api_key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication_error') ||
    lower.includes('unauthorized') ||
    lower.includes('http 401') ||
    lower.includes('401') ||
    lower.includes('permission_denied')
  ) {
    return { kind: 'invalid_key', message: raw };
  }
  if (
    lower.includes('403') ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('model_not_found') ||
    isGatewayProxyError(raw)
  ) {
    return { kind: 'model_access', message: raw };
  }
  if (
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('enotfound') ||
    lower.includes('socket') ||
    lower.includes('network') ||
    lower.includes('http 408') ||
    lower.includes('http 500') ||
    lower.includes('http 502') ||
    lower.includes('http 503') ||
    lower.includes('http 504') ||
    lower.includes('http 529') ||
    lower.includes('bad gateway') ||
    lower.includes('service unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('respons kosong') ||
    lower.includes('kosong.')
  ) {
    return { kind: 'transient', message: raw };
  }
  return { kind: 'fatal', message: raw };
}

function resolveCallKeys(
  provider: ProviderRequestOptions['provider'],
  overrideApiKeys?: string
): { keys: PoolKeyEntry[]; source: 'byok' | 'server_env' } {
  const userKeys = parseUserSuppliedApiKeys(overrideApiKeys);
  if (userKeys.length > 0) {
    return { keys: userKeys, source: 'byok' };
  }
  return { keys: getServerProviderKeys(provider), source: 'server_env' };
}

function normalizeUpstreamError(
  provider: ProviderRequestOptions['provider'],
  err: unknown,
  activeKeys: PoolKeyEntry[] = []
): AIGatewayError {
  const attemptsTrace =
    err && typeof err === 'object' && 'attemptsTrace' in err
      ? (err as { attemptsTrace?: ProviderTextResponse['attemptsTrace'] }).attemptsTrace
      : undefined;

  if (err instanceof AIGatewayError) {
    const safeMsg = sanitizeSecretFromText(err.payload.message, activeKeys);
    return new AIGatewayError({
      ...err.payload,
      message: safeMsg,
      ...(attemptsTrace ? { attemptsTrace } : {}),
    });
  }

  if (err && typeof err === 'object' && 'code' in err && 'status' in err) {
    const poolCode = (err as { code?: string }).code;
    const poolStatus = (err as { status?: number }).status;
    if (poolCode === 'RATE_LIMITED' || poolStatus === 429) {
      return new AIGatewayError({
        code: 'RATE_LIMITED',
        provider,
        status: 429,
        attemptsTrace,
        message: sanitizeSecretFromText(
          err instanceof Error ? err.message : 'Semua slot kuota sementara penuh (429).',
          activeKeys
        ),
      });
    }
    if (poolCode === 'INVALID_KEY' || poolStatus === 401) {
      return new AIGatewayError({
        code: 'INVALID_KEY',
        provider,
        status: 401,
        attemptsTrace,
        message: sanitizeSecretFromText(
          err instanceof Error ? err.message : 'Kunci API ditolak (401).',
          activeKeys
        ),
      });
    }
  }

  const rawMessage = sanitizeSecretFromText(
    err instanceof Error ? err.message : String(err),
    activeKeys
  );
  const lower = rawMessage.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new AIGatewayError({
      code: 'TIMEOUT',
      provider,
      status: 504,
      attemptsTrace,
      message: 'Permintaan ke penyedia AI melebihi batas waktu. Coba kurangi jumlah soal atau ulangi.',
    });
  }
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('rate_limit') ||
    lower.includes('402') ||
    lower.includes('insufficient_quota')
  ) {
    return new AIGatewayError({
      code: 'RATE_LIMITED',
      provider,
      status: 429,
      attemptsTrace,
      message: `Batas kuota (429/402) tercapai pada seluruh slot API key untuk ${provider}. Tunggu sebentar atau tambah key/model cadangan.`,
    });
  }
  if (isGatewayProxyError(rawMessage)) {
    return new AIGatewayError({
      code: 'UPSTREAM_ERROR',
      provider,
      status: 400,
      attemptsTrace,
      message:
        provider === 'gemini'
          ? 'Permintaan Gemini diarahkan ke gateway/proxy yang tidak mengenali model ini (mis. Netlify AI Gateway / GOOGLE_GEMINI_BASE_URL). Gunakan API key Google AI Studio langsung dan hapus variabel GOOGLE_GEMINI_BASE_URL yang bentrok.'
          : `Model tidak dikenali oleh gateway/proxy tujuan: ${rawMessage.slice(0, 200)}`,
    });
  }
  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid_api_key') ||
    lower.includes('permission_denied')
  ) {
    return new AIGatewayError({
      code: 'INVALID_KEY',
      provider,
      status: 401,
      attemptsTrace,
      message:
        provider === 'gemini'
          ? 'API key Gemini tidak valid atau ditolak. Pastikan memakai API key asli dari Google AI Studio (awalan AIza... atau AQ...) dan bukan token proxy/Netlify AI Gateway.'
          : `API key ${provider} tidak valid atau ditolak. Periksa kembali API key dan Base URL kamu.`,
    });
  }

  return new AIGatewayError({
    code: 'UPSTREAM_ERROR',
    provider,
    status: 502,
    attemptsTrace,
    message: `Gagal menghubungi penyedia ${provider}: ${rawMessage.slice(0, 240)}`,
  });
}

async function callGeminiAdapter(opts: ProviderRequestOptions): Promise<ProviderTextResponse> {
  const started = Date.now();
  const { keys, source } = resolveCallKeys('gemini', opts.overrideApiKeys);
  if (keys.length === 0) {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: 'gemini',
      status: 400,
      message:
        'API key Gemini belum diisi. Masukkan API key di panel koneksi AI di atas atau atur GEMINI_API_KEY di server.',
    });
  }

  const preferredModel = String(resolveGeminiModelForTask(opts.model, opts.taskWeight ?? 'medium'));
  const models = resolveProviderModelsForCall(
    'gemini',
    preferredModel,
    opts.fallbackModels,
    opts.allowModelFallback ?? true
  );
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const responseFormat = opts.jsonSchema
    ? {
        type: 'text' as const,
        mime_type: 'application/json' as const,
        schema: opts.jsonSchema,
      }
    : undefined;

  try {
    const poolRes = await getProviderPool('gemini').execute({
      keys,
      models,
      strategy: opts.poolStrategy ?? 'priority',
      classifyError: classifyProviderPoolError,
      run: async (keyEntry, activeModel) => {
        const ai = createGeminiClientForKey(keyEntry.apiKey, source, keyEntry.format);
        const interaction = await withTimeout(
          ai.interactions.create({
            model: activeModel,
            input: opts.prompt,
            system_instruction: opts.systemInstruction,
            store: false,
            ...(responseFormat ? { response_format: responseFormat } : {}),
          }),
          timeoutMs
        );

        const text = interaction.output_text?.trim() ?? '';
        if (!text) {
          throw new AIGatewayError({
            code: 'INVALID_OUTPUT',
            provider: 'gemini',
            status: 502,
            message: 'Gemini mengembalikan respons kosong.',
          });
        }
        return text;
      },
    });

    return {
      text: poolRes.value,
      provider: 'gemini',
      model: poolRes.modelUsed,
      latencyMs: Date.now() - started,
      slotUsed: poolRes.slotUsed,
      keyFormat: poolRes.keyFormat,
      failovers: poolRes.failovers,
      modelFallbackUsed: poolRes.modelFallbackUsed,
      attemptsTrace: poolRes.attemptsTrace,
      poolSize: keys.length,
    };
  } catch (err) {
    throw normalizeUpstreamError('gemini', err, keys);
  }
}

async function callOpenAICompatibleAdapter(
  opts: ProviderRequestOptions
): Promise<ProviderTextResponse> {
  const started = Date.now();
  const isCustom = opts.provider === 'custom_openai';
  const { keys } = resolveCallKeys(opts.provider, opts.overrideApiKeys);

  if (keys.length === 0) {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: opts.provider,
      status: 400,
      message: isCustom
        ? 'API key belum diisi. Masukkan API key, Base URL, dan Model langsung di panel koneksi AI di atas.'
        : 'API key OpenAI belum diisi. Masukkan API key di panel koneksi AI di atas atau atur OPENAI_API_KEYS di server.',
    });
  }

  let baseUrl = 'https://api.openai.com/v1';
  if (isCustom) {
    const rawUrl = (opts.customBaseUrl?.trim() || getServerDefaultBaseUrlFromEnv()).replace(
      /\/chat\/completions\/?$/i,
      ''
    );
    const check = validateExternalEndpointUrl(rawUrl);
    if (!check.allowed || !check.normalizedUrl) {
      throw new AIGatewayError({
        code: 'INVALID_ENDPOINT',
        provider: opts.provider,
        status: 400,
        message: check.reason ?? 'Base URL Custom OpenAI-Compatible wajib diisi dan menggunakan HTTPS.',
      });
    }
    baseUrl = check.normalizedUrl;
  }

  const envModels = getServerDefaultModelsFromEnv(opts.provider);
  const models = normalizeFailoverModels(
    [opts.model, ...(opts.fallbackModels ?? [])],
    envModels.length > 0 ? envModels : isCustom ? [] : ['gpt-4o-mini']
  );

  if (models.length === 0) {
    throw new AIGatewayError({
      code: 'UPSTREAM_ERROR',
      provider: opts.provider,
      status: 400,
      message:
        'Pilih minimal 1 model (maks. 3 failover) untuk Custom OpenAI-Compatible agar diterapkan ke keenam slot API key.',
    });
  }

  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const poolRes = await getProviderPool(opts.provider).execute({
      keys,
      models,
      strategy: opts.poolStrategy ?? 'priority',
      classifyError: classifyProviderPoolError,
      run: async (keyEntry, activeModel) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const body: Record<string, unknown> = {
            model: activeModel,
            messages: [
              { role: 'system', content: opts.systemInstruction },
              { role: 'user', content: opts.prompt },
            ],
          };
          if (opts.jsonSchema) {
            body.response_format = { type: 'json_object' };
          }

          const res = await fetch(`${baseUrl}/chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${keyEntry.apiKey}`,
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            const retryAfter = res.headers.get('retry-after');
            const retryHint = retryAfter ? ` retry in ${retryAfter}s` : '';
            throw new Error(`HTTP ${res.status}${retryHint}: ${errText.slice(0, 220)}`);
          }

          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = data.choices?.[0]?.message?.content?.trim() ?? '';
          if (!text) {
            throw new AIGatewayError({
              code: 'INVALID_OUTPUT',
              provider: opts.provider,
              status: 502,
              message: 'Respons dari endpoint OpenAI-compatible kosong.',
            });
          }
          return text;
        } finally {
          clearTimeout(timer);
        }
      },
    });

    return {
      text: poolRes.value,
      provider: opts.provider,
      model: poolRes.modelUsed,
      latencyMs: Date.now() - started,
      slotUsed: poolRes.slotUsed,
      keyFormat: poolRes.keyFormat,
      failovers: poolRes.failovers,
      modelFallbackUsed: poolRes.modelFallbackUsed,
      attemptsTrace: poolRes.attemptsTrace,
      poolSize: keys.length,
    };
  } catch (err) {
    throw normalizeUpstreamError(opts.provider, err, keys);
  }
}

async function callAnthropicAdapter(
  opts: ProviderRequestOptions
): Promise<ProviderTextResponse> {
  const started = Date.now();
  const { keys } = resolveCallKeys('anthropic', opts.overrideApiKeys);
  if (keys.length === 0) {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: 'anthropic',
      status: 400,
      message:
        'API key Anthropic belum diisi. Masukkan API key di panel koneksi AI di atas atau atur ANTHROPIC_API_KEYS di server.',
    });
  }

  const envModels = getServerDefaultModelsFromEnv('anthropic');
  const models = normalizeFailoverModels(
    [opts.model, ...(opts.fallbackModels ?? [])],
    envModels.length > 0
      ? envModels
      : ['claude-sonnet-4-20250514', 'claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest']
  );
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const poolRes = await getProviderPool('anthropic').execute({
      keys,
      models,
      strategy: opts.poolStrategy ?? 'priority',
      classifyError: classifyProviderPoolError,
      run: async (keyEntry, activeModel) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': keyEntry.apiKey,
              'anthropic-version': '2023-06-01',
            },
            body: JSON.stringify({
              model: activeModel,
              max_tokens: 4096,
              system: opts.systemInstruction,
              messages: [{ role: 'user', content: opts.prompt }],
            }),
            signal: controller.signal,
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => '');
            const retryAfter = res.headers.get('retry-after');
            const retryHint = retryAfter ? ` retry in ${retryAfter}s` : '';
            throw new Error(`HTTP ${res.status}${retryHint}: ${errText.slice(0, 220)}`);
          }

          const data = (await res.json()) as {
            content?: Array<{ type: string; text?: string }>;
          };
          const text =
            data.content
              ?.filter((c) => c.type === 'text' && typeof c.text === 'string')
              .map((c) => c.text)
              .join('')
              .trim() ?? '';

          if (!text) {
            throw new AIGatewayError({
              code: 'INVALID_OUTPUT',
              provider: 'anthropic',
              status: 502,
              message: 'Respons dari Anthropic kosong.',
            });
          }
          return text;
        } finally {
          clearTimeout(timer);
        }
      },
    });

    return {
      text: poolRes.value,
      provider: 'anthropic',
      model: poolRes.modelUsed,
      latencyMs: Date.now() - started,
      slotUsed: poolRes.slotUsed,
      keyFormat: poolRes.keyFormat,
      failovers: poolRes.failovers,
      modelFallbackUsed: poolRes.modelFallbackUsed,
      attemptsTrace: poolRes.attemptsTrace,
      poolSize: keys.length,
    };
  } catch (err) {
    throw normalizeUpstreamError('anthropic', err, keys);
  }
}

export async function invokeAIProvider(
  opts: ProviderRequestOptions
): Promise<ProviderTextResponse> {
  switch (opts.provider) {
    case 'gemini':
      return callGeminiAdapter(opts);
    case 'openai':
    case 'custom_openai':
      return callOpenAICompatibleAdapter(opts);
    case 'anthropic':
      return callAnthropicAdapter(opts);
    default:
      throw new AIGatewayError({
        code: 'UPSTREAM_ERROR',
        provider: opts.provider,
        status: 400,
        message: `Adapter penyedia "${String(opts.provider)}" tidak dikenali.`,
      });
  }
}

export function extractJsonFromText(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}
