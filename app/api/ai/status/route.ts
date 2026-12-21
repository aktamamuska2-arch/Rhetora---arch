import { NextRequest, NextResponse } from 'next/server';
import { getGeminiLegacyPoolStatus, getProviderPoolStatus } from '@/lib/ai/provider-pool';

export const dynamic = 'force-dynamic';

function parseQueryList(raw: string | null): string[] | undefined {
  if (!raw) return undefined;
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const customModels = parseQueryList(sp.get('customModels'));
  const anthropicModels = parseQueryList(sp.get('anthropicModels'));
  const openaiModels = parseQueryList(sp.get('openaiModels'));

  const customOpenAIPool = getProviderPoolStatus('custom_openai', customModels);
  const anthropicPool = getProviderPoolStatus('anthropic', anthropicModels);
  const openaiPool = getProviderPoolStatus('openai', openaiModels);
  const geminiPoolSnapshot = getProviderPoolStatus('gemini');
  const geminiPool = getGeminiLegacyPoolStatus();

  return NextResponse.json({
    primaryProvider: 'custom_openai',
    providers: {
      custom_openai: {
        configured: customOpenAIPool.configured,
        source: 'server_env',
        defaultModel: customOpenAIPool.defaultModels?.[0] ?? '',
        defaultBaseUrl: customOpenAIPool.defaultBaseUrl ?? '',
        defaultModels: customOpenAIPool.defaultModels ?? [],
        pool: customOpenAIPool,
      },
      anthropic: {
        configured: anthropicPool.configured,
        source: 'server_env',
        defaultModel: anthropicPool.activeModels[0] ?? 'claude-sonnet-4-20250514',
        defaultModels: anthropicPool.defaultModels ?? [],
        pool: anthropicPool,
      },
      gemini: {
        configured: geminiPool.configured,
        source: 'server_env',
        defaultModel: 'gemini-helium',
        pool: geminiPool,
        unifiedPool: geminiPoolSnapshot,
      },
      openai: {
        configured: openaiPool.configured,
        source: 'server_env',
        defaultModel: openaiPool.activeModels[0] ?? 'gpt-4o-mini',
        pool: openaiPool,
      },
    },
  });
}
