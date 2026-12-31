import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_EMBEDDING_DIMENSION, embeddingProvider } from '@/lib/intelligence/embedding-provider';
import { isAllowedDimension } from '@/lib/intelligence/task-format';
import {
  IntelligenceError,
  type EmbeddingDimension,
  type EmbeddingTaskFormat,
} from '@/lib/intelligence/types';

const ALLOWED_TASK_FORMATS: readonly EmbeddingTaskFormat[] = [
  'search_query',
  'search_document',
  'similarity',
  'classification',
];

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'query' | 'document' | 'batch' | 'health';
      text?: string;
      title?: string;
      taskFormat?: EmbeddingTaskFormat;
      dimensions?: number;
      items?: Array<{ title?: string; text: string }>;
    };

    const userApiKeyHeader = req.headers.get('x-rhetora-api-key')?.trim() || undefined;

    if (body.action === 'health') {
      const health = await embeddingProvider.healthCheck(userApiKeyHeader);
      return NextResponse.json(health, { status: health.available ? 200 : 503 });
    }

    const dim: EmbeddingDimension = isAllowedDimension(body.dimensions)
      ? body.dimensions
      : DEFAULT_EMBEDDING_DIMENSION;

    if (body.action === 'batch') {
      const taskFormat: EmbeddingTaskFormat =
        body.taskFormat && ALLOWED_TASK_FORMATS.includes(body.taskFormat)
          ? body.taskFormat
          : 'search_document';
      const items = Array.isArray(body.items) ? body.items : [];
      const batchRes = await embeddingProvider.embedBatch(items, taskFormat, dim, userApiKeyHeader);
      return NextResponse.json(batchRes);
    }

    if (body.action === 'document') {
      const res = await embeddingProvider.embedDocument(
        typeof body.title === 'string' ? body.title : '',
        typeof body.text === 'string' ? body.text : '',
        dim,
        userApiKeyHeader
      );
      return NextResponse.json(res);
    }

    // default: query
    const queryFormat: Exclude<EmbeddingTaskFormat, 'search_document'> =
      body.taskFormat && body.taskFormat !== 'search_document' && ALLOWED_TASK_FORMATS.includes(body.taskFormat)
        ? body.taskFormat
        : 'search_query';

    const res = await embeddingProvider.embedQuery(
      typeof body.text === 'string' ? body.text : '',
      queryFormat,
      dim,
      userApiKeyHeader
    );
    return NextResponse.json(res);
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
        service: 'embedding',
        message: 'Terjadi kesalahan server saat menghasilkan embedding.',
      },
      { status: 500 }
    );
  }
}
