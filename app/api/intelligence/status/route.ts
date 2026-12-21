import { NextResponse } from 'next/server';
import { DECISIONS_API_VERSION, GEMINI_DECISION_2_MODEL, isGeminiKeyPresent } from '@/lib/intelligence/decision-provider';
import { ALLOWED_EMBEDDING_DIMENSIONS, GEMINI_EMBEDDING_2_MODEL, GEMINI_EMBEDDING_2_VERSION } from '@/lib/intelligence/task-format';

export async function GET() {
  const keyConfigured = isGeminiKeyPresent();
  return NextResponse.json({
    sdk: '@google/genai@3.12.0',
    apiVersion: DECISIONS_API_VERSION,
    decision: {
      model: GEMINI_DECISION_2_MODEL,
      status: 'preview',
      configured: keyConfigured,
      endpoint: 'ai.decisions.create (v1beta)',
      source: 'server_env',
      outputTokens: 0,
    },
    embedding: {
      model: GEMINI_EMBEDDING_2_MODEL,
      version: GEMINI_EMBEDDING_2_VERSION,
      status: 'ga',
      configured: keyConfigured,
      endpoint: 'ai.models.embedContent (v1beta)',
      source: 'server_env',
      allowedDimensions: ALLOWED_EMBEDDING_DIMENSIONS,
      defaultDimension: 768,
    },
  });
}
