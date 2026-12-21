import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiKeyFormat,
  GeminiZeroWaitPool,
  parseGeminiKeyPoolFromEnv,
  parseRetryDelayMs,
  resolveGeminiModelForTask,
  resolveGenerationModelTier,
} from './gemini-pool';
import {
  parseProviderKeyPoolFromEnv,
  resolveProviderModelsForCall,
  ZeroWaitProviderPool,
} from './provider-pool';
import { MAX_FAILOVER_MODELS, MAX_POOL_KEYS, normalizeFailoverModels } from './tiers';

// Synthetic test tokens built dynamically solely for format & rotation tests
function makeSyntheticAqKey(suffix: string): string {
  return `AQ.TestSyntheticPoolToken_${suffix}_0123456789`;
}

function makeSyntheticAizaKey(suffix: string): string {
  return `AIzaSyTestSyntheticPoolToken_${suffix}_0123456789`;
}

function makeSyntheticSkKey(suffix: string): string {
  return `sk-proj-synthetic_${suffix}_0123456789abcdef`;
}

function makeSyntheticAntKey(suffix: string): string {
  return `sk-ant-api03-synthetic_${suffix}_0123456789`;
}

test('classifyGeminiKeyFormat recognizes AQ, AIza, and rejects placeholders', () => {
  assert.equal(classifyGeminiKeyFormat(makeSyntheticAqKey('k1')), 'aq_token');
  assert.equal(classifyGeminiKeyFormat(makeSyntheticAizaKey('k2')), 'aiza_token');
  assert.equal(classifyGeminiKeyFormat('MY_GEMINI_API_KEY'), null);
  assert.equal(classifyGeminiKeyFormat('short'), null);
  assert.equal(classifyGeminiKeyFormat('PLACEHOLDER'), null);
});

test('parseGeminiKeyPoolFromEnv collects, deduplicates, and indexes 6 keys across env fields', () => {
  const k1 = makeSyntheticAqKey('slot01');
  const k2 = makeSyntheticAqKey('slot02');
  const k3 = makeSyntheticAizaKey('slot03');
  const k4 = makeSyntheticAqKey('slot04');
  const k5 = makeSyntheticAqKey('slot05');
  const k6 = makeSyntheticAizaKey('slot06');

  const pool = parseGeminiKeyPoolFromEnv({
    GEMINI_API_KEY: `"${k1}", MY_GEMINI_API_KEY`,
    GEMINI_API_KEYS: `${k2}\n${k3};${k1}`, // k1 duplicate must be ignored
    GEMINI_API_KEY_1: k4,
    GEMINI_API_KEY_2: k5,
    GEMINI_API_KEY_6: k6,
  });

  assert.equal(pool.length, 6);
  assert.deepEqual(
    pool.map((e) => e.slot),
    [1, 2, 3, 4, 5, 6]
  );
  assert.equal(pool[0].format, 'aq_token');
  assert.equal(pool[2].format, 'aiza_token');
});

test('parseProviderKeyPoolFromEnv enforces 6-key cap for custom_openai & anthropic', () => {
  const customKeys = Array.from({ length: 7 }, (_, i) => makeSyntheticSkKey(`c${i + 1}`));
  const customPool = parseProviderKeyPoolFromEnv('custom_openai', {
    CUSTOM_OPENAI_API_KEYS: customKeys.join(','),
  });

  assert.equal(MAX_POOL_KEYS, 6);
  assert.equal(customPool.length, 6);
  assert.deepEqual(
    customPool.map((e) => e.slot),
    [1, 2, 3, 4, 5, 6]
  );
  assert.equal(customPool[0].format, 'sk_token');

  const antKeys = Array.from({ length: 7 }, (_, i) => makeSyntheticAntKey(`a${i + 1}`));
  const antPool = parseProviderKeyPoolFromEnv('anthropic', {
    ANTHROPIC_API_KEYS: antKeys.join('\n'),
  });

  assert.equal(antPool.length, 6);
  assert.equal(antPool[0].format, 'sk_ant_token');
});

