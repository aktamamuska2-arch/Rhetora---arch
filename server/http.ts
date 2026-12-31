import type { Express, Request, Response } from 'express';

export interface ApiResponse {
  status: number;
  body: unknown;
}

export interface ApiRequest {
  headers: {
    get(name: string): string | null;
  };
  nextUrl: {
    searchParams: URLSearchParams;
  };
  json<T = unknown>(): Promise<T>;
}

export function jsonResponse(body: unknown, init?: { status?: number }): ApiResponse {
  return {
    status: init?.status ?? 200,
    body,
  };
}

export type ApiHandler = (req: ApiRequest) => Promise<ApiResponse>;

function toApiRequest(req: Request): ApiRequest {
  const fullUrl = new URL(req.originalUrl || req.url, `http://${req.headers.host || 'localhost'}`);
  return {
    headers: {
      get(name: string): string | null {
        const val = req.header(name);
        return typeof val === 'string' ? val : null;
      },
    },
    nextUrl: {
      searchParams: fullUrl.searchParams,
    },
    async json<T = unknown>(): Promise<T> {
      return req.body as T;
    },
  };
}

export function registerApiRoute(
  app: Express,
  method: 'get' | 'post',
  routePath: string,
  handler: ApiHandler
): void {
  app[method](routePath, async (req: Request, res: Response) => {
    try {
      const apiRes = await handler(toApiRequest(req));
      res.status(apiRes.status).json(apiRes.body);
    } catch {
      res.status(500).json({ ok: false, message: 'Terjadi kesalahan internal server.' });
    }
  });
}
