// =====================================================================
// Rhetora V1.2 — Governed Competency Graph & Hybrid Intelligence Types
// =====================================================================

export type GraphEntityType =
  | 'domain'
  | 'assessment_dimension'
  | 'competency'
  | 'indicator'
  | 'error_pattern'
  | 'intervention';

export type RelationshipType =
  | 'measured_by'
  | 'has_indicator'
  | 'has_error_pattern'
  | 'prerequisite_of'
  | 'contributes_to'
  | 'shares_process_with'
  | 'may_explain'
  | 'addressed_by'
  | 'supports_transfer_to';

export type ValidationOrigin =
  | 'curriculum_canonical'
  | 'deterministic_evaluator'
  | 'decision_model'
  | 'generative_llm'
  | 'human_review';

export type UncertaintySource =
  | 'deterministic'
  | 'model_provided'
  | 'heuristic_app'
  | 'insufficient_data';

export type ProposalStatus =
  | 'proposed'
  | 'under_validation'
  | 'provisionally_supported'
  | 'validated'
  | 'rejected'
  | 'inconclusive';

export type CompetencyEstimateStatus =
  | 'insufficient_evidence'
  | 'weak'
  | 'inconsistent'
  | 'developing'
  | 'improving'
  | 'transfer_verified';

// ---------------------------------------------------------------------
// 1. Canonical Competency Graph (Read-Only, Versioned, Governed)
// ---------------------------------------------------------------------

export interface CanonicalEntity {
  readonly id: string;
  readonly type: GraphEntityType;
  readonly label: string;
  readonly labelId: string;
  readonly description: string;
  /** True for official IELTS dimensions (never conflated with diagnostic competencies). */
  readonly isOfficialAssessmentDimension?: boolean;
  /** True when shared across Reading and Writing without duplicating nodes. */
  readonly crossDomain?: boolean;
  /** Linked domain IDs (e.g. ['domain:reading', 'domain:writing']). */
  readonly domainIds: readonly string[];
  /** Optional link to existing Stage I skill ID in curriculum.ts. */
  readonly curriculumSkillId?: string;
  /** Optional link to existing ErrorCategory in adaptive.ts. */
  readonly errorCategory?: string;
  /** Version tag of rubric/ontology defining this entity. */
  readonly version: string;
}

export interface CanonicalRelationship {
  readonly id: string;
  readonly type: RelationshipType;
  readonly fromId: string;
  readonly toId: string;
  readonly rationale: string;
  readonly provenance: ValidationOrigin;
  readonly validationStatus: 'validated';
  readonly applicableContext: readonly string[];
  /** Note: may_explain is strictly a diagnostic hypothesis, never proven causation. */
  readonly isHypothesisOnly?: boolean;
  /** Optional reference IDs supporting this canonical relationship. */
  readonly evidenceRefs: readonly string[];
  readonly version: string;
}

export interface CanonicalCompetencyGraph {
  readonly version: string;
  readonly updatedAt: string;
  readonly entities: readonly CanonicalEntity[];
  readonly relationships: readonly CanonicalRelationship[];
}

// ---------------------------------------------------------------------
// 2. Evidence Records (Stored Separately from Graph Topology)
// ---------------------------------------------------------------------

export interface EvidenceRecord {
  id: string;
  competencyId: string;
  indicatorId?: string;
  source: ValidationOrigin;
  /** Deterministic outcome or normalized score in [0, 1]. */
  score: number;
  correct?: boolean;
  contextDomain: string; // e.g. 'environment', 'natural_sciences', 'writing_task2'
  chapterId?: string;
  questionId?: string;
  attemptId?: string;
  errorPatternId?: string;
  /** Raw distribution from Decision 2 when available (never fabricated). */
  modelDistribution?: Record<string, number>;
  /** Explicit model uncertainty vs heuristic estimate. */
  uncertaintySource: UncertaintySource;
  uncertaintyScore?: number; // 0 = certain, 1 = maximal uncertainty
  modelVersion?: string;
  rubricVersion?: string;
  evidenceSpan?: string;
  recordedAt: string;
}

// ---------------------------------------------------------------------
// 3. Learner Diagnostic Graph (Dynamic, Isolated from Canonical Graph)
// ---------------------------------------------------------------------

export interface CompetencyStateSnapshot {
  timestamp: string;
  estimate: number | null;
  status: CompetencyEstimateStatus;
  observationCount: number;
}

export interface LearnerCompetencyState {
  competencyId: string; // MUST reference a CanonicalEntity ID
  estimate: number | null; // null when insufficient_evidence
  status: CompetencyEstimateStatus;
  observationCount: number;
  distinctContexts: string[];
  uncertaintySource: UncertaintySource;
  uncertaintyLevel: number | null; // heuristic dispersion or model uncertainty in [0, 1]
  trend: 'unknown' | 'flat' | 'improving' | 'declining';
  evidenceIds: string[];
  relatedErrorPatternIds: string[];
  interventionIds: string[];
  reassessmentOutcomes: Array<{
    interventionId: string;
    beforeEstimate: number | null;
    afterEstimate: number | null;
    contextDomain: string;
    verifiedTransfer: boolean;
    assessedAt: string;
  }>;
  history: CompetencyStateSnapshot[];
  lastAssessedAt: string | null;
}

