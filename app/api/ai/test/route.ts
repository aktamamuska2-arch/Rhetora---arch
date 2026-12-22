import { NextRequest, NextResponse } from 'next/server';
import { AIGatewayError } from '@/lib/ai/types';
import {
  getProviderPool,
  getProviderPoolStatus,
  getServerProviderKeys,
  parseUserSuppliedApiKeys,
  sanitizeSecretFromText,
} from '@/lib/ai/provider-pool';
import {
  GEMINI_TIER_MODELS,
  normalizeFailoverModels,
  resolveGeminiModelForTask,
  type PoolRoutingStrategy,
  type PoolSlotProbeResult,
} from '@/lib/ai/tiers';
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
      probeAllSlots?: boolean;
      resetPool?: boolean;
      poolStrategy?: PoolRoutingStrategy;
    };

    const provider = (body.provider ?? 'custom_openai') as AIProviderId;
    if (!ALLOWED_PROVIDERS.has(provider)) {
      return NextResponse.json(
        { ok: false, message: 'Penyedia AI tidak valid.' },
        { status: 400 }
      );
    }

    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;
    const userKeys = parseUserSuppliedApiKeys(userApiKeyHeader);
    const activeKeys = userKeys.length > 0 ? userKeys : getServerProviderKeys(provider);
    const keySource: 'byok' | 'server_env' = userKeys.length > 0 ? 'byok' : 'server_env';
    const strategy: PoolRoutingStrategy =
      body.poolStrategy === 'round_robin' ? 'round_robin' : 'priority';

    // Optional manual reset of cooldown / invalid markers for the active keys
    if (body.resetPool) {
      getProviderPool(provider).clearStateForKeys(activeKeys.map((k) => k.fingerprint));
      if (!body.probeAllSlots && !body.testAllTiers) {
        return NextResponse.json({
          ok: true,
          provider,
          reset: true,
          poolSize: activeKeys.length,
          message: 'Status cooldown pool berhasil direset. Semua slot siap diuji ulang.',
        });
      }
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
              overrideApiKeys: userApiKeyHeader,
              poolStrategy: strategy,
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
          poolSize: activeKeys.length,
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

    // Per-slot parallel diagnostic probe (tests every single key Slot #1..#6 individually)
    if (body.probeAllSlots) {
      if (activeKeys.length === 0) {
        return NextResponse.json(
          { ok: false, message: 'Belum ada API key yang diisi untuk diuji.' },
          { status: 400 }
        );
      }

      const pool = getProviderPool(provider);
      const slotResults: PoolSlotProbeResult[] = await Promise.all(
        activeKeys.map(async (entry): Promise<PoolSlotProbeResult> => {
          const started = Date.now();
          // Clear previous marker before an explicit manual slot probe
          pool.clearStateForKeys([entry.fingerprint]);
          try {
            const res = await invokeAIProvider({
              provider,
              model: resolvedModel,
              fallbackModels: [],
              taskWeight: 'light',
              allowModelFallback: false,
              customBaseUrl: body.customBaseUrl,
              overrideApiKeys: entry.apiKey,
              poolStrategy: 'priority',
              systemInstruction: 'You are a connectivity check endpoint. Reply only with OK.',
              prompt: 'Respond with the exact word OK.',
              timeoutMs: 18_000,
            });
            return {
              slot: entry.slot,
              format: entry.format,
              status: 'ready',
              latencyMs: res.latencyMs,
              message: `Siap (${res.latencyMs} ms)`,
            };
          } catch (err) {
            const latencyMs = Date.now() - started;
            const rawMsg =
              err instanceof AIGatewayError
                ? err.payload.message
                : 'Gagal terhubung ke slot ini.';
            const safeMsg = sanitizeSecretFromText(rawMsg, [entry]);
            const code = err instanceof AIGatewayError ? err.payload.code : 'UPSTREAM_ERROR';
            const status: PoolSlotProbeResult['status'] =
              code === 'INVALID_KEY'
                ? 'invalid'
                : code === 'RATE_LIMITED'
                  ? 'cooldown'
                  : 'error';
            return {
              slot: entry.slot,
              format: entry.format,
              status,
              latencyMs,
              message:
                status === 'invalid'
                  ? 'Ditolak (401/403)'
                  : status === 'cooldown'
                    ? 'Jeda kuota (429/402)'
                    : safeMsg.slice(0, 80),
            };
          }
        })
      );

      const readyCount = slotResults.filter((s) => s.status === 'ready').length;
      return NextResponse.json(
        {
          ok: readyCount > 0,
          provider,
          model: resolvedModel,
          keySource,
          poolSize: activeKeys.length,
          readyCount,
          slotResults,
          message:
            readyCount === activeKeys.length
              ? `Semua ${readyCount}/${activeKeys.length} API key aktif & siap failover.`
              : readyCount > 0
                ? `${readyCount}/${activeKeys.length} API key siap. Slot lain dilewati otomatis saat failover.`
                : `0/${activeKeys.length} API key berhasil terhubung. Periksa key, Base URL, atau model.`,
        },
        { status: readyCount > 0 ? 200 : 502 }
      );
    }

    const res = await invokeAIProvider({
      provider,
      model: resolvedModel,
      fallbackModels: activeModels,
      taskWeight: 'light',
      allowModelFallback: true,
      customBaseUrl: body.customBaseUrl,
      overrideApiKeys: userApiKeyHeader,
      poolStrategy: strategy,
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
      poolSize: res.poolSize ?? activeKeys.length,
      failovers: res.failovers ?? 0,
      modelFallbackUsed: res.modelFallbackUsed ?? false,
      attemptsTrace: res.attemptsTrace ?? [],
      keySource,
      poolStrategy: strategy,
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
          attemptsTrace: err.payload.attemptsTrace ?? [],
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
