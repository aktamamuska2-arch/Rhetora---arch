import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_COMPETENCY_GRAPH,
  buildCanonicalIntegrationCandidate,
  buildCompetencyAwareRetrievalQuery,
  buildCompetencyRetrievalFilter,
  buildEvidenceFromAttempt,
  classifyEntityOverlap,
  classifyProposalConfidence,
  createEmptyLearnerDiagnosticGraph,
  createGraphProposal,
  deduplicateEvidenceRecords,
  deriveCompetencyStatus,
  evaluateDiagnosticTrigger,
  evaluateInterventionEffectiveness,
  evaluateProposalGovernance,
  getCrossDomainCompetencies,
  getOfficialWritingDimensionsForTask,
  isReadyForMaintainerIntegration,
  rankInterventionCandidates,
  reconcileAssessmentSignals,
  rehydrateLearnerDiagnosticGraph,
  resolveCanonicalEntityId,
  runDiagnosticCycle,
  transitionProposalStatus,
  updateLearnerDiagnosticGraph,
  validateCanonicalGraph,
  verifyProposalEvidence,
} from './index.ts';
import type { AttemptRecord, Passage, Question } from '../rhetora/types.ts';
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
    attemptId: overrides.attemptId,
    isSynthetic: overrides.isSynthetic,
    uncertaintySource: overrides.uncertaintySource ?? 'deterministic',
    uncertaintyScore: overrides.uncertaintyScore,
    recordedAt: overrides.recordedAt ?? '2026-12-21T01:00:00.000Z',
  };
}