test('normalizeFailoverModels and resolveProviderModelsForCall enforce max 3 unique failover models', () => {
  assert.equal(MAX_FAILOVER_MODELS, 3);
  const normalized = normalizeFailoverModels([
    ' google/gemini-2.5-flash ',
    'auto',
    'deepseek/deepseek-chat:free',
    'google/gemini-2.5-flash',
    'meta-llama/llama-3.3-70b-instruct:free',
    'qwen/qwen3-32b',
  ]);

  assert.deepEqual(normalized, [
    'google/gemini-2.5-flash',
    'deepseek/deepseek-chat:free',
    'meta-llama/llama-3.3-70b-instruct:free',
  ]);

  const resolved = resolveProviderModelsForCall(
    'custom_openai',
    'model-1',
    ['model-2', 'model-1', 'model-3', 'model-4']
  );
  assert.deepEqual(resolved, ['model-1', 'model-2', 'model-3']);
});

test('6-key x 3-model zero-wait failover switches across all 6 keys then immediately fails over to model #2', async () => {
  const pool = new ZeroWaitProviderPool();
  const keys = parseProviderKeyPoolFromEnv('custom_openai', {
    CUSTOM_OPENAI_API_KEYS: Array.from({ length: 6 }, (_, i) =>
      makeSyntheticSkKey(`slot${i + 1}`)
    ).join(','),
  });
  const models = ['model-a', 'model-b', 'model-c'];
  const now = 2_000_000;
  const attempts: Array<{ slot: number; model: string }> = [];

  const res = await pool.execute({
    keys,
    models,
    nowFn: () => now,
    classifyError: (err) => ({
      kind: String(err).includes('429') ? 'rate_limit' : 'fatal',
      message: String(err),
    }),
    run: async (key, model) => {
      attempts.push({ slot: key.slot, model });
      if (model === 'model-a') {
        throw new Error('429 rate limit exceeded, retry in 45s');
      }
      return `ok-${key.slot}-${model}`;
    },
  });

  assert.equal(attempts.length, 7);
  assert.equal(attempts.filter((a) => a.model === 'model-a').length, 6);
  assert.equal(res.modelUsed, 'model-b');
  assert.equal(res.slotUsed, 1);
  assert.equal(res.modelFallbackUsed, true);
  assert.equal(res.failovers, 6);
  assert.equal(res.value, 'ok-1-model-b');

  // Slot #1 cooled down for model-a ONLY, still ready for model-b and model-c
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'model-a', now), false);
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'model-b', now), true);
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'model-c', now), true);
});

test('task-weight routing maps light -> flash-lite, medium -> helium, heavy -> hydrogen', () => {
  assert.equal(resolveGeminiModelForTask('auto', 'light'), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModelForTask('auto', 'medium'), 'gemini-helium');
  assert.equal(resolveGeminiModelForTask('auto', 'heavy'), 'gemini-4-hydrogen');

  assert.equal(
    resolveGenerationModelTier({
      difficulty: 2,
      cefrTarget: 'B2',
      questionCount: 5,
      passageWordCount: 360,
    }),
    'gemini-helium'
  );

  assert.equal(
    resolveGenerationModelTier({
      difficulty: 4,
      cefrTarget: 'B2+',
      questionCount: 6,
      passageWordCount: 380,
    }),
    'gemini-4-hydrogen'
  );

  assert.equal(
    resolveGenerationModelTier({
      difficulty: 3,
      cefrTarget: 'C1',
      questionCount: 6,
      passageWordCount: 360,
    }),
    'gemini-4-hydrogen'
  );
});

