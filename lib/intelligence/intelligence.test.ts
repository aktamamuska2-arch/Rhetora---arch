import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeContentHash,
  estimateTokens,
  formatEmbeddingInput,
  guardEmbeddingLength,
  isAllowedDimension,
  validateVectorValues,
} from './task-format.ts';
import { validateDecisionRequest } from './decision-provider.ts';
import { interpretAmbiguityProbability, DECISION_PRESETS } from './decision-presets.ts';
import {
  cosineSimilarity,
  InMemoryVectorStore,
  normalizeVector,
  rankVectorRecords,
  vectorNorm,
} from './vector-store.ts';
import { computeDecisionMetrics, computeRetrievalMetrics } from './metrics.ts';
import { buildRhetoraCorpus } from './corpus.ts';
import { DECISION_QUALITY_BENCHMARK, SEMANTIC_RETRIEVAL_BENCHMARK } from './benchmarks.ts';
import { SEED_PASSAGES, SEED_QUESTIONS } from '../rhetora/seed/index.ts';
import { IntelligenceError, type VectorRecord } from './types.ts';

describe('Gemini Embedding 2 task formatting & guards', () => {
  it('embeds task instructions instead of deprecated task_type', () => {
    assert.equal(
      formatEmbeddingInput('search_query', 'implied author bias'),
      'task: search result | query: implied author bias'
    );
    assert.equal(
      formatEmbeddingInput('search_document', 'Full text body', 'Carbon Capture'),
      'title: Carbon Capture | text: Full text body'
    );
    assert.equal(
      formatEmbeddingInput('similarity', 'urban trees'),
      'task: sentence similarity | query: urban trees'
    );
    assert.equal(
      formatEmbeddingInput('classification', 'contrast failure'),
      'task: classification | query: contrast failure'
    );
  });

  it('guards input length beyond 8192 estimated tokens cleanly', () => {
    const shortText = 'short academic reading sentence';
    const shortRes = guardEmbeddingLength(shortText);
    assert.equal(shortRes.truncatedWarning, false);
    assert.equal(shortRes.text, shortText);

    const longText = 'academic '.repeat(5000);
    const longRes = guardEmbeddingLength(longText);
    assert.equal(longRes.truncatedWarning, true);
    assert.equal(longRes.estimatedTokens, 8192);
    assert.ok(longRes.text.length < longText.length);
    assert.ok(estimateTokens('hello world') > 0);
  });

  it('computes deterministic content hashes and validates dimensions/vectors', () => {
    assert.equal(computeContentHash('abc'), computeContentHash('abc'));
    assert.notEqual(computeContentHash('abc'), computeContentHash('abd'));

    assert.equal(isAllowedDimension(768), true);
    assert.equal(isAllowedDimension(1536), true);
    assert.equal(isAllowedDimension(3072), true);
    assert.equal(isAllowedDimension(512), false);

    assert.equal(validateVectorValues([0.1, 0.2, 0.3], 3).valid, true);
    assert.equal(validateVectorValues([0.1, 0.2], 3).valid, false);
    assert.equal(validateVectorValues([0, 0, 0], 3).valid, false);
    assert.equal(validateVectorValues([0.1, Number.NaN, 0.3], 3).valid, false);
  });
});

describe('Gemini Decision 2 request validation & presets', () => {
  it('validates keys, types, and criteria shapes strictly', () => {
    assert.equal(
      validateDecisionRequest('Passage text.', {
        answer_supported: {
          type: 'noul',
          instructions: 'Does passage support answer?',
          criteria: {
            true_description: 'Yes',
            false_description: 'No',
          },
        },
      }).valid,
      true
    );

    assert.equal(
      validateDecisionRequest('', {
        q1: { type: 'noul', instructions: 'Valid?' },
      }).valid,
      false
    );

    assert.equal(
      validateDecisionRequest('Text', {
        'bad key!': { type: 'noul', instructions: 'Valid?' },
      }).valid,
      false
    );

    assert.equal(
      validateDecisionRequest('Text', {
        only_one: {
          type: 'choice',
          instructions: 'Pick one',
          criteria: { a: 'Only option' },
        },
      }).valid,
      false
    );

    assert.equal(
      validateDecisionRequest('Text', {
        one_level: {
          type: 'score',
          instructions: 'Rate',
          criteria: ['Only one'],
        },
      }).valid,
      false
    );
  });

  it('validates all 7 shipped Decision presets (A–F + ADV) and ambiguity labels', () => {
    assert.equal(DECISION_PRESETS.length, 7);
    for (const preset of DECISION_PRESETS) {
      const check = validateDecisionRequest(preset.sharedInput, preset.questions);
      assert.equal(check.valid, true, `Preset ${preset.id} invalid: ${check.reason}`);
    }
    assert.equal(interpretAmbiguityProbability(0.1).tone, 'clear');
    assert.equal(interpretAmbiguityProbability(0.5).tone, 'caution');
    assert.equal(interpretAmbiguityProbability(0.8).tone, 'review');
  });
});

