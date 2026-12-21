import { GoogleGenAI } from '@google/genai';
import { validateExternalEndpointUrl } from '@/lib/rhetora/url-safety';
import { AIGatewayError, type ProviderRequestOptions, type ProviderTextResponse } from './types';

const DEFAULT_TIMEOUT_MS = 45_000;

export function isGeminiServerConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key.length > 5 && key !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: 'gemini',
      status: 400,
      message:
        'Kunci API Gemini belum dikonfigurasi pada server. Periksa panel Settings > Secrets untuk menetapkan GEMINI_API_KEY.',
    });
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeUpstreamError(provider: ProviderRequestOptions['provider'], err: unknown): AIGatewayError {
  if (err instanceof AIGatewayError) return err;
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('timeout') || lower.includes('aborted')) {
    return new AIGatewayError({
      code: 'TIMEOUT',
      provider,
      status: 504,
      message: 'Permintaan ke penyedia AI melebihi batas waktu. Coba kurangi jumlah soal atau ulangi.',
    });
  }
  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('rate limit')) {
    return new AIGatewayError({
      code: 'RATE_LIMITED',
      provider,
      status: 429,
      message:
        provider === 'gemini'
          ? 'Kuota API Gemini tercapai (429). Coba lagi beberapa saat atau periksa kuota pada Settings > Secrets.'
          : 'Batas laju (rate limit) penyedia AI tercapai. Tunggu beberapa saat lalu ulangi.',
    });
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return new AIGatewayError({
      code: 'INVALID_KEY',
      provider,
      status: 401,
      message:
        provider === 'gemini'
          ? 'Kunci API Gemini tidak valid atau ditolak. Periksa pengaturan di Settings > Secrets.'
          : 'Kunci API tidak valid atau tidak memiliki izin untuk model tersebut.',
    });
  }

  return new AIGatewayError({
    code: 'UPSTREAM_ERROR',
    provider,
    status: 502,
    message: `Gagal menghubungi penyedia ${provider}: ${rawMessage.slice(0, 240)}`,
  });
}

async function callGeminiAdapter(opts: ProviderRequestOptions): Promise<ProviderTextResponse> {
  const started = Date.now();
  const ai = getGeminiClient();
  const model = opts.model?.trim() || 'gemini-helium';

  try {
    const responseFormat = opts.jsonSchema
      ? {
          type: 'text' as const,
          mime_type: 'application/json' as const,
          schema: opts.jsonSchema,
        }
      : undefined;

    const interaction = await ai.interactions.create({
      model,
      input: opts.prompt,
      system_instruction: opts.systemInstruction,
      store: false,
      ...(responseFormat ? { response_format: responseFormat } : {}),
    });

    const text = interaction.output_text?.trim() ?? '';
    if (!text) {
      throw new AIGatewayError({
        code: 'INVALID_OUTPUT',
        provider: 'gemini',
        status: 502,
        message: 'Gemini mengembalikan respons kosong.',
      });
    }

    return {
      text,
      provider: 'gemini',
      model,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw normalizeUpstreamError('gemini', err);
  }
}

async function callOpenAICompatibleAdapter(
  opts: ProviderRequestOptions
): Promise<ProviderTextResponse> {
  const started = Date.now();
  const isCustom = opts.provider === 'custom_openai';
  const apiKey = opts.apiKey?.trim();
  if (!apiKey) {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: opts.provider,
      status: 400,
      message: isCustom
        ? 'Masukkan API key sesi untuk endpoint OpenAI-compatible.'
        : 'Masukkan API key OpenAI pada sesi ini untuk menjalankan adapter OpenAI.',
    });
  }

  let baseUrl = 'https://api.openai.com/v1';
  if (isCustom) {
    const check = validateExternalEndpointUrl(opts.customBaseUrl ?? '');
    if (!check.allowed || !check.normalizedUrl) {
      throw new AIGatewayError({
        code: 'INVALID_ENDPOINT',
        provider: opts.provider,
        status: 400,
        message: check.reason ?? 'URL endpoint kustom tidak valid.',
      });
    }
    baseUrl = check.normalizedUrl;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const body: Record<string, unknown> = {
      model: opts.model?.trim() || 'gpt-4o-mini',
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
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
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

    return {
      text,
      provider: opts.provider,
      model: opts.model || 'gpt-4o-mini',
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw normalizeUpstreamError(opts.provider, err);
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropicAdapter(
  opts: ProviderRequestOptions
): Promise<ProviderTextResponse> {
  const started = Date.now();
  const apiKey = opts.apiKey?.trim();
  if (!apiKey) {
    throw new AIGatewayError({
      code: 'MISSING_KEY',
      provider: 'anthropic',
      status: 400,
      message: 'Masukkan API key Anthropic pada sesi ini untuk menjalankan adapter Anthropic.',
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    const model = opts.model?.trim() || 'claude-3-5-sonnet-latest';
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: opts.systemInstruction,
        messages: [{ role: 'user', content: opts.prompt }],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 200)}`);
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

    return {
      text,
      provider: 'anthropic',
      model,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    throw normalizeUpstreamError('anthropic', err);
  } finally {
    clearTimeout(timer);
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
