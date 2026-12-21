import { NextResponse } from 'next/server';
import { isGeminiServerConfigured } from '@/lib/ai/gateway';

export async function GET() {
  return NextResponse.json({
    providers: {
      gemini: {
        configured: isGeminiServerConfigured(),
        source: 'server_env',
        defaultModel: 'gemini-helium',
      },
      openai: {
        configured: false,
        source: 'session_only',
        defaultModel: 'gpt-4o-mini',
      },
      anthropic: {
        configured: false,
        source: 'session_only',
        defaultModel: 'claude-3-5-sonnet-latest',
      },
      custom_openai: {
        configured: false,
        source: 'session_only',
        defaultModel: '',
      },
    },
  });
}
