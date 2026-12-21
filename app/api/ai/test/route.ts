import { NextRequest, NextResponse } from 'next/server';
import { AIGatewayError } from '@/lib/ai/types';
import type { AIProviderId } from '@/lib/rhetora/types';
import { invokeAIProvider } from '@/lib/ai/gateway';

const ALLOWED_PROVIDERS = new Set(['gemini', 'openai', 'anthropic', 'custom_openai']);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      provider?: string;
      model?: string;
      apiKey?: string;
      customBaseUrl?: string;
    };

    const provider = (body.provider ?? 'gemini') as AIProviderId;
    if (!ALLOWED_PROVIDERS.has(provider)) {
      return NextResponse.json(
        { ok: false, message: 'Penyedia AI tidak valid.' },
        { status: 400 }
      );
    }

    const res = await invokeAIProvider({
      provider,
      model: body.model?.trim() || (provider === 'gemini' ? 'gemini-helium' : ''),
      apiKey: body.apiKey,
      customBaseUrl: body.customBaseUrl,
      systemInstruction: 'You are a connectivity check endpoint. Reply only with OK.',
      prompt: 'Respond with the exact word OK.',
      timeoutMs: 20_000,
    });

    return NextResponse.json({
      ok: true,
      provider: res.provider,
      model: res.model,
      latencyMs: res.latencyMs,
      reply: res.text.slice(0, 40),
    });
  } catch (err) {
    if (err instanceof AIGatewayError) {
      return NextResponse.json(
        { ok: false, code: err.payload.code, message: err.payload.message },
        { status: err.payload.status }
      );
    }
    return NextResponse.json(
      { ok: false, message: 'Terjadi kesalahan saat menguji koneksi AI.' },
      { status: 500 }
    );
  }
}
