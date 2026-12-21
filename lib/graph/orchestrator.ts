import {
  getCanonicalEntity,
  getInterventionsFor,
  getPrerequisitesFor,
  resolveCanonicalEntityId,
} from './canonical';
import {
  deduplicateEvidenceRecords,
  updateLearnerDiagnosticGraph,
} from './learner-diagnostic';
import { reconcileAssessmentSignals } from './reconciliation';
import type { Passage, Question } from '@/lib/rhetora/types';
import type { VectorSearchResult } from '@/lib/intelligence/types';
import type {
  AssessmentSignal,
  DiagnosticExplanation,
  DiagnosticTriggerReason,
  DiagnosticTriggerResult,
  EvidenceRecord,
  InterventionPlan,
  InterventionRecord,
  LearnerDiagnosticGraph,
  OrchestrationCycleResult,
  OrchestrationStepLog,
  RetrievalDecisionInfo,
} from './types';

export interface DiagnosticTriggerConfig {
  minRepeatedErrors: number;
  recentWindow: number;
  minRecurringPatternCount: number;
}

export const DEFAULT_TRIGGER_CONFIG: DiagnosticTriggerConfig = {
  minRepeatedErrors: 2,
  recentWindow: 5,
  minRecurringPatternCount: 2,
};

/**
 * Selective, evidence-based diagnostic trigger policy.
 * Prevents calling expensive AI models after every Reading answer and guarantees
 * a single incorrect answer never triggers a persistent weakness diagnosis.
 */
export function evaluateDiagnosticTrigger(
  allEvidence: readonly EvidenceRecord[],
  competencyId: string,
  diagnosticGraph: LearnerDiagnosticGraph,
  options?: {
    explicitRequest?: boolean;
    hasSignalConflict?: boolean;
    config?: DiagnosticTriggerConfig;
  }
): DiagnosticTriggerResult {
  const cfg = options?.config ?? DEFAULT_TRIGGER_CONFIG;
  const resolvedId = resolveCanonicalEntityId(competencyId);
  const compLabel = getCanonicalEntity(resolvedId)?.labelId ?? resolvedId;
  const genuine = deduplicateEvidenceRecords(allEvidence).filter((e) => !e.isSynthetic);
  const recentForComp = genuine
    .filter((e) => e.competencyId === resolvedId)
    .slice(-cfg.recentWindow);

  const reasons: DiagnosticTriggerReason[] = [];
  const recentErrors = recentForComp.filter((e) => e.correct === false || e.score < 0.6);

  if (options?.explicitRequest) {
    reasons.push('explicit_request');
  }
  if (options?.hasSignalConflict) {
    reasons.push('signal_conflict');
  }
  if (recentErrors.length >= cfg.minRepeatedErrors) {
    reasons.push('repeated_errors');
  }

  // Recurring error pattern across questions
  const patternCounts = new Map<string, number>();
  for (const e of recentErrors) {
    if (!e.errorPatternId) continue;
    patternCounts.set(e.errorPatternId, (patternCounts.get(e.errorPatternId) ?? 0) + 1);
  }
  if ([...patternCounts.values()].some((count) => count >= cfg.minRecurringPatternCount)) {
    reasons.push('recurring_error_pattern');
  }

  const state = diagnosticGraph.competencyStates[resolvedId];
  if (state && (state.status === 'weak' || state.status === 'inconsistent')) {
    reasons.push('low_or_inconsistent_estimate');
  }

  const weakCompCount = Object.values(diagnosticGraph.competencyStates).filter(
    (s) => s.status === 'weak' || s.status === 'inconsistent'
  ).length;
  if (weakCompCount >= 2 && state && (state.status === 'weak' || state.status === 'inconsistent')) {
    reasons.push('cross_competency_weakness');
  }

  const uniqueReasons = [...new Set(reasons)];
  const shouldEscalate = uniqueReasons.length > 0;

  let recommendedDepth: DiagnosticTriggerResult['recommendedDepth'] = 'none';
  if (
    uniqueReasons.includes('explicit_request') ||
    uniqueReasons.includes('signal_conflict') ||
    uniqueReasons.includes('recurring_error_pattern') ||
    uniqueReasons.includes('cross_competency_weakness')
  ) {
    recommendedDepth = 'ai_assisted';
  } else if (shouldEscalate) {
    recommendedDepth = 'deterministic_only';
  }

  const summaryId = shouldEscalate
    ? `Diagnosis terarah disarankan untuk "${compLabel}" (${recentErrors.length} kesalahan dalam ${recentForComp.length} percobaan terakhir).`
    : `Belum perlu diagnosis mendalam untuk "${compLabel}" — satu kesalahan tunggal tidak dianggap kelemahan permanen.`;

  return {
    shouldEscalate,
    reasons: uniqueReasons,
    summaryId,
    targetCompetencyId: resolvedId,
    recentErrorCount: recentErrors.length,
    recommendedDepth,
  };
}

