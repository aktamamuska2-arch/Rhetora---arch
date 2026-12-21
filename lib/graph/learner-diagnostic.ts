import {
  CANONICAL_COMPETENCY_GRAPH,
  getCanonicalEntity,
  getCanonicalEntityBySkillId,
  getCanonicalErrorPatternByCategory,
  getPrerequisitesFor,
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
  transferEstimateFloor: number;
  minContextsForTransfer: number;
}

export const DEFAULT_DIAGNOSTIC_THRESHOLDS: DiagnosticThresholds = {
  minEvidenceForEstimate: 2,
  weakCeiling: 0.5,
  highDispersionThreshold: 0.28,
  improvingDelta: 0.12,
  transferEstimateFloor: 0.75,
  minContextsForTransfer: 2,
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
    questionId: attempt.questionId,
    attemptId: attempt.id,
    errorPatternId: errEntity?.id,
    modelDistribution: overrides?.modelDistribution,
    uncertaintySource: overrides?.uncertaintySource ?? 'deterministic',
    uncertaintyScore: overrides?.uncertaintyScore,
    modelVersion: overrides?.modelVersion,
    rubricVersion: overrides?.rubricVersion ?? CANONICAL_COMPETENCY_GRAPH.version,
    evidenceSpan: overrides?.evidenceSpan,
    recordedAt: attempt.timestamp,
  };
}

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
  const distinctContexts = [...new Set(evidence.map((e) => e.contextDomain).filter(Boolean))];
  if (evidence.length < thresholds.minEvidenceForEstimate) {
    return {
      status: 'insufficient_evidence',
      estimate: null,
      trend: 'unknown',
      uncertaintyLevel: null,
      uncertaintySource: 'insufficient_data',
      distinctContexts,
    };
  }

  const sorted = [...evidence].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const scores = sorted.map((e) => clamp01(e.score));
  const avg = Number(mean(scores).toFixed(4));
  const dispersion = stdDev(scores);

  // Use model-provided uncertainty only when all records actually provide it.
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

  // Trend from first half vs second half
  let trend: 'unknown' | 'flat' | 'improving' | 'declining' = 'flat';
  if (scores.length >= 4) {
    const mid = Math.floor(scores.length / 2);
    const delta = mean(scores.slice(mid)) - mean(scores.slice(0, mid));
    if (delta >= thresholds.improvingDelta) trend = 'improving';
    else if (delta <= -thresholds.improvingDelta) trend = 'declining';
  }

  // Context-level score gap check for inconsistency
  const contextMeans = distinctContexts.map((ctx) =>
    mean(sorted.filter((e) => e.contextDomain === ctx).map((e) => e.score))
  );
  const contextSpread =
    contextMeans.length >= 2 ? Math.max(...contextMeans) - Math.min(...contextMeans) : 0;

  const verifiedInterventionTransfer = interventions.some(
    (i) => i.outcome === 'transfer_verified'
  );
  const strongAcrossContexts =
    avg >= thresholds.transferEstimateFloor &&
    distinctContexts.length >= thresholds.minContextsForTransfer &&
    contextSpread < 0.25 &&
    dispersion < thresholds.highDispersionThreshold;

  let status: CompetencyEstimateStatus;
  if (verifiedInterventionTransfer || strongAcrossContexts) {
    status = 'transfer_verified';
  } else if (
    dispersion >= thresholds.highDispersionThreshold ||
    contextSpread >= 0.4
  ) {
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
 * Generates competing root-cause hypotheses from validated canonical relationships
 * (`may_explain`, `prerequisite_of`, `contributes_to`). Keeps supporting AND
 * contradicting evidence explicit; never claims proven causation.
 */
export function generateRootCauseHypotheses(
  competencyStates: Record<string, LearnerCompetencyState>,
  allEvidence: EvidenceRecord[]
): DiagnosticHypothesis[] {
  const now = new Date().toISOString();
  const hypotheses: DiagnosticHypothesis[] = [];

  for (const state of Object.values(competencyStates)) {
    if (state.status !== 'weak' && state.status !== 'inconsistent') continue;

    const compEvidence = allEvidence.filter((e) => e.competencyId === state.competencyId);
    const errorIds = new Set(state.relatedErrorPatternIds);
    const targetCandidates: Array<{
      rootCauseId: string;
      summary: string;
      supporting: string[];
      contradicting: string[];
      recommendedAction: string;
    }> = [];

    // 1. Incoming `may_explain` edges pointing to observed error patterns or this competency
    for (const rel of CANONICAL_COMPETENCY_GRAPH.relationships) {
      if (rel.type !== 'may_explain') continue;
      if (!errorIds.has(rel.toId) && rel.toId !== state.competencyId) continue;

      const rootEntity = getCanonicalEntity(rel.fromId);
      if (!rootEntity) continue;

      const rootEv = allEvidence.filter((e) => e.competencyId === rootEntity.id);
      const supporting = [
        ...compEvidence.filter((e) => e.score < 0.6 && e.errorPatternId === rel.toId).map((e) => e.id),
        ...rootEv.filter((e) => e.score < 0.6).map((e) => e.id),
      ];
      const contradicting = [
        ...rootEv.filter((e) => e.score >= 0.75).map((e) => e.id),
      ];

      targetCandidates.push({
        rootCauseId: rootEntity.id,
        summary: `Hipotesis: "${rootEntity.labelId}" mungkin menjelaskan kendala pada "${getCanonicalEntity(state.competencyId)?.labelId ?? state.competencyId}" (${rel.rationale})`,
        supporting: [...new Set(supporting)],
        contradicting: [...new Set(contradicting)],
        recommendedAction: `Lakukan asesmen diagnostik singkat untuk memverifikasi "${rootEntity.labelId}" pada konteks baru.`,
      });
    }

    // 2. Prerequisite gaps
    const prereqs = getPrerequisitesFor(state.competencyId);
    for (const prereq of prereqs) {
      const prereqState = competencyStates[prereq.id];
      if (prereqState && (prereqState.status === 'developing' || prereqState.status === 'transfer_verified')) {
        // Skip only if we already added it via may_explain; otherwise include as contradicted alternative!
      }
      const prereqEv = allEvidence.filter((e) => e.competencyId === prereq.id);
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

    const generatedForComp: DiagnosticHypothesis[] = targetCandidates.map((cand) => {
      const total = cand.supporting.length + cand.contradicting.length;
      const supportRatio = total > 0 ? cand.supporting.length / total : 0.5;
      const needsMoreEvidence = total < 3 || cand.contradicting.length > 0 && Math.abs(supportRatio - 0.5) < 0.25;
      const uncertaintyLevel = Number(
        clamp01(total === 0 ? 0.9 : 1 - Math.abs(supportRatio - 0.5) * 1.4 - Math.min(0.25, total * 0.04)).toFixed(3)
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

    // Cross-link competing alternatives so the system never collapses prematurely to one root cause.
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
 * Recomputes learner diagnostic states strictly inside the isolated Learner Diagnostic Graph.
 * Never mutates CANONICAL_COMPETENCY_GRAPH.
 */
export function updateLearnerDiagnosticGraph(
  current: LearnerDiagnosticGraph,
  allEvidence: EvidenceRecord[],
  interventions: InterventionRecord[] = current.interventions,
  thresholds: DiagnosticThresholds = DEFAULT_DIAGNOSTIC_THRESHOLDS
): LearnerDiagnosticGraph {
  const now = new Date().toISOString();
  const byCompetency = new Map<string, EvidenceRecord[]>();

  for (const ev of allEvidence) {
    if (!getCanonicalEntity(ev.competencyId)) continue;
    const list = byCompetency.get(ev.competencyId) ?? [];
    list.push(ev);
    byCompetency.set(ev.competencyId, list);
  }

  const nextStates: Record<string, LearnerCompetencyState> = { ...current.competencyStates };

  for (const [compId, records] of byCompetency.entries()) {
    const prev = current.competencyStates[compId];
    const compInterventions = interventions.filter((i) => i.competencyId === compId);
    const derived = deriveCompetencyStatus(records, compInterventions, thresholds);
    const sorted = [...records].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    const latestTs = sorted[sorted.length - 1]?.recordedAt ?? now;

    const history = prev?.history ? [...prev.history] : [];
    const lastSnap = history[history.length - 1];
    if (!lastSnap || lastSnap.observationCount !== sorted.length || lastSnap.status !== derived.status) {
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
        contextDomain: i.transferContextDomain ?? 'general',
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

  const hypotheses = generateRootCauseHypotheses(nextStates, allEvidence);

  return {
    competencyStates: nextStates,
    hypotheses,
    interventions,
    evidenceCount: allEvidence.length,
    updatedAt: now,
  };
}
