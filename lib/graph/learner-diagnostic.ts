import {
  CANONICAL_COMPETENCY_GRAPH,
  getCanonicalEntity,
  getCanonicalEntityBySkillId,
  getCanonicalErrorPatternByCategory,
  getPrerequisitesFor,
  resolveCanonicalEntityId,
} from './canonical';
import type { AttemptRecord } from '@/lib/rhetora/types';
import type {
  CompetencyEstimateStatus,
  DiagnosticHypothesis,
  EvidenceRecord,
  InterventionRecord,
  LearnerCompetencyState,
  LearnerDiagnosticGraph,
} from './types';

export interface DiagnosticThresholds {
  minEvidenceForEstimate: number;
  weakCeiling: number;
  highDispersionThreshold: number;
  improvingDelta: number;
  consistencyEstimateFloor: number;
  minContextsForConsistency: number;
  minPostEvidenceForTransfer: number;
}

export const DEFAULT_DIAGNOSTIC_THRESHOLDS: DiagnosticThresholds = {
  minEvidenceForEstimate: 2,
  weakCeiling: 0.5,
  highDispersionThreshold: 0.28,
  improvingDelta: 0.12,
  consistencyEstimateFloor: 0.75,
  minContextsForConsistency: 2,
  minPostEvidenceForTransfer: 2,
};

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function stdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const avg = mean(values);
  const variance = values.reduce((acc, v) => acc + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function createEmptyLearnerDiagnosticGraph(): LearnerDiagnosticGraph {
  return {
    competencyStates: {},
    hypotheses: [],
    interventions: [],
    evidenceCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Deduplicates EvidenceRecord entries strictly by `id` and `attemptId`,
 * protecting hydration, retries, and backfills from creating duplicate evidence.
 */
export function deduplicateEvidenceRecords(records: readonly EvidenceRecord[]): EvidenceRecord[] {
  const seenIds = new Set<string>();
  const seenAttemptIds = new Set<string>();
  const out: EvidenceRecord[] = [];

  const sorted = [...records]
    .filter((r): r is EvidenceRecord => Boolean(r && typeof r.id === 'string' && typeof r.score === 'number' && !Number.isNaN(r.score)))
    .sort((a, b) => (a.recordedAt || '').localeCompare(b.recordedAt || ''));

  for (const rec of sorted) {
    if (seenIds.has(rec.id)) continue;
    if (rec.attemptId && seenAttemptIds.has(rec.attemptId)) continue;
    const normalizedCompId = resolveCanonicalEntityId(rec.competencyId);
    if (!getCanonicalEntity(normalizedCompId)) continue;
    seenIds.add(rec.id);
    if (rec.attemptId) seenAttemptIds.add(rec.attemptId);
    out.push({
      ...rec,
      competencyId: normalizedCompId,
      score: clamp01(rec.score),
    });
  }
  return out;
}

export function buildEvidenceFromAttempt(
  attempt: AttemptRecord,
  contextDomain: string,
  overrides?: Partial<
    Pick<
      EvidenceRecord,
      | 'source'
      | 'modelDistribution'
      | 'uncertaintySource'
      | 'uncertaintyScore'
      | 'modelVersion'
      | 'rubricVersion'
      | 'evidenceSpan'
      | 'indicatorId'
      | 'isSynthetic'
    >
  >
): EvidenceRecord | null {
  const canonicalComp = getCanonicalEntityBySkillId(attempt.skillId);
  if (!canonicalComp) {
    // Unknown skills are ignored rather than silently polluting the Canonical Graph.
    return null;
  }

  const errEntity = attempt.errorCategory
    ? getCanonicalErrorPatternByCategory(attempt.errorCategory)
    : undefined;

  return {
    id: `ev-${attempt.id}`,
    competencyId: canonicalComp.id,
    indicatorId: overrides?.indicatorId,
    source: overrides?.source ?? 'deterministic_evaluator',
    score: clamp01(attempt.score),
    correct: attempt.correct,
    contextDomain: contextDomain.trim() || attempt.chapterId || 'unknown',
    chapterId: attempt.chapterId,
    passageId: attempt.passageId,
    questionId: attempt.questionId,
    attemptId: attempt.id,
    errorPatternId: errEntity?.id,
    isSynthetic: overrides?.isSynthetic,
    modelDistribution: overrides?.modelDistribution,
    uncertaintySource: overrides?.uncertaintySource ?? 'deterministic',
    uncertaintyScore: overrides?.uncertaintyScore,
    modelVersion: overrides?.modelVersion,
    rubricVersion: overrides?.rubricVersion ?? CANONICAL_COMPETENCY_GRAPH.version,
    evidenceSpan: overrides?.evidenceSpan,
    recordedAt: attempt.timestamp,
  };
}

/**
 * Derives competency status with a STRICT distinction between:
 * - `insufficient_evidence`: < minEvidenceForEstimate (estimate is null)
 * - `cross_context_consistent`: strong consistent performance across >= 2 contexts WITHOUT intervention proof
 * - `transfer_verified`: requires a recorded intervention with verified transfer outcome
 */
export function deriveCompetencyStatus(
  evidence: EvidenceRecord[],
  interventions: InterventionRecord[] = [],
  thresholds: DiagnosticThresholds = DEFAULT_DIAGNOSTIC_THRESHOLDS
): {
  status: CompetencyEstimateStatus;
  estimate: number | null;
  trend: 'unknown' | 'flat' | 'improving' | 'declining';
  uncertaintyLevel: number | null;
  uncertaintySource: LearnerCompetencyState['uncertaintySource'];
  distinctContexts: string[];
} {
  const genuineEvidence = evidence.filter((e) => !e.isSynthetic);
  const distinctContexts = [...new Set(genuineEvidence.map((e) => e.contextDomain).filter(Boolean))];
  if (genuineEvidence.length < thresholds.minEvidenceForEstimate) {
    return {
      status: 'insufficient_evidence',
      estimate: null,
      trend: 'unknown',
      uncertaintyLevel: null,
      uncertaintySource: 'insufficient_data',
      distinctContexts,
    };
  }

  const sorted = [...genuineEvidence].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const scores = sorted.map((e) => clamp01(e.score));
  const avg = Number(mean(scores).toFixed(4));
  const dispersion = stdDev(scores);

  const modelUncertainties = sorted
    .filter((e) => e.uncertaintySource === 'model_provided' && typeof e.uncertaintyScore === 'number')
    .map((e) => e.uncertaintyScore as number);
  const hasAllModelUncertainty = modelUncertainties.length === sorted.length;
  const uncertaintySource: LearnerCompetencyState['uncertaintySource'] = hasAllModelUncertainty
    ? 'model_provided'
    : 'heuristic_app';
  const uncertaintyLevel = Number(
    clamp01(hasAllModelUncertainty ? mean(modelUncertainties) : dispersion * 2).toFixed(4)
  );

  let trend: 'unknown' | 'flat' | 'improving' | 'declining' = 'flat';
  if (scores.length >= 4) {
    const mid = Math.floor(scores.length / 2);
    const delta = mean(scores.slice(mid)) - mean(scores.slice(0, mid));
    if (delta >= thresholds.improvingDelta) trend = 'improving';
    else if (delta <= -thresholds.improvingDelta) trend = 'declining';
  }

  const contextMeans = distinctContexts.map((ctx) =>
    mean(sorted.filter((e) => e.contextDomain === ctx).map((e) => e.score))
  );
  const contextSpread =
    contextMeans.length >= 2 ? Math.max(...contextMeans) - Math.min(...contextMeans) : 0;

  // Transfer verified strictly requires a recorded intervention outcome = transfer_verified
  // AND no contradictory severe failure in the latest 2 genuine observations.
  const latestTwoScores = scores.slice(-2);
  const hasRecentContradiction = latestTwoScores.some((s) => s < 0.4);
  const verifiedInterventionTransfer =
    !hasRecentContradiction &&
    interventions.some((i) => i.outcome === 'transfer_verified');

  // Strong multi-context consistency without intervention proof is `cross_context_consistent`,
  // NEVER automatically promoted to `transfer_verified`.
  const consistentAcrossContexts =
    avg >= thresholds.consistencyEstimateFloor &&
    distinctContexts.length >= thresholds.minContextsForConsistency &&
    contextSpread < 0.25 &&
    dispersion < thresholds.highDispersionThreshold;

  let status: CompetencyEstimateStatus;
  if (verifiedInterventionTransfer) {
    status = 'transfer_verified';
  } else if (consistentAcrossContexts) {
    status = 'cross_context_consistent';
  } else if (dispersion >= thresholds.highDispersionThreshold || contextSpread >= 0.4) {
    status = 'inconsistent';
  } else if (avg < thresholds.weakCeiling) {
    status = 'weak';
  } else if (trend === 'improving') {
    status = 'improving';
  } else {
    status = 'developing';
  }

  return {
    status,
    estimate: avg,
    trend,
    uncertaintyLevel,
    uncertaintySource,
    distinctContexts,
  };
}

/**
 * Generates competing root-cause hypotheses from validated canonical relationships.
 * Keeps supporting AND contradicting evidence explicit; never claims proven causation.
 */
export function generateRootCauseHypotheses(
  competencyStates: Record<string, LearnerCompetencyState>,
  allEvidence: EvidenceRecord[]
): DiagnosticHypothesis[] {
  const now = new Date().toISOString();
  const genuineEvidence = allEvidence.filter((e) => !e.isSynthetic);
  const hypotheses: DiagnosticHypothesis[] = [];

  for (const state of Object.values(competencyStates)) {
    if (state.status !== 'weak' && state.status !== 'inconsistent') continue;

    const compEvidence = genuineEvidence.filter((e) => e.competencyId === state.competencyId);
    const errorIds = new Set(state.relatedErrorPatternIds);
    const targetCandidates: Array<{
      rootCauseId: string;
      summary: string;
      supporting: string[];
      contradicting: string[];
      recommendedAction: string;
    }> = [];

    for (const rel of CANONICAL_COMPETENCY_GRAPH.relationships) {
      if (rel.type !== 'may_explain') continue;
      if (!errorIds.has(rel.toId) && rel.toId !== state.competencyId) continue;

      const rootEntity = getCanonicalEntity(rel.fromId);
      if (!rootEntity) continue;

      const rootEv = genuineEvidence.filter((e) => e.competencyId === rootEntity.id);
      const supporting = [
        ...compEvidence.filter((e) => e.score < 0.6 && e.errorPatternId === rel.toId).map((e) => e.id),
        ...rootEv.filter((e) => e.score < 0.6).map((e) => e.id),
      ];
      const contradicting = rootEv.filter((e) => e.score >= 0.75).map((e) => e.id);

      targetCandidates.push({
        rootCauseId: rootEntity.id,
        summary: `Hipotesis: "${rootEntity.labelId}" mungkin menjelaskan kendala pada "${getCanonicalEntity(state.competencyId)?.labelId ?? state.competencyId}" (${rel.rationale})`,
        supporting: [...new Set(supporting)],
        contradicting: [...new Set(contradicting)],
        recommendedAction: `Lakukan asesmen diagnostik singkat untuk memverifikasi "${rootEntity.labelId}" pada konteks baru.`,
      });
    }

    const prereqs = getPrerequisitesFor(state.competencyId);
    for (const prereq of prereqs) {
      const prereqEv = genuineEvidence.filter((e) => e.competencyId === prereq.id);
      const supporting = prereqEv.filter((e) => e.score < 0.6).map((e) => e.id);
      const contradicting = prereqEv.filter((e) => e.score >= 0.75).map((e) => e.id);

      if (targetCandidates.some((c) => c.rootCauseId === prereq.id)) continue;

      targetCandidates.push({
        rootCauseId: prereq.id,
        summary: `Hipotesis prasyarat: celah pada "${prereq.labelId}" dapat menghambat "${getCanonicalEntity(state.competencyId)?.labelId ?? state.competencyId}".`,
        supporting: [...new Set(supporting)],
        contradicting: [...new Set(contradicting)],
        recommendedAction: `Uji 2–3 soal prasyarat "${prereq.labelId}" untuk memisahkan masalah dasar vs penerapan.`,
      });
    }

    if (targetCandidates.length === 0) continue;

    // Limit to top 4 most informative hypotheses per competency to avoid noisy dumps
    const capped = targetCandidates
      .sort((a, b) => (b.supporting.length + b.contradicting.length) - (a.supporting.length + a.contradicting.length))
      .slice(0, 4);

    const generatedForComp: DiagnosticHypothesis[] = capped.map((cand) => {
      const total = cand.supporting.length + cand.contradicting.length;
      const supportRatio = total > 0 ? cand.supporting.length / total : 0.5;
      const needsMoreEvidence =
        total < 3 || (cand.contradicting.length > 0 && Math.abs(supportRatio - 0.5) < 0.25);
      const uncertaintyLevel = Number(
        clamp01(
          total === 0 ? 0.9 : 1 - Math.abs(supportRatio - 0.5) * 1.4 - Math.min(0.25, total * 0.04)
        ).toFixed(3)
      );
      let status: DiagnosticHypothesis['status'] = 'active';
      if (cand.contradicting.length >= 2 && cand.supporting.length === 0) {
        status = 'weakened';
      } else if (cand.supporting.length >= 3 && cand.contradicting.length === 0) {
        status = 'supported';
      } else if (needsMoreEvidence) {
        status = 'inconclusive';
      }

      return {
        id: `hyp-${state.competencyId}-${cand.rootCauseId}`,
        targetCompetencyIds: [state.competencyId],
        candidateRootCauseId: cand.rootCauseId,
        summary: cand.summary,
        supportingEvidenceIds: cand.supporting,
        contradictingEvidenceIds: cand.contradicting,
        alternativeHypothesisIds: [],
        uncertaintyLevel,
        uncertaintySource: 'heuristic_app',
        needsMoreEvidence,
        recommendedDiagnosticAction: cand.recommendedAction,
        status,
        createdAt: now,
        updatedAt: now,
      };
    });

    for (const h of generatedForComp) {
      h.alternativeHypothesisIds = generatedForComp
        .filter((other) => other.id !== h.id)
        .map((other) => other.id);
    }

    hypotheses.push(...generatedForComp);
  }

  return hypotheses;
}

/**
 * Recomputes learner diagnostic states strictly inside the isolated Learner Diagnostic Graph
 * while preserving historical competency snapshots and intervention outcomes.
 */
export function updateLearnerDiagnosticGraph(
  current: LearnerDiagnosticGraph,
  allEvidence: EvidenceRecord[],
  interventions: InterventionRecord[] = current.interventions,
  thresholds: DiagnosticThresholds = DEFAULT_DIAGNOSTIC_THRESHOLDS
): LearnerDiagnosticGraph {
  const now = new Date().toISOString();
  const dedupedEvidence = deduplicateEvidenceRecords(allEvidence);
  const byCompetency = new Map<string, EvidenceRecord[]>();

  for (const ev of dedupedEvidence) {
    const list = byCompetency.get(ev.competencyId) ?? [];
    list.push(ev);
    byCompetency.set(ev.competencyId, list);
  }

  const nextStates: Record<string, LearnerCompetencyState> = {};

  // Preserve historical records for any competency previously persisted even if evidence is sparse
  for (const [compId, prev] of Object.entries(current.competencyStates)) {
    const resolvedId = resolveCanonicalEntityId(compId);
    if (!getCanonicalEntity(resolvedId)) continue;
    if (!byCompetency.has(resolvedId)) {
      nextStates[resolvedId] = {
        ...prev,
        competencyId: resolvedId,
        history: Array.isArray(prev.history) ? [...prev.history] : [],
      };
    }
  }

  for (const [compId, records] of byCompetency.entries()) {
    const prev = current.competencyStates[compId];
    const compInterventions = interventions.filter(
      (i) => resolveCanonicalEntityId(i.competencyId) === compId
    );
    const derived = deriveCompetencyStatus(records, compInterventions, thresholds);
    const sorted = [...records].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    const latestTs = sorted[sorted.length - 1]?.recordedAt ?? now;

    const history = Array.isArray(prev?.history) ? [...prev.history] : [];
    const lastSnap = history[history.length - 1];
    if (
      !lastSnap ||
      lastSnap.observationCount !== sorted.length ||
      lastSnap.status !== derived.status
    ) {
      history.push({
        timestamp: latestTs,
        estimate: derived.estimate,
        status: derived.status,
        observationCount: sorted.length,
      });
    }

    const reassessmentOutcomes = compInterventions
      .filter((i) => typeof i.afterEstimate === 'number')
      .map((i) => ({
        interventionId: i.id,
        beforeEstimate: i.beforeEstimate,
        afterEstimate: i.afterEstimate ?? null,
        contextDomain: i.transferContextDomain ?? i.baselineContextDomain ?? 'general',
        outcome: i.outcome,
        verifiedTransfer: i.outcome === 'transfer_verified',
        assessedAt: i.completedAt ?? i.startedAt,
      }));

    nextStates[compId] = {
      competencyId: compId,
      estimate: derived.estimate,
      status: derived.status,
      observationCount: sorted.length,
      distinctContexts: derived.distinctContexts,
      uncertaintySource: derived.uncertaintySource,
      uncertaintyLevel: derived.uncertaintyLevel,
      trend: derived.trend,
      evidenceIds: sorted.map((e) => e.id),
      relatedErrorPatternIds: [
        ...new Set(sorted.map((e) => e.errorPatternId).filter((id): id is string => Boolean(id))),
      ],
      interventionIds: compInterventions.map((i) => i.id),
      reassessmentOutcomes,
      history,
      lastAssessedAt: latestTs,
    };
  }

  const hypotheses = generateRootCauseHypotheses(nextStates, dedupedEvidence);

  return {
    competencyStates: nextStates,
    hypotheses,
    interventions,
    evidenceCount: dedupedEvidence.length,
    updatedAt: now,
  };
}

/**
 * Safely rehydrates the Learner Diagnostic Graph from IndexedDB:
 * - Preserves persisted historical competency snapshots (`history`).
 * - Deduplicates stored evidence + backfills any missing legacy attempts safely.
 * - Recomputes current derived estimates from authoritative evidence records
 *   so stale cached numbers can never mask newer/corrected evidence.
 * - Gracefully skips corrupted entries.
 */
export function rehydrateLearnerDiagnosticGraph(input: {
  persistedCompetencies: LearnerCompetencyState[];
  persistedHypotheses: DiagnosticHypothesis[];
  storedEvidence: EvidenceRecord[];
  interventions: InterventionRecord[];
  legacyAttempts: AttemptRecord[];
  passageDomainMap: Map<string, string>;
}): { evidenceRecords: EvidenceRecord[]; diagnosticGraph: LearnerDiagnosticGraph } {
  // 1. Seed base state with persisted historical snapshots
  const seededStates: Record<string, LearnerCompetencyState> = {};
  for (const state of input.persistedCompetencies) {
    if (!state || typeof state.competencyId !== 'string') continue;
    const resolvedId = resolveCanonicalEntityId(state.competencyId);
    if (!getCanonicalEntity(resolvedId)) continue;
    seededStates[resolvedId] = {
      ...state,
      competencyId: resolvedId,
      history: Array.isArray(state.history) ? [...state.history] : [],
      evidenceIds: Array.isArray(state.evidenceIds) ? [...state.evidenceIds] : [],
      distinctContexts: Array.isArray(state.distinctContexts) ? [...state.distinctContexts] : [],
      relatedErrorPatternIds: Array.isArray(state.relatedErrorPatternIds)
        ? [...state.relatedErrorPatternIds]
        : [],
      interventionIds: Array.isArray(state.interventionIds) ? [...state.interventionIds] : [],
      reassessmentOutcomes: Array.isArray(state.reassessmentOutcomes)
        ? [...state.reassessmentOutcomes]
        : [],
    };
  }

  // 2. Merge stored evidence with any legacy attempts not yet converted to evidence
  const backfilledFromAttempts = input.legacyAttempts
    .map((att) =>
      buildEvidenceFromAttempt(att, input.passageDomainMap.get(att.passageId) ?? att.chapterId)
    )
    .filter((e): e is EvidenceRecord => Boolean(e));

  const mergedEvidence = deduplicateEvidenceRecords([
    ...input.storedEvidence,
    ...backfilledFromAttempts,
  ]);

  // 3. Reconstruct valid interventions only
  const cleanInterventions = input.interventions.filter(
    (i): i is InterventionRecord =>
      Boolean(i && typeof i.id === 'string' && typeof i.competencyId === 'string' && typeof i.startedAt === 'string')
  );

  const seedGraph: LearnerDiagnosticGraph = {
    competencyStates: seededStates,
    hypotheses: Array.isArray(input.persistedHypotheses) ? input.persistedHypotheses : [],
    interventions: cleanInterventions,
    evidenceCount: mergedEvidence.length,
    updatedAt: new Date().toISOString(),
  };

  const diagnosticGraph = updateLearnerDiagnosticGraph(
    seedGraph,
    mergedEvidence,
    cleanInterventions
  );

  return { evidenceRecords: mergedEvidence, diagnosticGraph };
}
