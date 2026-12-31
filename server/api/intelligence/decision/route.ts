import { jsonResponse, type ApiRequest } from '@/server/http';
import { decisionProvider } from '@/lib/intelligence/decision-provider';
import { IntelligenceError, type DecisionQuestionSpec } from '@/lib/intelligence/types';

export async function POST(req: ApiRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'evaluate' | 'health';
      input?: string;
      questions?: Record<string, DecisionQuestionSpec>;
    };

    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;

    if (body.action === 'health') {
      const health = await decisionProvider.healthCheck(userApiKeyHeader);
      return jsonResponse(health, { status: health.available ? 200 : 503 });
    }

    const input = typeof body.input === 'string' ? body.input : '';
    const questions = body.questions && typeof body.questions === 'object' ? body.questions : {};

    const result = await decisionProvider.evaluateBatch(input, questions, undefined, userApiKeyHeader);
    return jsonResponse(result);
  } catch (err) {
    if (err instanceof IntelligenceError) {
      return jsonResponse(
        {
          code: err.code,
          service: err.service,
          message: err.message,
        },
        { status: err.status }
      );
    }
    return jsonResponse(
      {
        code: 'UPSTREAM_ERROR',
        service: 'decision',
        message: 'Terjadi kesalahan server saat mengevaluasi Decisions API.',
      },
      { status: 500 }
    );
  }
}