test('zero-wait failover isolates cooldown per (key, model) without blocking other models on same key', async () => {
  const pool = new GeminiZeroWaitPool();
  const keys = parseGeminiKeyPoolFromEnv({
    GEMINI_API_KEYS: [
      makeSyntheticAqKey('alpha'),
      makeSyntheticAqKey('beta'),
      makeSyntheticAqKey('gamma'),
    ].join(','),
  });

  let now = 1_000_000;
  const attempts: Array<{ slot: number; model: string }> = [];

  const res1 = await pool.executeGemini({
    keys,
    preferredModel: 'gemini-helium',
    allowModelFallback: false,
    nowFn: () => now,
    classifyError: (err) => ({
      kind: String(err).includes('429') ? 'rate_limit' : 'fatal',
      message: String(err),
    }),
    run: async (key, model) => {
      attempts.push({ slot: key.slot, model });
      if (key.slot === 1 && model === 'gemini-helium') {
        throw new Error('429 RESOURCE_EXHAUSTED retry in 30s');
      }
      return `ok-slot-${key.slot}`;
    },
  });

  assert.equal(res1.slotUsed, 2);
  assert.equal(res1.failovers, 1);
  assert.equal(attempts.length, 2);

  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'gemini-helium', now), false);
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'gemini-3.5-flash-lite', now), true);
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'gemini-4-hydrogen', now), true);

  const resLite = await pool.executeGemini({
    keys,
    preferredModel: 'gemini-3.5-flash-lite',
    allowModelFallback: false,
    nowFn: () => now,
    classifyError: () => ({ kind: 'fatal', message: 'fatal' }),
    run: async (key, model) => `lite-${key.slot}-${model}`,
  });
  assert.equal(resLite.slotUsed, 1);
  assert.equal(resLite.modelUsed, 'gemini-3.5-flash-lite');

  now += 31_000;
  assert.equal(pool.isSlotModelReady(keys[0].fingerprint, 'gemini-helium', now), true);
});

test('falls back to sibling tier model when all keys on preferred model are rate-limited', async () => {
  const pool = new GeminiZeroWaitPool();
  const keys = parseGeminiKeyPoolFromEnv({
    GEMINI_API_KEYS: [makeSyntheticAqKey('kA'), makeSyntheticAqKey('kB')].join(','),
  });
  const now = 5_000_000;

  const res = await pool.executeGemini({
    keys,
    preferredModel: 'gemini-helium',
    allowModelFallback: true,
    nowFn: () => now,
    classifyError: (err) => ({
      kind: String(err).includes('429') ? 'rate_limit' : 'fatal',
      message: String(err),
    }),
    run: async (key, model) => {
      if (model === 'gemini-helium') {
        throw new Error('429 RESOURCE_EXHAUSTED');
      }
      return `${model}@${key.slot}`;
    },
  });

  assert.equal(res.modelUsed, 'gemini-3.5-flash-lite');
  assert.equal(res.modelFallbackUsed, true);
  assert.equal(res.failovers, 2);

  const snapshot = pool.getStatusSnapshot(
    'gemini',
    keys,
    ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    undefined,
    now
  );
  assert.equal(snapshot.modelSummaries.find((m) => m.model === 'gemini-helium')?.readyKeys, 0);
  assert.equal(
    snapshot.modelSummaries.find((m) => m.model === 'gemini-3.5-flash-lite')?.readyKeys,
    2
  );
  assert.equal(snapshot.modelSummaries.find((m) => m.model === 'gemini-4-hydrogen')?.readyKeys, 2);
});

test('invalid key is skipped immediately and remaining cooldown is reported when all slots exhausted', async () => {
  const pool = new GeminiZeroWaitPool();
  const keys = parseGeminiKeyPoolFromEnv({
    GEMINI_API_KEYS: [makeSyntheticAqKey('bad1'), makeSyntheticAqKey('good2')].join(','),
  });
  const now = 9_000_000;

  const okRes = await pool.executeGemini({
    keys,
    preferredModel: 'gemini-4-hydrogen',
    allowModelFallback: false,
    nowFn: () => now,
    classifyError: (err) => ({
      kind: String(err).includes('401') ? 'invalid_key' : 'rate_limit',
      message: String(err),
    }),
    run: async (key) => {
      if (key.slot === 1) throw new Error('401 API_KEY_INVALID');
      return 'hydrogen-ok';
    },
  });

  assert.equal(okRes.slotUsed, 2);
  assert.equal(okRes.value, 'hydrogen-ok');
  assert.equal(parseRetryDelayMs('Quota exceeded, please retry in 25s'), 25_000);

  pool.markModelCooldown(keys[1].fingerprint, 'gemini-4-hydrogen', 40_000, '429', now);
  await assert.rejects(
    () =>
      pool.executeGemini({
        keys,
        preferredModel: 'gemini-4-hydrogen',
        allowModelFallback: false,
        nowFn: () => now,
        classifyError: () => ({ kind: 'rate_limit', message: '429' }),
        run: async () => 'unreachable',
      }),
    /40 dtk/
  );
});
