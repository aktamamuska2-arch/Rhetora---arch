import { NextRequest, NextResponse } from 'next/server';
import { decisionProvider } from '@/lib/intelligence/decision-provider';
import { IntelligenceError, type DecisionQuestionSpec } from '@/lib/intelligence/types';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'evaluate' | 'health';
      input?: string;
      questions?: Record<string, DecisionQuestionSpec>;
    };

    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;

    if (body.action === 'health') {
      const health = await decisionProvider.healthCheck(userApiKeyHeader);
      return NextResponse.json(health, { status: health.available ? 200 : 503 });
    }

    const input = typeof body.input === 'string' ? body.input : '';
    const questions = body.questions && typeof body.questions === 'object' ? body.questions : {};

    const result = await decisionProvider.evaluateBatch(input, questions, undefined, userApiKeyHeader);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof IntelligenceError) {
      return NextResponse.json(
        {
          code: err.code,
          service: err.service,
          message: err.message,
        },
        { status: err.status }
      );
    }
    return NextResponse.json(
      {
        code: 'UPSTREAM_ERROR',
        service: 'decision',
        message: 'Terjadi kesalahan server saat mengevaluasi Decisions API.',
      },
      { status: 500 }
    );
  }
}
