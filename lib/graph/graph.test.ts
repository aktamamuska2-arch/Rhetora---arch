import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_COMPETENCY_GRAPH,
  buildCompetencyRetrievalFilter,
  buildEvidenceFromAttempt,
  canPromoteToCanonical,
  createEmptyLearnerDiagnosticGraph,
  createGraphProposal,
  deriveCompetencyStatus,
  evaluateInterventionEffectiveness,
  evaluateProposalGovernance,
  findPotentialOverlaps,
  getCrossDomainCompetencies,
  reconcileAssessmentSignals,
  runDiagnosticCycle,
  transitionProposalStatus,
  updateLearnerDiagnosticGraph,
  validateCanonicalGraph,
} from './index.ts';
import type { AttemptRecord, Question } from '../rhetora/types.ts';
import type { EvidenceRecord, InterventionRecord } from './types.ts';

function makeAttempt(overrides: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    id: overrides.id ?? `att-${Math.random().toString(36).slice(2, 7)}`,
    questionId: overrides.questionId ?? 'q01',
    passageId: overrides.passageId ?? 'p01',
    chapterId: overrides.chapterId ?? 'ch01',
    skillId: overrides.skillId ?? 'paraphrase.recognition',
    lessonType: overrides.lessonType ?? 'guided_practice',
    questionType: overrides.questionType ?? 'true_false_not_given',
    difficulty: overrides.difficulty ?? 2,
    userAnswer: overrides.userAnswer ?? 'FALSE',
    correct: overrides.correct ?? false,
    score: overrides.score ?? 0,
    usedHint: overrides.usedHint ?? false,
    responseTimeMs: overrides.responseTimeMs ?? 12000,
    errorCategory: overrides.errorCategory,
    timestamp: overrides.timestamp ?? '2026-12-21T01:00:00.000Z',
  };
}

function makeEvidence(overrides: Partial<EvidenceRecord> = {}): EvidenceRecord {
  return {
    id: overrides.id ?? `ev-${Math.random().toString(36).slice(2, 7)}`,
    competencyId: overrides.competencyId ?? 'comp:paraphrase.recognition',
    source: overrides.source ?? 'deterministic_evaluator',
    score: overrides.score ?? 0.5,
    correct: overrides.correct ?? (overrides.score ?? 0.5) >= 0.7,
    contextDomain: overrides.contextDomain ?? 'environment',
    errorPatternId: overrides.errorPatternId,
    uncertaintySource: overrides.uncertaintySource ?? 'deterministic',
    uncertaintyScore: overrides.uncertaintyScore,
    recordedAt: overrides.recordedAt ?? '2026-12-21T01:00:00.000Z',
  };
}

