import { getCanonicalEntity, getInterventionsFor } from './canonical';
import { updateLearnerDiagnosticGraph } from './learner-diagnostic';
import { reconcileAssessmentSignals } from './reconciliation';
import type { Question } from '@/lib/rhetora/types';
import type {
  AssessmentSignal,
  EvidenceRecord,
  InterventionPlan,
  InterventionRecord,
  LearnerDiagnosticGraph,
  OrchestrationCycleResult,
  OrchestrationStepLog,
} from './types';

export interface CompetencyRetrievalFilter {
  kinds: string[];
  skillId?: string;
  domainId?: string;
  chapterId?: string;
  excludeIds?: string[];
}

/**
 * Translates a canonical competency ID into a scoped retrieval filter compatible with
 * V1.1 IndexedDBVectorStore.search().
 */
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
 * Tracks whether a completed intervention produced immediate gain, sustained gain,
 * cross-domain transfer, or no measurable gain yet.
 */
export function evaluateInterventionEffectiveness(
  intervention: InterventionRecord,
  evidenceAfter: EvidenceRecord[],
  baselineContextDomain?: string
): InterventionRecord {
  const relevant = evidenceAfter
    .filter(
      (e) =>
        e.competencyId === intervention.competencyId &&
        e.recordedAt.localeCompare(intervention.startedAt) >= 0
    )
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

  if (relevant.length === 0) {
    return { ...intervention, outcome: 'pending', afterEstimate: null };
  }

  const afterAvg = relevant.reduce((sum, e) => sum + e.score, 0) / relevant.length;
  const roundedAfter = Number(afterAvg.toFixed(4));
  const baseline = intervention.beforeEstimate ?? 0;

  const transferEvidence = baselineContextDomain
    ? relevant.filter(
        (e) => e.contextDomain !== baselineContextDomain && e.score >= 0.75
      )
    : [];

  let outcome: InterventionRecord['outcome'] = 'no_gain';
  if (transferEvidence.length > 0 && roundedAfter >= 0.7) {
    outcome = 'transfer_verified';
  } else if (relevant.length >= 3 && roundedAfter >= 0.7 && roundedAfter > baseline + 0.08) {
    outcome = 'sustained_gain';
  } else if (roundedAfter > baseline + 0.08 || (relevant.length === 1 && roundedAfter >= 0.75)) {
    outcome = 'immediate_gain';
  }

  return {
    ...intervention,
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
  attemptedQuestionIds?: string[];
  domainId?: string;
  minExistingQuestions?: number;
  /** Optional flags showing upstream model degradation without throwing. */
  degradedProviders?: string[];
}

/**
 * Bounded, deterministic V1.2 diagnostic workflow (NO open-ended agent-to-agent loops).
 * Stops cleanly in `degraded_partial` if optional AI signals fail while preserving deterministic flow.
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

  const hasDegraded = (input.degradedProviders?.length ?? 0) > 0;
  const cycleId = `cyc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. Collect evidence
  const targetEvidence = input.allEvidence.filter(
    (e) => e.competencyId === input.targetCompetencyId
  );
  log(
    'collect_evidence',
    'ok',
    `Mengumpulkan ${targetEvidence.length} catatan bukti untuk ${input.targetCompetencyId}.`
  );

  // 2. Specialized evaluation (check optional provider degradation)
  if (hasDegraded) {
    log(
      'specialized_evaluation',
      'degraded',
      `Penyedia tidak tersedia (${input.degradedProviders!.join(', ')}); melanjutkan dengan sinyal yang ada.`
    );
  } else {
    log(
      'specialized_evaluation',
      'ok',
      `Menerima ${input.signals.length} sinyal evaluasi spesialis.`
    );
  }

  // 3. Reconcile evidence
  const reconciliation = reconcileAssessmentSignals(input.targetCompetencyId, input.signals);
  log(
    'reconcile_evidence',
    reconciliation.requiresFollowup ? 'degraded' : 'ok',
    `Status kesepakatan: ${reconciliation.agreement} (rentang ${reconciliation.disagreementRange.toFixed(2)}).`
  );

  // 4. Update isolated Learner Diagnostic Graph
  const diagnosticGraph = updateLearnerDiagnosticGraph(
    input.currentDiagnosticGraph,
    input.allEvidence
  );
  const compState = diagnosticGraph.competencyStates[input.targetCompetencyId];
  log(
    'update_diagnostic_graph',
    'ok',
    `Status kompetensi: ${compState?.status ?? 'insufficient_evidence'} (${compState?.observationCount ?? 0} observasi).`
  );

  // 5. Analyze competing root-cause hypotheses
  const activeHypotheses = diagnosticGraph.hypotheses.filter((h) =>
    h.targetCompetencyIds.includes(input.targetCompetencyId)
  );
  log(
    'analyze_root_causes',
    'ok',
    `Menghasilkan ${activeHypotheses.length} hipotesis akar masalah kompetitif.`
  );

  // 6. Select intervention (prefer canonical interventions)
  const targetEntity = getCanonicalEntity(input.targetCompetencyId);
  const mappedInterventions = getInterventionsFor(input.targetCompetencyId);
  const chosenIntervention = mappedInterventions[0];
  const needsMoreEvidenceFirst =
    !compState ||
    compState.status === 'insufficient_evidence' ||
    reconciliation.requiresFollowup;

  log(
    'select_intervention',
    chosenIntervention ? 'ok' : 'skipped',
    chosenIntervention
      ? `Intervensi dipilih: ${chosenIntervention.labelId}${needsMoreEvidenceFirst ? ' (konfirmasi bukti tambahan disarankan).' : '.'}`
      : 'Belum ada intervensi kanonikal terpetakan.'
  );

  // 7. Retrieve existing validated content first; request generation only if insufficient
  const excludeSet = new Set(input.attemptedQuestionIds ?? []);
  const filter = buildCompetencyRetrievalFilter(input.targetCompetencyId, {
    kinds: ['question'],
    domainId: input.domainId,
    excludeIds: [...excludeSet],
  });
  const matchingQuestions = input.availableQuestions.filter((q) => {
    if (excludeSet.has(q.id)) return false;
    if (filter.skillId && q.skillId !== filter.skillId) return false;
    return true;
  });

  const minNeeded = input.minExistingQuestions ?? 2;
  const resourceAction: InterventionPlan['resourceAction'] =
    matchingQuestions.length >= minNeeded ? 'use_existing_library' : 'request_generation';

  const interventionPlan: InterventionPlan | null = targetEntity
    ? {
        targetCompetencyId: input.targetCompetencyId,
        interventionEntityId: chosenIntervention?.id ?? 'int:diagnostic_probe',
        strategyLabel: chosenIntervention?.labelId ?? 'Asesmen Diagnostik Singkat',
        selectionReason: needsMoreEvidenceFirst
          ? 'Bukti masih terbatas atau terdapat konflik antar sinyal evaluasi.'
          : `Kompetensi berada pada status "${compState?.status ?? 'insufficient_evidence'}" berdasarkan bukti historis.`,
        resourceAction,
        recommendedQuestionIds: matchingQuestions.slice(0, 4).map((q) => q.id),
        retrievalFilter: filter,
        needsMoreEvidenceFirst,
        hypothesisId: activeHypotheses[0]?.id,
      }
    : null;

  log(
    'retrieve_or_generate',
    'ok',
    resourceAction === 'use_existing_library'
      ? `Menggunakan ${Math.min(4, matchingQuestions.length)} soal tervalidasi dari pustaka yang ada.`
      : `Pustaka memiliki ${matchingQuestions.length}/${minNeeded} soal baru; merekomendasikan pembuatan soal tervalidasi.`
  );

  const finalStage: OrchestrationStepLog['stage'] = hasDegraded ? 'degraded_partial' : 'completed';

  return {
    cycleId,
    finalStage,
    reconciliation,
    diagnosticGraph,
    interventionPlan,
    trace,
    completedAt: new Date().toISOString(),
  };
}
