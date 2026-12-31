import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { registerApiRoute } from './server/http';
import { GET as getAiStatus } from './server/api/ai/status/route';
import { POST as postAiTest } from './server/api/ai/test/route';
import { POST as postAiGenerate } from './server/api/ai/generate/route';
import { POST as postDiagnosticAnalyze } from './server/api/diagnostic/analyze/route';
import { GET as getIntelligenceStatus } from './server/api/intelligence/status/route';
import { POST as postIntelligenceDecision } from './server/api/intelligence/decision/route';
import { POST as postIntelligenceEmbed } from './server/api/intelligence/embed/route';
import { POST as postLearningReconstruct } from './server/api/learning/reconstruct/route';
import { POST as postMatriculationGenerate } from './server/api/matriculation/generate/route';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT) || 3000;

function loadDotEnvIfPresent(rootDir: string): void {
  for (const file of ['.env.local', '.env']) {
    const fullPath = path.join(rootDir, file);
    if (!fs.existsSync(fullPath)) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      if (process.env[key] !== undefined) continue;
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  }
}

async function startServer(): Promise<void> {
  const rootDir = fs.existsSync(path.join(__dirname, 'index.html'))
    ? __dirname
    : path.resolve(__dirname, '..');

  loadDotEnvIfPresent(rootDir);

  const app = express();
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  // Server-side API routes (all secrets stay strictly on the server)
  registerApiRoute(app, 'get', '/api/ai/status', getAiStatus);
  registerApiRoute(app, 'post', '/api/ai/test', postAiTest);
  registerApiRoute(app, 'post', '/api/ai/generate', postAiGenerate);
  registerApiRoute(app, 'post', '/api/diagnostic/analyze', postDiagnosticAnalyze);
  registerApiRoute(app, 'get', '/api/intelligence/status', getIntelligenceStatus);
  registerApiRoute(app, 'post', '/api/intelligence/decision', postIntelligenceDecision);
  registerApiRoute(app, 'post', '/api/intelligence/embed', postIntelligenceEmbed);
  registerApiRoute(app, 'post', '/api/learning/reconstruct', postLearningReconstruct);
  registerApiRoute(app, 'post', '/api/matriculation/generate', postMatriculationGenerate);

  // Unknown API endpoints return JSON 404 instead of SPA index.html
  app.all(/^\/api(?:\/.*)?$/, (_req, res) => {
    res.status(404).json({ ok: false, message: 'Endpoint API tidak ditemukan.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: rootDir,
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : undefined,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(rootDir, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );
    app.get(/.*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Rhetora React+Vite+Express server running on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Rhetora server:', err);
  process.exit(1);
});