describe('Rhetora V1.2 Governed Competency Graph', () => {
  it('validates canonical graph structure, unique IDs, and valid endpoints', () => {
    const result = validateCanonicalGraph(CANONICAL_COMPETENCY_GRAPH);
    assert.equal(result.valid, true, result.issues.join('; '));
    assert.ok(CANONICAL_COMPETENCY_GRAPH.entities.length >= 25);
    assert.ok(CANONICAL_COMPETENCY_GRAPH.relationships.length >= 30);
  });

  it('keeps canonical graph deeply frozen and immutable at runtime', () => {
    assert.equal(Object.isFrozen(CANONICAL_COMPETENCY_GRAPH), true);
    assert.equal(Object.isFrozen(CANONICAL_COMPETENCY_GRAPH.entities), true);
    assert.equal(Object.isFrozen(CANONICAL_COMPETENCY_GRAPH.entities[0]), true);
    assert.throws(() => {
      (CANONICAL_COMPETENCY_GRAPH as { version: string }).version = '9.9.9';
    }, TypeError);
  });

  it('separates official IELTS assessment dimensions from diagnostic competencies', () => {
    const officialDims = CANONICAL_COMPETENCY_GRAPH.entities.filter(
      (e) => e.type === 'assessment_dimension'
    );
    assert.ok(officialDims.length >= 4);
    for (const dim of officialDims) {
      assert.equal(dim.isOfficialAssessmentDimension, true);
    }
    const competencies = CANONICAL_COMPETENCY_GRAPH.entities.filter(
      (e) => e.type === 'competency'
    );
    for (const comp of competencies) {
      assert.notEqual(comp.isOfficialAssessmentDimension, true);
    }
  });

  it('shares cross-domain competencies across Reading and Writing without duplicating nodes', () => {
    const shared = getCrossDomainCompetencies();
    assert.ok(shared.length >= 5);
    const ids = new Set(shared.map((e) => e.id));
    assert.equal(ids.size, shared.length);
    for (const e of shared) {
      assert.ok(e.domainIds.includes('domain:reading'));
      assert.ok(e.domainIds.includes('domain:writing'));
    }
  });

  it('marks every may_explain relationship strictly as hypothesis-only', () => {
    const mayExplain = CANONICAL_COMPETENCY_GRAPH.relationships.filter(
      (r) => r.type === 'may_explain'
    );
    assert.ok(mayExplain.length >= 3);
    for (const r of mayExplain) {
      assert.equal(r.isHypothesisOnly, true);
    }
  });

  it('enforces all 8 governance checks and blocks premature proposal validation', () => {
    const weakProposal = createGraphProposal({
      kind: 'new_indicator',
      proposedLabel: 'Baru',
      proposedEntityType: 'indicator',
      definition: 'Terlalu singkat',
      operationalMeasure: '?',
      pedagogicalRationale: 'Penting',
      supportingEvidenceIds: ['ev-1'],
      distinctContexts: ['environment'],
      source: 'generative_llm',
    });

    const evalWeak = evaluateProposalGovernance(weakProposal);
    assert.equal(evalWeak.checks.length, 8);
    assert.equal(evalWeak.eligibleForValidation, false);

    // Direct jump proposed -> validated must be blocked
    const directJump = transitionProposalStatus(weakProposal, 'validated', 'coba paksa');
    assert.equal(directJump.ok, false);

    // Even after moving to under_validation, weak proposal cannot become validated
    const underVal = transitionProposalStatus(weakProposal, 'under_validation', 'tinjau awal');
    assert.equal(underVal.ok, true);
    const blocked = transitionProposalStatus(underVal.proposal, 'validated', 'coba lolos');
    assert.equal(blocked.ok, false);
    assert.equal(canPromoteToCanonical(underVal.proposal), false);

    // Complete, well-evidenced non-overlapping proposal passes all 8 checks
    const strong = createGraphProposal({
      kind: 'new_indicator',
      proposedLabel: 'Deteksi hedging modal bertingkat',
      proposedEntityType: 'indicator',
      definition:
        'Kemampuan mengenali tingkat kepastian penulis saat modal verb dan adverbia digabung secara berlapis.',
      operationalMeasure:
        'Akurasi 3 soal TFNG khusus frasa hedging majemuk di lintas bacaan akademik.',
      pedagogicalRationale:
        'Mencegah salah tafsir klaim tentatif sebagai fakta absolut di Reading dan Writing Task 2.',
      supportingEvidenceIds: ['ev-a', 'ev-b', 'ev-c'],
      distinctContexts: ['environment', 'natural_sciences'],
      counterevidenceNotes: ['Dibandingkan dengan quantifier shift; mekanisme sintaksisnya berbeda.'],
      confidence: 0.85,
      source: 'human_review',
    });
    assert.deepEqual(findPotentialOverlaps('Contextual Vocabulary Usage'), ['comp:vocab.context']);
    const strongEval = evaluateProposalGovernance(strong);
    assert.equal(strongEval.eligibleForValidation, true);
    const step1 = transitionProposalStatus(strong, 'under_validation', 'mulai validasi');
    assert.equal(step1.ok, true);
    const step2 = transitionProposalStatus(step1.proposal, 'validated', 'lolos semua cek');
    assert.equal(step2.ok, true);
    assert.equal(canPromoteToCanonical(step2.proposal), true);
  });

  it('distinguishes insufficient_evidence from weak, inconsistent, improving, and transfer_verified', () => {
    const oneEv = [makeEvidence({ score: 0.0 })];
    const insuff = deriveCompetencyStatus(oneEv);
    assert.equal(insuff.status, 'insufficient_evidence');
    assert.equal(insuff.estimate, null);
    assert.equal(insuff.uncertaintySource, 'insufficient_data');

    const weakEv = [
      makeEvidence({ id: 'e1', score: 0.2, contextDomain: 'environment' }),
      makeEvidence({ id: 'e2', score: 0.3, contextDomain: 'environment' }),
    ];
    assert.equal(deriveCompetencyStatus(weakEv).status, 'weak');

    const inconsEv = [
      makeEvidence({ id: 'e1', score: 1.0, contextDomain: 'environment' }),
      makeEvidence({ id: 'e2', score: 0.1, contextDomain: 'economics_work' }),
    ];
    assert.equal(deriveCompetencyStatus(inconsEv).status, 'inconsistent');

    const impEv = [
      makeEvidence({ id: 'e1', score: 0.5, recordedAt: '2026-12-20T01:00:00Z' }),
      makeEvidence({ id: 'e2', score: 0.5, recordedAt: '2026-12-20T02:00:00Z' }),
      makeEvidence({ id: 'e3', score: 0.72, recordedAt: '2026-12-20T03:00:00Z' }),
      makeEvidence({ id: 'e4', score: 0.74, recordedAt: '2026-12-20T04:00:00Z' }),
    ];
    assert.equal(deriveCompetencyStatus(impEv).status, 'improving');

    const transferEv = [
      makeEvidence({ id: 'e1', score: 0.9, contextDomain: 'environment' }),
      makeEvidence({ id: 'e2', score: 0.85, contextDomain: 'natural_sciences' }),
    ];
    assert.equal(deriveCompetencyStatus(transferEv).status, 'transfer_verified');
  });

  it('keeps competing root-cause hypotheses with supporting and contradicting evidence without mutating canonical graph', () => {
    const versionBefore = CANONICAL_COMPETENCY_GRAPH.version;
    const evList: EvidenceRecord[] = [
      // Target TFNG weak with error pattern tfng_false_vs_not_given
      makeEvidence({
        id: 'ev-tfng-1',
        competencyId: 'comp:verification.fact_vs_claim',
        score: 0.0,
        errorPatternId: 'err:tfng_false_vs_not_given',
        contextDomain: 'environment',
        recordedAt: '2026-12-21T01:00:00Z',
      }),
      makeEvidence({
        id: 'ev-tfng-2',
        competencyId: 'comp:verification.fact_vs_claim',
        score: 0.2,
        errorPatternId: 'err:tfng_false_vs_not_given',
        contextDomain: 'environment',
        recordedAt: '2026-12-21T02:00:00Z',
      }),
      // Vocab actually strong (contradicting evidence for vocab root-cause hypothesis!)
      makeEvidence({
        id: 'ev-vocab-1',
        competencyId: 'comp:vocab.context',
        score: 0.95,
        contextDomain: 'natural_sciences',
        recordedAt: '2026-12-21T02:30:00Z',
      }),
      // Paraphrase weak (supporting evidence for paraphrase root-cause hypothesis!)
      makeEvidence({
        id: 'ev-para-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.25,
        contextDomain: 'environment',
        recordedAt: '2026-12-21T03:00:00Z',
      }),
    ];

    const graph = updateLearnerDiagnosticGraph(createEmptyLearnerDiagnosticGraph(), evList);
    assert.equal(CANONICAL_COMPETENCY_GRAPH.version, versionBefore);
    assert.ok(graph.hypotheses.length >= 2);

    const vocabHyp = graph.hypotheses.find((h) => h.candidateRootCauseId === 'comp:vocab.context');
    const paraHyp = graph.hypotheses.find(
      (h) => h.candidateRootCauseId === 'comp:paraphrase.recognition'
    );
    assert.ok(vocabHyp);
    assert.ok(paraHyp);
    assert.ok(vocabHyp!.contradictingEvidenceIds.includes('ev-vocab-1'));
    assert.ok(paraHyp!.supportingEvidenceIds.includes('ev-para-1'));
    assert.ok(vocabHyp!.alternativeHypothesisIds.includes(paraHyp!.id));
  });

  it('reconciles conflicting signals honestly and preserves uncertainty source', () => {
    const conflict = reconcileAssessmentSignals('comp:paraphrase.recognition', [
      {
        source: 'deterministic_evaluator',
        score: 1.0,
        uncertaintySource: 'deterministic',
      },
      {
        source: 'decision_model',
        score: 0.2,
        uncertaintySource: 'model_provided',
        uncertaintyValue: 0.12,
        rawDistribution: { pass: 0.2, fail: 0.8 },
      },
    ]);
    assert.equal(conflict.agreement, 'conflicting');
    assert.equal(conflict.requiresFollowup, true);
    assert.ok(conflict.flags.includes('deterministic_vs_decision_conflict'));
    assert.equal(conflict.uncertaintySummary.source, 'heuristic_app');

    const modelOnly = reconcileAssessmentSignals('comp:paraphrase.recognition', [
      {
        source: 'decision_model',
        score: 0.82,
        uncertaintySource: 'model_provided',
        uncertaintyValue: 0.18,
      },
    ]);
    assert.equal(modelOnly.uncertaintySummary.source, 'model_provided');
    assert.equal(modelOnly.uncertaintySummary.level, 0.18);
  });

  it('runs bounded diagnostic orchestrator, degrades safely on provider failure, and filters retrieval by competency', () => {
    const filter = buildCompetencyRetrievalFilter('comp:paraphrase.recognition', {
      domainId: 'environment',
      excludeIds: ['q-done'],
    });
    assert.equal(filter.skillId, 'paraphrase.recognition');
    assert.equal(filter.domainId, 'environment');

    const sampleQuestions = [
      { id: 'q-1', skillId: 'paraphrase.recognition' },
      { id: 'q-2', skillId: 'paraphrase.recognition' },
      { id: 'q-3', skillId: 'vocab.context' },
    ] as unknown as Question[];

    const degraded = runDiagnosticCycle({
      targetCompetencyId: 'comp:paraphrase.recognition',
      currentDiagnosticGraph: createEmptyLearnerDiagnosticGraph(),
      allEvidence: [makeEvidence({ score: 0.4 })],
      signals: [{ source: 'deterministic_evaluator', score: 0.4, uncertaintySource: 'deterministic' }],
      availableQuestions: sampleQuestions,
      degradedProviders: ['gemini-decision-2'],
    });

    assert.equal(degraded.finalStage, 'degraded_partial');
    assert.equal(degraded.trace.length, 7);
    assert.equal(degraded.interventionPlan?.resourceAction, 'use_existing_library');
    assert.equal(degraded.interventionPlan?.recommendedQuestionIds.length, 2);

    const scarce = runDiagnosticCycle({
      targetCompetencyId: 'comp:paraphrase.recognition',
      currentDiagnosticGraph: createEmptyLearnerDiagnosticGraph(),
      allEvidence: [],
      signals: [],
      availableQuestions: sampleQuestions,
      attemptedQuestionIds: ['q-1', 'q-2'],
    });
    assert.equal(scarce.interventionPlan?.resourceAction, 'request_generation');
  });

  it('tracks intervention outcomes from pending through transfer_verified and ignores unknown skills', () => {
    assert.equal(buildEvidenceFromAttempt(makeAttempt({ skillId: 'nonexistent.skill' }), 'env'), null);

    const baseInt: InterventionRecord = {
      id: 'int-1',
      competencyId: 'comp:paraphrase.recognition',
      interventionEntityId: 'int:paraphrase_contrast_drill',
      strategy: 'Contrast drill',
      source: 'existing_library',
      resourceIds: ['q01'],
      startedAt: '2026-12-21T01:00:00Z',
      beforeEstimate: 0.35,
      outcome: 'pending',
    };

    const pending = evaluateInterventionEffectiveness(baseInt, [], 'environment');
    assert.equal(pending.outcome, 'pending');

    const transferred = evaluateInterventionEffectiveness(
      baseInt,
      [
        makeEvidence({
          id: 'ev-after-1',
          competencyId: 'comp:paraphrase.recognition',
          score: 0.85,
          contextDomain: 'economics_work',
          recordedAt: '2026-12-21T02:00:00Z',
        }),
      ],
      'environment'
    );
    assert.equal(transferred.outcome, 'transfer_verified');
    assert.equal(transferred.transferContextDomain, 'economics_work');
  });
});
