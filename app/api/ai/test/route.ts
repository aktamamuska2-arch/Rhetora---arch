import { NextRequest, NextResponse } from 'next/server';
import { AIGatewayError } from '@/lib/ai/types';
import { getProviderPoolStatus } from '@/lib/ai/provider-pool';
import { GEMINI_TIER_MODELS, normalizeFailoverModels, resolveGeminiModelForTask } from '@/lib/ai/tiers';
import type { AIProviderId } from '@/lib/rhetora/types';
import { invokeAIProvider } from '@/lib/ai/gateway';

const ALLOWED_PROVIDERS = new Set(['gemini', 'openai', 'anthropic', 'custom_openai']);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      provider?: string;
      model?: string;
      fallbackModels?: string[];
      customBaseUrl?: string;
      testAllTiers?: boolean;
    };

    const provider = (body.provider ?? 'custom_openai') as AIProviderId;
    if (!ALLOWED_PROVIDERS.has(provider)) {
      return NextResponse.json(
        { ok: false, message: 'Penyedia AI tidak valid.' },
        { status: 400 }
      );
    }

    if (provider === 'gemini' && body.testAllTiers) {
      const tierResults = await Promise.all(
        GEMINI_TIER_MODELS.map(async (tierInfo) => {
          try {
            const res = await invokeAIProvider({
              provider: 'gemini',
              model: tierInfo.model,
              taskWeight: tierInfo.tier,
              allowModelFallback: false,
              systemInstruction: 'You are a connectivity check endpoint. Reply only with OK.',
              prompt: 'Respond with the exact word OK.',
              timeoutMs: 20_000,
            });
            return {
              model: tierInfo.model,
              tier: tierInfo.tier,
              shortName: tierInfo.shortName,
              ok: true,
              latencyMs: res.latencyMs,
              slotUsed: res.slotUsed,
              failovers: res.failovers ?? 0,
              message: `Siap (${res.latencyMs} ms · Slot #${res.slotUsed ?? 1})`,
            };
          } catch (err) {
            const msg =
              err instanceof AIGatewayError
                ? err.payload.message
                : 'Gagal terhubung ke model.';
            return {
              model: tierInfo.model,
              tier: tierInfo.tier,
              shortName: tierInfo.shortName,
              ok: false,
              latencyMs: 0,
              message: msg,
            };
          }
        })
      );

      const anyOk = tierResults.some((r) => r.ok);
      const allOk = tierResults.every((r) => r.ok);
      return NextResponse.json(
        {
          ok: anyOk,
          allOk,
          provider: 'gemini',
          tierResults,
          pool: getProviderPoolStatus('gemini'),
          message: allOk
            ? 'Seluruh 3 tier Gemini (Flash Lite, Helium, Hydrogen) merespons aktif.'
            : anyOk
              ? 'Sebagian tier Gemini aktif; periksa detail per model.'
              : tierResults[0]?.message || 'Semua tier Gemini gagal terhubung.',
        },
        { status: anyOk ? 200 : 503 }
      );
    }

    const activeModels = normalizeFailoverModels([
      body.model,
      ...(body.fallbackModels ?? []),
    ]);

    const resolvedModel =
      provider === 'gemini'
        ? String(resolveGeminiModelForTask(body.model, 'light'))
        : activeModels[0] ?? '';

    const res = await invokeAIProvider({
      provider,
      model: resolvedModel,
      fallbackModels: activeModels,
      taskWeight: 'light',
      allowModelFallback: true,
      customBaseUrl: body.customBaseUrl,
      systemInstruction: 'You are a connectivity check endpoint. Reply only with OK.',
      prompt: 'Respond with the exact word OK.',
      timeoutMs: 25_000,
    });

    return NextResponse.json({
      ok: true,
      provider: res.provider,
      model: res.model,
      latencyMs: res.latencyMs,
      slotUsed: res.slotUsed,
      failovers: res.failovers ?? 0,
      modelFallbackUsed: res.modelFallbackUsed ?? false,
      reply: res.text.slice(0, 40),
      pool: getProviderPoolStatus(provider, activeModels),
    });
  } catch (err) {
    const provider = 'custom_openai' as AIProviderId;
    if (err instanceof AIGatewayError) {
      return NextResponse.json(
        {
          ok: false,
          code: err.payload.code,
          message: err.payload.message,
          pool: getProviderPoolStatus(err.payload.provider),
        },
        { status: err.payload.status }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        message: 'Terjadi kesalahan saat menguji koneksi AI.',
        pool: getProviderPoolStatus(provider),
      },
      { status: 500 }
    );
  }
}