describe('Rhetora V1.3 Governed Competency Graph & Reliability Hardening', () => {
  it('validates canonical graph v1.1.0, deep freeze, and strict IELTS ontology', () => {
    const result = validateCanonicalGraph(CANONICAL_COMPETENCY_GRAPH);
    assert.equal(result.valid, true, result.issues.join('; '));
    assert.equal(CANONICAL_COMPETENCY_GRAPH.version, '1.1.0');
    assert.equal(Object.isFrozen(CANONICAL_COMPETENCY_GRAPH), true);
    assert.equal(Object.isFrozen(CANONICAL_COMPETENCY_GRAPH.entities[0]), true);
    assert.throws(() => {
      (CANONICAL_COMPETENCY_GRAPH as { version: string }).version = '9.9.9';
    }, TypeError);

    // Reading: dim:reading_precision is internal_diagnostic (NOT official IELTS rubric)
    const readingPrecision = CANONICAL_COMPETENCY_GRAPH.entities.find(
      (e) => e.id === 'dim:reading_precision'
    );
    assert.ok(readingPrecision);
    assert.equal(readingPrecision!.dimensionKind, 'internal_diagnostic');
    assert.equal(readingPrecision!.isOfficialAssessmentDimension, false);

    // Reading: dim:reading_raw_outcome represents official raw-score -> band outcome
    const readingOutcome = CANONICAL_COMPETENCY_GRAPH.entities.find(
      (e) => e.id === 'dim:reading_raw_outcome'
    );
    assert.ok(readingOutcome);
    assert.equal(readingOutcome!.dimensionKind, 'official_outcome');
    assert.equal(readingOutcome!.isOfficialAssessmentDimension, true);

    // Writing: Task 1 Task Achievement vs Task 2 Task Response strictly separated
    const task1Dims = getOfficialWritingDimensionsForTask('task_1').map((d) => d.id);
    const task2Dims = getOfficialWritingDimensionsForTask('task_2').map((d) => d.id);
    assert.ok(task1Dims.includes('dim:writing_task_achievement'));
    assert.ok(!task1Dims.includes('dim:writing_task_response'));
    assert.ok(task2Dims.includes('dim:writing_task_response'));
    assert.ok(!task2Dims.includes('dim:writing_task_achievement'));

    // Legacy ID compatibility
    assert.equal(
      resolveCanonicalEntityId('dim:writing_task_response_achievement'),
      'dim:writing_task_response'
    );

    // Cross-domain shared competencies are not duplicated
    const shared = getCrossDomainCompetencies();
    assert.equal(new Set(shared.map((e) => e.id)).size, shared.length);
    for (const e of shared) {
      assert.ok(e.domainIds.includes('domain:reading'));
      assert.ok(e.domainIds.includes('domain:writing'));
    }

    // Every may_explain relationship is hypothesis-only
    for (const r of CANONICAL_COMPETENCY_GRAPH.relationships.filter((x) => x.type === 'may_explain')) {
      assert.equal(r.isHypothesisOnly, true);
    }
  });

  it('rejects nonexistent, synthetic, and irrelevant evidence references and blocks missing confidence', () => {
    const storedReal: EvidenceRecord[] = [
      makeEvidence({ id: 'ev-real-1', competencyId: 'comp:paraphrase.recognition', contextDomain: 'environment' }),
      makeEvidence({ id: 'ev-real-2', competencyId: 'comp:paraphrase.recognition', contextDomain: 'natural_sciences' }),
      makeEvidence({ id: 'ev-real-3', competencyId: 'comp:paraphrase.recognition', contextDomain: 'history_culture' }),
      makeEvidence({
        id: 'ev-synth-1',
        competencyId: 'comp:paraphrase.recognition',
        contextDomain: 'technology',
        isSynthetic: true,
      }),
      makeEvidence({ id: 'ev-other-comp', competencyId: 'comp:vocab.context', contextDomain: 'economics_work' }),
    ];

    // Verify synthetic / missing / irrelevant filtering
    const verification = verifyProposalEvidence(
      {
        kind: 'new_indicator',
        relatedCompetencyId: 'comp:paraphrase.recognition',
        supportingEvidenceIds: ['ev-real-1', 'ev-missing-99', 'ev-synth-1', 'ev-other-comp'],
      },
      storedReal
    );
    assert.deepEqual(verification.verifiedIds, ['ev-real-1']);
    assert.deepEqual(verification.missingIds, ['ev-missing-99']);
    assert.deepEqual(verification.syntheticIds, ['ev-synth-1']);
    assert.deepEqual(verification.irrelevantIds, ['ev-other-comp']);
    assert.deepEqual(verification.derivedContexts, ['environment']);

    // Missing confidence MUST NOT auto-pass
    assert.equal(classifyProposalConfidence(undefined, 0.7), 'missing');
    assert.equal(classifyProposalConfidence(1.5, 0.7), 'invalid');
    assert.equal(classifyProposalConfidence(0.4, 0.7), 'below_threshold');
    assert.equal(classifyProposalConfidence(0.85, 0.7), 'valid');

    const missingConfProposal = createGraphProposal(
      {
        kind: 'new_indicator',
        proposedLabel: 'Deteksi hedging modal bertingkat',
        proposedEntityType: 'indicator',
        relatedCompetencyId: 'comp:paraphrase.recognition',
        definition:
          'Kemampuan mengenali tingkat kepastian penulis saat modal verb dan adverbia digabung secara berlapis.',
        operationalMeasure: 'Akurasi 3 soal TFNG khusus frasa hedging majemuk di lintas bacaan.',
        pedagogicalRationale: 'Mencegah salah tafsir klaim tentatif sebagai fakta absolut di Reading.',
        supportingEvidenceIds: ['ev-real-1', 'ev-real-2', 'ev-real-3'],
        counterevidenceNotes: ['Berbeda dari quantifier shift numerik.'],
        source: 'generative_llm',
      },
      storedReal
    );
    const missingEval = evaluateProposalGovernance(missingConfProposal, storedReal);
    assert.equal(missingEval.confidenceStatus, 'missing');
    assert.equal(missingEval.eligibleForValidation, false);

    // Overlap classification separates exact_duplicate vs potential_overlap vs related_distinct vs none
    assert.equal(
      classifyEntityOverlap('Contextual Vocabulary Usage').classification,
      'exact_duplicate'
    );
    assert.equal(
      classifyEntityOverlap('Contextual Vocabulary Usage Control').classification,
      'potential_overlap'
    );
    assert.equal(
      classifyEntityOverlap('Contextual Vocabulary Control').classification,
      'related_distinct'
    );
    assert.equal(
      classifyEntityOverlap('Deteksi hedging modal bertingkat').classification,
      'none'
    );

    // Strong proposal with real verified evidence & explicit confidence passes and builds maintainer candidate JSON
    const strong = createGraphProposal(
      {
        kind: 'new_indicator',
        proposedLabel: 'Deteksi hedging modal bertingkat',
        proposedEntityType: 'indicator',
        relatedCompetencyId: 'comp:paraphrase.recognition',
        definition:
          'Kemampuan mengenali tingkat kepastian penulis saat modal verb dan adverbia digabung secara berlapis.',
        operationalMeasure: 'Akurasi 3 soal TFNG khusus frasa hedging majemuk di lintas bacaan.',
        pedagogicalRationale: 'Mencegah salah tafsir klaim tentatif sebagai fakta absolut di Reading.',
        supportingEvidenceIds: ['ev-real-1', 'ev-real-2', 'ev-real-3'],
        counterevidenceNotes: ['Dibandingkan dengan quantifier shift; mekanisme sintaksisnya berbeda.'],
        confidence: 0.85,
        confidenceSource: 'heuristic_app',
        source: 'user_submission',
      },
      storedReal
    );
    // Distinct contexts derived strictly from verified EvidenceRecords
    assert.equal(strong.distinctContexts.length, 3);
    assert.equal(strong.reviewProvenance.length, 0);

    const directJump = transitionProposalStatus(strong, 'validated', 'lompat langsung', storedReal);
    assert.equal(directJump.ok, false);

    const step1 = transitionProposalStatus(strong, 'under_validation', 'tinjau awal', storedReal, {
      authority: 'automated_governance',
      reviewerLabel: 'Governance Check',
    });
    assert.equal(step1.ok, true);
    assert.equal(isReadyForMaintainerIntegration(step1.proposal, storedReal), false);

    const step2 = transitionProposalStatus(step1.proposal, 'validated', 'lolos semua cek', storedReal, {
      authority: 'human_curator',
      reviewerLabel: 'Kurator Uji',
    });
    assert.equal(step2.ok, true);
    assert.equal(step2.proposal.source, 'user_submission');
    assert.equal(step2.proposal.reviewProvenance.length, 2);
    assert.equal(step2.proposal.reviewProvenance[1].authority, 'human_curator');
    assert.equal(isReadyForMaintainerIntegration(step2.proposal, storedReal), true);

    const candidateJson = buildCanonicalIntegrationCandidate(step2.proposal, storedReal);
    assert.ok(candidateJson);
    const parsed = JSON.parse(candidateJson!);
    assert.equal(parsed.schema, 'rhetora-canonical-integration-candidate/v1');
    assert.equal(parsed.verifiedEvidenceIds.length, 3);
    assert.equal(CANONICAL_COMPETENCY_GRAPH.entities.some((e) => e.label === strong.proposedLabel), false);
  });

  it('distinguishes cross_context_consistent from intervention-backed transfer_verified', () => {
    const oneEv = [makeEvidence({ score: 0.0 })];
    assert.equal(deriveCompetencyStatus(oneEv).status, 'insufficient_evidence');
    assert.equal(deriveCompetencyStatus(oneEv).estimate, null);

    const weakEv = [
      makeEvidence({ id: 'w1', score: 0.2, contextDomain: 'environment' }),
      makeEvidence({ id: 'w2', score: 0.3, contextDomain: 'environment' }),
    ];
    assert.equal(deriveCompetencyStatus(weakEv).status, 'weak');

    const inconsEv = [
      makeEvidence({ id: 'i1', score: 1.0, contextDomain: 'environment' }),
      makeEvidence({ id: 'i2', score: 0.1, contextDomain: 'economics_work' }),
    ];
    assert.equal(deriveCompetencyStatus(inconsEv).status, 'inconsistent');

    // Strong multi-context performance WITHOUT an intervention MUST be cross_context_consistent, NOT transfer_verified
    const multiContextNoInt = [
      makeEvidence({ id: 'm1', score: 0.9, contextDomain: 'environment' }),
      makeEvidence({ id: 'm2', score: 0.85, contextDomain: 'natural_sciences' }),
    ];
    assert.equal(deriveCompetencyStatus(multiContextNoInt, []).status, 'cross_context_consistent');

    // Synthetic evidence is ignored when deriving real learner status
    const withSyntheticOnly = [
      makeEvidence({ id: 's1', score: 0.95, contextDomain: 'environment', isSynthetic: true }),
      makeEvidence({ id: 's2', score: 0.95, contextDomain: 'natural_sciences', isSynthetic: true }),
    ];
    assert.equal(deriveCompetencyStatus(withSyntheticOnly, []).status, 'insufficient_evidence');

    // Transfer verified ONLY with intervention outcome = transfer_verified AND no contradictory recent failure
    const verifiedInt: InterventionRecord = {
      id: 'int-v',
      competencyId: 'comp:paraphrase.recognition',
      interventionEntityId: 'int:paraphrase_contrast_drill',
      strategy: 'Contrast drill',
      source: 'existing_library',
      resourceIds: ['q01'],
      baselineContextDomain: 'environment',
      startedAt: '2026-12-21T01:00:00Z',
      beforeEstimate: 0.35,
      outcome: 'transfer_verified',
    };
    assert.equal(
      deriveCompetencyStatus(multiContextNoInt, [verifiedInt]).status,
      'transfer_verified'
    );

    const contradictoryLatest = [
      ...multiContextNoInt,
      makeEvidence({
        id: 'm3',
        score: 0.1,
        contextDomain: 'history_culture',
        recordedAt: '2026-12-21T05:00:00Z',
      }),
    ];
    assert.notEqual(
      deriveCompetencyStatus(contradictoryLatest, [verifiedInt]).status,
      'transfer_verified'
    );
  });

  it('strictly gates intervention effectiveness reassessment lifecycle', () => {
    assert.equal(buildEvidenceFromAttempt(makeAttempt({ skillId: 'nonexistent.skill' }), 'env'), null);

    const baseInt: InterventionRecord = {
      id: 'int-1',
      competencyId: 'comp:paraphrase.recognition',
      interventionEntityId: 'int:paraphrase_contrast_drill',
      strategy: 'Contrast drill',
      source: 'existing_library',
      resourceIds: ['q01'],
      baselineContextDomain: 'environment',
      preEvidenceIds: ['pre-1'],
      startedAt: '2026-12-21T01:00:00Z',
      beforeEstimate: 0.35,
      outcome: 'pending',
    };

    // Single post-intervention evidence in another domain is immediate_gain, NOT yet transfer_verified
    const singlePost = evaluateInterventionEffectiveness(baseInt, [
      makeEvidence({
        id: 'post-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.85,
        contextDomain: 'economics_work',
        recordedAt: '2026-12-21T02:00:00Z',
      }),
    ]);
    assert.equal(singlePost.outcome, 'immediate_gain');

    // >= 2 post-intervention records with strong transfer context + baseline improvement = transfer_verified
    const twoPost = evaluateInterventionEffectiveness(baseInt, [
      makeEvidence({
        id: 'pre-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.9,
        contextDomain: 'economics_work',
        recordedAt: '2026-12-21T01:30:00Z',
      }), // excluded because in preEvidenceIds
      makeEvidence({
        id: 'post-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.85,
        contextDomain: 'economics_work',
        recordedAt: '2026-12-21T02:00:00Z',
      }),
      makeEvidence({
        id: 'post-2',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.8,
        contextDomain: 'natural_sciences',
        recordedAt: '2026-12-21T03:00:00Z',
      }),
    ]);
    assert.equal(twoPost.outcome, 'transfer_verified');
    assert.equal(twoPost.postEvidenceIds?.length, 2);
    assert.equal(twoPost.transferContextDomain, 'economics_work');

    // Contradictory latest post failure prevents transfer_verified
    const contradicted = evaluateInterventionEffectiveness(baseInt, [
      makeEvidence({
        id: 'post-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.9,
        contextDomain: 'economics_work',
        recordedAt: '2026-12-21T02:00:00Z',
      }),
      makeEvidence({
        id: 'post-2',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.1,
        contextDomain: 'natural_sciences',
        recordedAt: '2026-12-21T03:00:00Z',
      }),
    ]);
    assert.equal(contradicted.outcome, 'no_gain');
  });

  it('preserves historical snapshots while deduplicating evidence during IndexedDB rehydration', () => {
    const legacyAttempt = makeAttempt({
      id: 'att-dup',
      skillId: 'paraphrase.recognition',
      score: 0.8,
      correct: true,
      timestamp: '2026-12-21T03:00:00Z',
    });
    const ev1 = makeEvidence({
      id: 'ev-att-dup',
      attemptId: 'att-dup',
      score: 0.8,
      contextDomain: 'environment',
      recordedAt: '2026-12-21T03:00:00Z',
    });
    const ev2 = makeEvidence({
      id: 'ev-2',
      attemptId: 'att-2',
      score: 0.9,
      contextDomain: 'natural_sciences',
      recordedAt: '2026-12-21T04:00:00Z',
    });
    assert.equal(deduplicateEvidenceRecords([ev1, ev1, ev2]).length, 2);

    const rehydrated = rehydrateLearnerDiagnosticGraph({
      persistedCompetencies: [
        {
          competencyId: 'comp:paraphrase.recognition',
          estimate: 0.1, // stale cached value — must be recomputed!
          status: 'weak',
          observationCount: 1,
          distinctContexts: ['environment'],
          uncertaintySource: 'heuristic_app',
          uncertaintyLevel: 0.5,
          trend: 'flat',
          evidenceIds: ['ev-att-dup'],
          relatedErrorPatternIds: [],
          interventionIds: [],
          reassessmentOutcomes: [],
          history: [
            {
              timestamp: '2026-12-20T01:00:00Z',
              estimate: 0.25,
              status: 'weak',
              observationCount: 1,
            },
          ],
          lastAssessedAt: '2026-12-20T01:00:00Z',
        },
      ],
      persistedHypotheses: [],
      storedEvidence: [ev1, ev1, ev2, { broken: true } as unknown as EvidenceRecord],
      interventions: [],
      legacyAttempts: [legacyAttempt],
      passageDomainMap: new Map([['p01', 'environment']]),
    });

    assert.equal(rehydrated.evidenceRecords.length, 2);
    const st = rehydrated.diagnosticGraph.competencyStates['comp:paraphrase.recognition'];
    assert.ok(st);
    assert.equal(st.estimate, 0.85);
    assert.equal(st.status, 'cross_context_consistent');
    assert.ok(st.history.length >= 2);
    assert.equal(st.history[0].estimate, 0.25);
  });

  it('keeps competing root-cause hypotheses bounded with supporting & contradicting evidence', () => {
    const evList: EvidenceRecord[] = [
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
      makeEvidence({
        id: 'ev-vocab-1',
        competencyId: 'comp:vocab.context',
        score: 0.95,
        contextDomain: 'natural_sciences',
        recordedAt: '2026-12-21T02:30:00Z',
      }),
      makeEvidence({
        id: 'ev-para-1',
        competencyId: 'comp:paraphrase.recognition',
        score: 0.25,
        contextDomain: 'environment',
        recordedAt: '2026-12-21T03:00:00Z',
      }),
    ];

    const graph = updateLearnerDiagnosticGraph(createEmptyLearnerDiagnosticGraph(), evList);
    assert.ok(graph.hypotheses.length >= 2 && graph.hypotheses.length <= 4);
    const vocabHyp = graph.hypotheses.find((h) => h.candidateRootCauseId === 'comp:vocab.context');
    const paraHyp = graph.hypotheses.find((h) => h.candidateRootCauseId === 'comp:paraphrase.recognition');
    assert.ok(vocabHyp?.contradictingEvidenceIds.includes('ev-vocab-1'));
    assert.ok(paraHyp?.supportingEvidenceIds.includes('ev-para-1'));
  });

  it('enforces selective diagnostic trigger policy and fallback competency-aware retrieval', () => {
    const emptyGraph = createEmptyLearnerDiagnosticGraph();

    // Single error MUST NOT escalate to AI/persistent weakness
    const singleErr = [
      makeEvidence({ id: 'se-1', score: 0, correct: false, errorPatternId: 'err:paraphrase_gap' }),
    ];
    const trigSingle = evaluateDiagnosticTrigger(singleErr, 'comp:paraphrase.recognition', emptyGraph);
    assert.equal(trigSingle.shouldEscalate, false);
    assert.equal(trigSingle.recommendedDepth, 'none');

    // Repeated errors with recurring error pattern escalate to ai_assisted
    const repeatErr = [
      makeEvidence({ id: 're-1', score: 0, correct: false, errorPatternId: 'err:paraphrase_gap' }),
      makeEvidence({ id: 're-2', score: 0, correct: false, errorPatternId: 'err:paraphrase_gap' }),
    ];
    const trigRepeat = evaluateDiagnosticTrigger(repeatErr, 'comp:paraphrase.recognition', emptyGraph);
    assert.equal(trigRepeat.shouldEscalate, true);
    assert.equal(trigRepeat.recommendedDepth, 'ai_assisted');
    assert.ok(trigRepeat.reasons.includes('repeated_errors'));
    assert.ok(trigRepeat.reasons.includes('recurring_error_pattern'));

    // Retrieval strictly excludes unapproved questions and falls back cleanly without semantic index
    const filter = buildCompetencyRetrievalFilter('comp:paraphrase.recognition', {
      domainId: 'environment',
    });
    assert.equal(filter.skillId, 'paraphrase.recognition');

    const query = buildCompetencyAwareRetrievalQuery('comp:paraphrase.recognition', {
      errorPatternId: 'err:paraphrase_gap',
    });
    assert.ok(query.includes('Paraphrase'));

    const questions = [
      {
        id: 'q-ok-1',
        passageId: 'p-env',
        skillId: 'paraphrase.recognition',
        skillLabel: 'Paraphrase',
        prompt: 'Identify the paraphrase shift in the passage.',
        difficulty: 2,
        validationStatus: 'approved',
      },
      {
        id: 'q-ok-2',
        passageId: 'p-sci',
        skillId: 'paraphrase.recognition',
        skillLabel: 'Paraphrase',
        prompt: 'Which sentence preserves the exact meaning?',
        difficulty: 2,
        validationStatus: 'approved',
      },
      {
        id: 'q-draft',
        passageId: 'p-sci',
        skillId: 'paraphrase.recognition',
        skillLabel: 'Paraphrase',
        prompt: 'Draft question must never be recommended.',
        difficulty: 2,
        validationStatus: 'draft',
      },
    ] as unknown as Question[];
    const passages = [
      { id: 'p-env', domainId: 'environment', title: 'Climate Policy' },
      { id: 'p-sci', domainId: 'natural_sciences', title: 'Solar Flares' },
    ] as unknown as Passage[];

    const ranked = rankInterventionCandidates(questions, passages, 'comp:paraphrase.recognition', {
      queryText: query,
      excludeDomainId: 'environment',
      semanticHits: null,
    });
    assert.equal(ranked.decision.modeUsed, 'metadata_keyword_fallback');
    assert.equal(ranked.selectedQuestions.length, 2);
    assert.equal(ranked.selectedQuestions[0].id, 'q-ok-2'); // prioritizes different context domain

    const cycle = runDiagnosticCycle({
      targetCompetencyId: 'comp:paraphrase.recognition',
      currentDiagnosticGraph: emptyGraph,
      allEvidence: repeatErr,
      signals: [{ source: 'deterministic_evaluator', score: 0.2, uncertaintySource: 'deterministic' }],
      availableQuestions: questions,
      availablePassages: passages,
      executionMode: 'live_learner_activity',
      degradedProviders: ['gemini-decision-2'],
    });
    assert.equal(cycle.executionMode, 'live_learner_activity');
    assert.equal(cycle.finalStage, 'degraded_partial');
    assert.equal(cycle.interventionPlan?.resourceAction, 'use_existing_library');

    const conflict = reconcileAssessmentSignals('comp:paraphrase.recognition', [
      { source: 'deterministic_evaluator', score: 1, uncertaintySource: 'deterministic' },
      {
        source: 'decision_model',
        score: 0.1,
        uncertaintySource: 'model_provided',
        uncertaintyValue: 0.15,
      },
    ]);
    assert.equal(conflict.agreement, 'conflicting');
    assert.equal(conflict.requiresFollowup, true);
  });
});