export interface DiagnosticHypothesis {
  id: string;
  targetCompetencyIds: string[];
  candidateRootCauseId: string;
  summary: string;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  alternativeHypothesisIds: string[];
  uncertaintyLevel: number; // 0..1 (explicitly marked heuristic_app)
  uncertaintySource: 'heuristic_app' | 'model_provided';
  needsMoreEvidence: boolean;
  recommendedDiagnosticAction: string;
  status: 'active' | 'supported' | 'weakened' | 'inconclusive';
  createdAt: string;
  updatedAt: string;
}

export interface InterventionRecord {
  id: string;
  competencyId: string;
  interventionEntityId: string;
  strategy: string;
  source: 'existing_library' | 'generated_validated';
  resourceIds: string[];
  hypothesisId?: string;
  startedAt: string;
  completedAt?: string;
  beforeEstimate: number | null;
  afterEstimate?: number | null;
  transferContextDomain?: string;
  outcome: 'pending' | 'immediate_gain' | 'sustained_gain' | 'transfer_verified' | 'no_gain';
}

export interface LearnerDiagnosticGraph {
  competencyStates: Record<string, LearnerCompetencyState>;
  hypotheses: DiagnosticHypothesis[];
  interventions: InterventionRecord[];
  evidenceCount: number;
  updatedAt: string;
}

// ---------------------------------------------------------------------
// 4. Graph Proposal Registry (Evidence-Governed Expansion)
// ---------------------------------------------------------------------

export type ProposalKind =
  | 'new_competency'
  | 'new_indicator'
  | 'new_error_pattern'
  | 'new_relationship'
  | 'new_intervention_mapping';

export interface GraphProposal {
  id: string;
  kind: ProposalKind;
  proposedLabel: string;
  proposedEntityType?: GraphEntityType;
  proposedRelationshipType?: RelationshipType;
  fromId?: string;
  toId?: string;
  definition: string;
  operationalMeasure: string;
  pedagogicalRationale: string;
  supportingEvidenceIds: string[];
  distinctContexts: string[];
  counterevidenceNotes: string[];
  overlappingEntityIds: string[];
  uncertaintyNotes: string;
  confidence?: number; // optional model/analyst estimate in [0, 1]
  status: ProposalStatus;
  source: ValidationOrigin;
  applicableGraphVersion: string;
  statusHistory: Array<{
    from: ProposalStatus | null;
    to: ProposalStatus;
    reason: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface GovernanceConfig {
  minEvidenceRecords: number;
  minDistinctContexts: number;
  minConfidenceForValidation: number;
  requireCounterevidenceReview: boolean;
  requireOperationalMeasure: boolean;
  requireResourceMapping: boolean;
}

export interface GovernanceCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface GovernanceCheckResult {
  eligibleForValidation: boolean;
  suggestedStatus: ProposalStatus;
  checks: GovernanceCheckItem[];
}

// ---------------------------------------------------------------------
// 5. Evidence Reconciliation & Bounded Orchestration
// ---------------------------------------------------------------------

export interface AssessmentSignal {
  source: ValidationOrigin;
  score: number; // normalized [0, 1]
  uncertaintySource: UncertaintySource;
  uncertaintyValue?: number; // actual model uncertainty if provided
  rawDistribution?: Record<string, number>;
  evidenceSpan?: string;
  modelVersion?: string;
  rubricVersion?: string;
  notes?: string;
}

export interface ReconciliationResult {
  competencyId: string;
  reconciledScore: number | null;
  agreement: 'consistent' | 'mild_variance' | 'conflicting' | 'insufficient_signals';
  disagreementRange: number;
  requiresFollowup: boolean;
  dominantSource: ValidationOrigin | null;
  signals: AssessmentSignal[];
  uncertaintySummary: {
    source: UncertaintySource;
    level: number | null;
    explanation: string;
  };
  flags: string[];
  reconciledAt: string;
}

export type OrchestrationStage =
  | 'collect_evidence'
  | 'specialized_evaluation'
  | 'reconcile_evidence'
  | 'update_diagnostic_graph'
  | 'analyze_root_causes'
  | 'select_intervention'
  | 'retrieve_or_generate'
  | 'completed'
  | 'degraded_partial';

export interface OrchestrationStepLog {
  stage: OrchestrationStage;
  status: 'ok' | 'skipped' | 'degraded';
  detail: string;
  timestamp: string;
}

export interface InterventionPlan {
  targetCompetencyId: string;
  interventionEntityId: string;
  strategyLabel: string;
  selectionReason: string;
  resourceAction: 'use_existing_library' | 'request_generation';
  recommendedQuestionIds: string[];
  retrievalFilter: {
    kinds: string[];
    skillId?: string;
    domainId?: string;
    chapterId?: string;
    excludeIds?: string[];
  };
  needsMoreEvidenceFirst: boolean;
  hypothesisId?: string;
}

export interface OrchestrationCycleResult {
  cycleId: string;
  finalStage: OrchestrationStage;
  reconciliation: ReconciliationResult | null;
  diagnosticGraph: LearnerDiagnosticGraph;
  interventionPlan: InterventionPlan | null;
  trace: OrchestrationStepLog[];
  completedAt: string;
}