describe('VectorStore math, ranking & dimension compatibility', () => {
  const mkRec = (id: string, title: string, text: string, vector: number[], dims: 768 | 1536 | 3072 = 768): VectorRecord => ({
    id,
    kind: 'passage',
    title,
    text,
    metadata: { domainId: 'environment', passageId: id },
    vector,
    model: 'gemini-embedding-2',
    dimensions: dims,
    embeddingVersion: 'v1',
    contentHash: computeContentHash(text),
    indexedAt: '2026-12-21T00:00:00.000Z',
  });

  it('computes cosine similarity and normalization accurately', () => {
    const a = normalizeVector([3, 4]);
    assert.ok(Math.abs(vectorNorm(a) - 1) < 1e-6);
    assert.ok(Math.abs(cosineSimilarity([1, 0], [1, 0]) - 1) < 1e-6);
    assert.ok(Math.abs(cosineSimilarity([1, 0], [0, 1]) - 0) < 1e-6);
  });

  it('supports semantic, keyword, and hybrid RRF search and rejects dimension mismatches', async () => {
    const store = new InMemoryVectorStore();
    await store.upsertMany([
      mkRec('p1', 'Urban Canopy', 'shade cooling trees cities drought', [0.95, 0.05]),
      mkRec('p2', 'Deep Ocean', 'thermal vents tube worms biology', [0.05, 0.95]),
    ]);

    const sem = await store.search([1, 0], 'shade', { mode: 'semantic', topK: 2 });
    assert.equal(sem[0].record.id, 'p1');
    assert.ok(sem[0].similarityScore > sem[1].similarityScore);

    const kw = await store.search(null, 'volcanic tube worms', { mode: 'keyword', topK: 2 });
    assert.equal(kw[0].record.id, 'p2');

    const hyb = await store.search([0.9, 0.1], 'tube worms', { mode: 'hybrid', topK: 2 });
    assert.equal(hyb.length, 2);

    assert.throws(
      () =>
        rankVectorRecords(
          [mkRec('p1', 'A', 'text', [1, 0, 0])],
          [1, 0],
          'query',
          { mode: 'semantic' }
        ),
      (err: unknown) => err instanceof IntelligenceError && err.code === 'DIMENSION_MISMATCH'
    );
  });
});

describe('Evaluation metrics & Rhetora V1.1 benchmark integrity', () => {
  it('returns nulls cleanly when empty and computes exact metrics when populated', () => {
    const emptyDec = computeDecisionMetrics([]);
    assert.equal(emptyDec.accuracy, null);
    assert.equal(emptyDec.brierScore, null);

    const dec = computeDecisionMetrics(
      [
        { id: '1', expectedPositive: true, predictedProbability: 0.9, latencyMs: 200, inputTokens: 100 },
        { id: '2', expectedPositive: false, predictedProbability: 0.1, latencyMs: 300, inputTokens: 120 },
        { id: '3', expectedPositive: true, predictedProbability: 0.4, latencyMs: 250, inputTokens: 110 },
      ],
      0.5
    );
    assert.deepEqual(dec.confusionMatrix, { tp: 1, tn: 1, fp: 0, fn: 1 });
    assert.ok(Math.abs((dec.accuracy ?? 0) - 2 / 3) < 1e-6);
    assert.equal(dec.precision, 1);
    assert.equal(dec.recall, 0.5);
    assert.equal(dec.totalInputTokens, 330);

    const emptyRet = computeRetrievalMetrics([]);
    assert.equal(emptyRet.mrr, null);

    const ret = computeRetrievalMetrics(
      [
        { queryId: 'q1', relevantIds: ['a'], retrievedIds: ['b', 'a', 'c'], latencyMs: 100 },
        { queryId: 'q2', relevantIds: ['x'], retrievedIds: ['x', 'y', 'z'], latencyMs: 200 },
      ],
      3
    );
    assert.ok(Math.abs((ret.mrr ?? 0) - 0.75) < 1e-6);
    assert.equal(ret.recallAtK, 1);
  });

  it('ships 50 valid Decision benchmark cases and 30 Retrieval queries matching real corpus IDs', () => {
    assert.equal(DECISION_QUALITY_BENCHMARK.length, 50);
    assert.equal(SEMANTIC_RETRIEVAL_BENCHMARK.length, 30);

    const corpus = buildRhetoraCorpus(SEED_PASSAGES, SEED_QUESTIONS, { includeQuestions: false });
    const corpusIds = new Set(corpus.map((d) => d.id));

    for (const q of SEMANTIC_RETRIEVAL_BENCHMARK) {
      for (const relId of q.relevantIds) {
        assert.ok(corpusIds.has(relId), `Benchmark query ${q.id} references missing corpus ID: ${relId}`);
      }
    }
  });
});