export interface CompetencyRetrievalFilter {
  kinds: string[];
  skillId?: string;
  domainId?: string;
  chapterId?: string;
  excludeIds?: string[];
}

export function buildCompetencyRetrievalFilter(
  competencyId: string,
  options?: {
    kinds?: string[];
    domainId?: string;
    chapterId?: string;
    excludeIds?: string[];
  }
): CompetencyRetrievalFilter {
  const entity = getCanonicalEntity(competencyId);
  return {
    kinds: options?.kinds ?? ['question', 'concept', 'passage'],
    skillId: entity?.curriculumSkillId,
    domainId: options?.domainId,
    chapterId: options?.chapterId,
    excludeIds: options?.excludeIds,
  };
}

/**
 * Builds a focused retrieval query from diagnostic context WITHOUT sending
 * the entire learner history to Embedding 2.
 */
export function buildCompetencyAwareRetrievalQuery(
  competencyId: string,
  options?: {
    errorPatternId?: string;
    hypothesisSummary?: string;
    targetDifficulty?: number;
  }
): string {
  const comp = getCanonicalEntity(competencyId);
  const err = options?.errorPatternId ? getCanonicalEntity(options.errorPatternId) : undefined;
  const prereqs = getPrerequisitesFor(competencyId);
  const parts = [
    comp ? `${comp.label} (${comp.labelId}): ${comp.description}` : competencyId,
    err ? `Focus error pattern: ${err.label} (${err.labelId}).` : '',
    options?.hypothesisSummary ? `Diagnostic focus: ${options.hypothesisSummary.slice(0, 160)}` : '',
    prereqs.length > 0 ? `Related prerequisite: ${prereqs.map((p) => p.label).join(', ')}.` : '',
    options?.targetDifficulty ? `Difficulty level: ${options.targetDifficulty}.` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

function lexicalOverlapScore(query: string, text: string): number {
  const qTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);
  if (qTokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const tok of qTokens) {
    if (hay.includes(tok)) hits++;
  }
  return hits / qTokens.length;
}

/**
 * Ranks approved practice questions for a target competency using hybrid semantic hits
 * (when available & compatible) while enforcing metadata/curriculum constraints.
 * Falls back cleanly to metadata + local lexical ranking if vector retrieval is unavailable.
 */
export function rankInterventionCandidates(
  questions: readonly Question[],
  passages: readonly Passage[],
  competencyId: string,
  options: {
    queryText: string;
    excludeIds?: string[];
    excludeDomainId?: string;
    semanticHits?: VectorSearchResult[] | null;
    semanticFallbackReason?: string;
    targetDifficulty?: number;
    limit?: number;
  }
): { selectedQuestions: Question[]; decision: RetrievalDecisionInfo } {
  const filter = buildCompetencyRetrievalFilter(competencyId, {
    kinds: ['question'],
    excludeIds: options.excludeIds,
  });
  const excludeSet = new Set(options.excludeIds ?? []);
  const passageMap = new Map(passages.map((p) => [p.id, p]));

  // Strictly enforce approved status + competency metadata alignment (similarity alone is never enough).
  const eligible = questions.filter((q) => {
    if (q.validationStatus !== 'approved') return false;
    if (excludeSet.has(q.id)) return false;
    if (filter.skillId && q.skillId !== filter.skillId) return false;
    return true;
  });

  const semanticScoreMap = new Map<string, number>();
  if (options.semanticHits && options.semanticHits.length > 0) {
    for (const hit of options.semanticHits) {
      if (hit.record.kind === 'question') {
        const rawId = hit.record.id.replace(/^question:/, '');
        semanticScoreMap.set(rawId, hit.combinedScore);
      }
    }
  }

  const useSemantic = semanticScoreMap.size > 0;
  const scored = eligible.map((q) => {
    const p = passageMap.get(q.passageId);
    const diffContextBonus =
      options.excludeDomainId && p && p.domainId !== options.excludeDomainId ? 0.15 : 0;
    const diffFitBonus =
      options.targetDifficulty && Math.abs(q.difficulty - options.targetDifficulty) <= 1 ? 0.08 : 0;
    const lex = lexicalOverlapScore(
      options.queryText,
      `${q.skillLabel} ${q.prompt} ${q.explanationId ?? ''} ${p?.title ?? ''}`
    );
    const sem = useSemantic ? (semanticScoreMap.get(q.id) ?? 0) : 0;
    const score = (useSemantic ? sem * 0.7 + lex * 0.3 : lex) + diffContextBonus + diffFitBonus;
    return { q, score };
  });

  const sorted = scored.sort((a, b) => b.score - a.score);
  const selected = sorted.slice(0, options.limit ?? 4).map((x) => x.q);

  const decision: RetrievalDecisionInfo = {
    modeUsed: useSemantic
      ? 'semantic_hybrid'
      : eligible.length > 0
        ? 'metadata_keyword_fallback'
        : 'none',
    fallbackReason: useSemantic
      ? undefined
      : options.semanticFallbackReason ?? 'Indeks semantik tidak digunakan; memakai filter metadata & kata kunci lokal.',
    queryText: options.queryText,
    candidateCount: eligible.length,
    selectedIds: selected.map((q) => q.id),
  };

  return { selectedQuestions: selected, decision };
}

/**
 * Evaluates intervention effectiveness strictly distinguishing:
 * - `pending`: no post-intervention evidence yet
 * - `no_gain`: post-intervention evidence did not meaningfully improve over baseline
 * - `immediate_gain`: early improvement (< 3 records, same context)
 * - `sustained_gain`: >= 3 post-intervention records consistently improved
 * - `cross_context_consistent`: strong consistency across >= 2 contexts WITHOUT valid baseline proof
 * - `transfer_verified`: valid pre-intervention baseline + >= 2 post-intervention records +
 *   strong gain (>= 0.75) in a DIFFERENT contextDomain + no contradictory recent failure
 */
export function evaluateInterventionEffectiveness(
  intervention: InterventionRecord,
  evidenceAfter: readonly EvidenceRecord[],
  baselineContextDomain?: string
): InterventionRecord {
  const effectiveBaselineDomain = baselineContextDomain ?? intervention.baselineContextDomain;
  const genuine = deduplicateEvidenceRecords(evidenceAfter).filter((e) => !e.isSynthetic);
  const preIds = new Set(intervention.preEvidenceIds ?? []);

  const relevant = genuine
    .filter(
      (e) =>
        e.competencyId === resolveCanonicalEntityId(intervention.competencyId) &&
        !preIds.has(e.id) &&
        e.recordedAt.localeCompare(intervention.startedAt) >= 0
    )
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  if (relevant.length === 0) {
    return {
      ...intervention,
      baselineContextDomain: effectiveBaselineDomain,
      postEvidenceIds: [],
      outcome: 'pending',
      afterEstimate: null,
    };
  }

  const afterAvg = relevant.reduce((sum, e) => sum + e.score, 0) / relevant.length;
  const roundedAfter = Number(afterAvg.toFixed(4));
  const hasBaseline = typeof intervention.beforeEstimate === 'number';
  const baseline = intervention.beforeEstimate ?? 0;

  const latestScore = relevant[relevant.length - 1].score;
  const hasRecentContradiction = latestScore < 0.4;
  const postContexts = [...new Set(relevant.map((e) => e.contextDomain).filter(Boolean))];
  const transferEvidence = effectiveBaselineDomain
    ? relevant.filter(
        (e) => e.contextDomain !== effectiveBaselineDomain && e.score >= 0.75
      )
    : [];

  let outcome: InterventionRecord['outcome'] = 'no_gain';
  if (
    hasBaseline &&
    relevant.length >= 2 &&
    transferEvidence.length > 0 &&
    roundedAfter >= 0.7 &&
    roundedAfter > baseline + 0.08 &&
    !hasRecentContradiction
  ) {
    outcome = 'transfer_verified';
  } else if (
    postContexts.length >= 2 &&
    roundedAfter >= 0.75 &&
    !hasRecentContradiction
  ) {
    outcome = 'cross_context_consistent';
  } else if (
    relevant.length >= 3 &&
    roundedAfter >= 0.7 &&
    (!hasBaseline || roundedAfter > baseline + 0.08) &&
    !hasRecentContradiction
  ) {
    outcome = 'sustained_gain';
  } else if (
    !hasRecentContradiction &&
    ((hasBaseline && roundedAfter > baseline + 0.08) || (!hasBaseline && roundedAfter >= 0.75))
  ) {
    outcome = 'immediate_gain';
  }

  return {
    ...intervention,
    baselineContextDomain: effectiveBaselineDomain,
    postEvidenceIds: relevant.map((e) => e.id),
    afterEstimate: roundedAfter,
    transferContextDomain: transferEvidence[0]?.contextDomain ?? intervention.transferContextDomain,
    outcome,
    completedAt: relevant[relevant.length - 1]?.recordedAt ?? intervention.completedAt,
  };
}

export interface RunDiagnosticCycleInput {
  targetCompetencyId: string;
  currentDiagnosticGraph: LearnerDiagnosticGraph;
  allEvidence: EvidenceRecord[];
  signals: AssessmentSignal[];
  availableQuestions: Question[];
  availablePassages?: Passage[];
  attemptedQuestionIds?: string[];
  domainId?: string;
  minExistingQuestions?: number;
  executionMode?: 'live_learner_activity' | 'lab_simulation';
  explicitTrigger?: boolean;
  semanticHits?: VectorSearchResult[] | null;
  semanticFallbackReason?: string;
  diagnosticExplanation?: DiagnosticExplanation | null;
  degradedProviders?: string[];
}

/**
 * Single bounded, deterministic diagnostic orchestrator used by BOTH real Reading
 * practice (`live_learner_activity`) and Lab previews (`lab_simulation`).
 * NO unrestricted agent-to-agent loops. Always degrades cleanly when optional AI fails.
 */
export function runDiagnosticCycle(input: RunDiagnosticCycleInput): OrchestrationCycleResult {
  const trace: OrchestrationStepLog[] = [];
  const log = (
    stage: OrchestrationStepLog['stage'],
    status: OrchestrationStepLog['status'],
    detail: string
  ) => {
    trace.push({ stage, status, detail, timestamp: new Date().toISOString() });
  };

  const executionMode = input.executionMode ?? 'lab_simulation';
  const degradedProviders = input.degradedProviders ?? [];
  const hasDegraded = degradedProviders.length > 0;
  const cycleId = `cyc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const targetId = resolveCanonicalEntityId(input.targetCompetencyId);

  // 1. Collect deduplicated evidence
  const dedupedEvidence = deduplicateEvidenceRecords(input.allEvidence);
  const targetEvidence = dedupedEvidence.filter((e) => e.competencyId === targetId);
  log(
    'collect_evidence',
    'ok',
    `Mengumpulkan ${targetEvidence.length} catatan bukti terdeduplikasi untuk ${targetId}.`
  );

  // 2. Specialized evaluation check
  if (hasDegraded) {
    log(
      'specialized_evaluation',
      'degraded',
      `Penyedia opsional tidak tersedia (${degradedProviders.join(', ')}); melanjutkan dengan evaluasi deterministik.`
    );
  } else {
    log(
      'specialized_evaluation',
      'ok',
      `Menerima ${input.signals.length} sinyal evaluasi spesialis.`
    );
  }

  // 3. Reconcile evidence
  const reconciliation = reconcileAssessmentSignals(targetId, input.signals);
  log(
    'reconcile_evidence',
    reconciliation.requiresFollowup ? 'degraded' : 'ok',
    `Kesepakatan sinyal: ${reconciliation.agreement} (rentang ${reconciliation.disagreementRange.toFixed(2)}).`
  );

  // 4. Update isolated Learner Diagnostic Graph preserving history
  const diagnosticGraph = updateLearnerDiagnosticGraph(
    input.currentDiagnosticGraph,
    dedupedEvidence
  );
  const compState = diagnosticGraph.competencyStates[targetId];
  log(
    'update_diagnostic_graph',
    'ok',
    `Status kompetensi: ${compState?.status ?? 'insufficient_evidence'} (${compState?.observationCount ?? 0} observasi).`
  );

  // 5. Selective trigger check
  const trigger = evaluateDiagnosticTrigger(dedupedEvidence, targetId, diagnosticGraph, {
    explicitRequest: input.explicitTrigger,
    hasSignalConflict: reconciliation.agreement === 'conflicting',
  });
  log(
    'trigger_check',
    trigger.shouldEscalate ? 'ok' : 'skipped',
    trigger.summaryId
  );

  // 6. Analyze competing root-cause hypotheses
  const activeHypotheses = diagnosticGraph.hypotheses.filter((h) =>
    h.targetCompetencyIds.includes(targetId)
  );
  log(
    'analyze_root_causes',
    'ok',
    `Menghasilkan ${activeHypotheses.length} hipotesis akar masalah kompetitif.`
  );

  // 7. Select intervention using 4-tier hierarchy
  const targetEntity = getCanonicalEntity(targetId);
  const mappedInterventions = getInterventionsFor(targetId);
  const chosenIntervention = mappedInterventions[0];
  const needsMoreEvidenceFirst =
    !compState ||
    compState.status === 'insufficient_evidence' ||
    reconciliation.requiresFollowup;

  const latestErrId = targetEvidence
    .slice()
    .reverse()
    .find((e) => Boolean(e.errorPatternId))?.errorPatternId;
  const queryText = buildCompetencyAwareRetrievalQuery(targetId, {
    errorPatternId: latestErrId,
    hypothesisSummary: activeHypotheses[0]?.summary,
  });

  // 8. Competency-aware hybrid retrieval with fallback
  const { selectedQuestions, decision: retrievalDecision } = rankInterventionCandidates(
    input.availableQuestions,
    input.availablePassages ?? [],
    targetId,
    {
      queryText,
      excludeIds: input.attemptedQuestionIds,
      excludeDomainId: input.domainId,
      semanticHits: input.semanticHits,
      semanticFallbackReason: input.semanticFallbackReason,
      limit: 4,
    }
  );

  const minNeeded = input.minExistingQuestions ?? 2;
  const resourceAction: InterventionPlan['resourceAction'] =
    selectedQuestions.length >= minNeeded ? 'use_existing_library' : 'request_generation';

  let selectionTier: InterventionPlan['selectionTier'];
  if (needsMoreEvidenceFirst) {
    selectionTier = 'diagnostic_clarification';
  } else if (resourceAction === 'request_generation') {
    selectionTier = 'request_generation';
  } else if (chosenIntervention) {
    selectionTier = 'targeted_intervention';
  } else {
    selectionTier = 'existing_library';
  }

  log(
    'select_intervention',
    chosenIntervention || needsMoreEvidenceFirst ? 'ok' : 'skipped',
    `Tier "${selectionTier}": ${chosenIntervention?.labelId ?? 'Probe Diagnostik Singkat'}.`
  );

  const interventionPlan: InterventionPlan | null = targetEntity
    ? {
        targetCompetencyId: targetId,
        interventionEntityId: chosenIntervention?.id ?? 'int:diagnostic_probe',
        strategyLabel: needsMoreEvidenceFirst
          ? 'Konfirmasi Diagnostik Singkat'
          : chosenIntervention?.labelId ?? 'Latihan Terarah Reading',
        selectionReason: needsMoreEvidenceFirst
          ? 'Bukti masih terbatas atau terdapat konflik antar sinyal evaluasi — hindari asumsi kelemahan permanen.'
          : activeHypotheses[0]
            ? `Fokus pada hipotesis aktif untuk "${targetEntity.labelId}" dengan soal konteks baru.`
            : `Kompetensi berstatus "${compState?.status ?? 'insufficient_evidence'}" berdasarkan bukti historis.`,
        selectionTier,
        resourceAction,
        recommendedQuestionIds: selectedQuestions.map((q) => q.id),
        retrievalFilter: buildCompetencyRetrievalFilter(targetId, {
          kinds: ['question'],
          domainId: input.domainId,
          excludeIds: input.attemptedQuestionIds,
        }),
        retrievalDecision,
        needsMoreEvidenceFirst,
        hypothesisId: activeHypotheses[0]?.id,
      }
    : null;

  log(
    'retrieve_or_generate',
    retrievalDecision.modeUsed === 'metadata_keyword_fallback' && input.semanticFallbackReason
      ? 'degraded'
      : 'ok',
    resourceAction === 'use_existing_library'
      ? `Menggunakan ${selectedQuestions.length} soal tervalidasi (${retrievalDecision.modeUsed}).`
      : `Pustaka memiliki ${selectedQuestions.length}/${minNeeded} soal baru; merekomendasikan pembuatan soal tervalidasi.`
  );

  const finalStage: OrchestrationStepLog['stage'] = hasDegraded ? 'degraded_partial' : 'completed';

  return {
    cycleId,
    executionMode,
    finalStage,
    trigger,
    reconciliation,
    diagnosticGraph,
    diagnosticExplanation: input.diagnosticExplanation ?? null,
    interventionPlan,
    degradedProviders,
    trace,
    completedAt: new Date().toISOString(),
  };
}
