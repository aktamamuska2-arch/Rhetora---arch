// =====================================================================
// Rhetora V1.3 — Governed Competency Graph & Hybrid Intelligence Types
// =====================================================================

export type GraphEntityType =
  | 'domain'
  | 'assessment_dimension'
  | 'competency'
  | 'indicator'
  | 'error_pattern'
  | 'intervention';

export type AssessmentDimensionKind =
  | 'official_ielts_rubric'
  | 'official_outcome'
  | 'internal_diagnostic';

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
  | 'human_review'
  | 'user_submission'
  | 'system_discovery';

export type ProposalOrigin = 'generative_llm' | 'user_submission' | 'system_discovery';

export type ReviewAuthority = 'pending_review' | 'human_curator' | 'automated_governance';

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
  | 'cross_context_consistent'
  | 'transfer_verified';

export type InterventionOutcome =
  | 'pending'
  | 'immediate_gain'
  | 'sustained_gain'
  | 'cross_context_consistent'
  | 'transfer_verified'
  | 'no_gain';

export type OverlapClassification =
  | 'none'
  | 'exact_duplicate'
  | 'potential_overlap'
  | 'related_distinct';

export type ConfidenceStatus =
  | 'valid'
  | 'missing'
  | 'invalid'
  | 'below_threshold';

// ---------------------------------------------------------------------
// 1. Canonical Competency Graph (Read-Only, Versioned, Governed)
// ---------------------------------------------------------------------

export interface CanonicalEntity {
  readonly id: string;
  readonly type: GraphEntityType;
  readonly label: string;
  readonly labelId: string;
  readonly description: string;
  /** True ONLY for official IELTS rubric dimensions / outcome representations. */
  readonly isOfficialAssessmentDimension?: boolean;
  /** Distinguishes official IELTS criteria vs official outcome vs Rhetora internal diagnostic constructs. */
  readonly dimensionKind?: AssessmentDimensionKind;
  /** Optional IELTS Writing task scoping ('task_1' | 'task_2'). */
  readonly writingTaskScope?: readonly ('task_1' | 'task_2')[];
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
  passageId?: string;
  questionId?: string;
  attemptId?: string;
  errorPatternId?: string;
  /** True ONLY for test/demo fixtures — never eligible as genuine proposal evidence. */
  isSynthetic?: boolean;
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
    outcome: InterventionOutcome;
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
  baselineContextDomain?: string;
  preEvidenceIds?: string[];
  postEvidenceIds?: string[];
  startedAt: string;
  completedAt?: string;
  beforeEstimate: number | null;
  afterEstimate?: number | null;
  transferContextDomain?: string;
  outcome: InterventionOutcome;
  notes?: string;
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

export interface ProposalReviewRecord {
  authority: ReviewAuthority;
  reviewerLabel: string;
  decision: ProposalStatus;
  reason: string;
  timestamp: string;
}

export interface GraphProposal {
  id: string;
  kind: ProposalKind;
  proposedLabel: string;
  proposedEntityType?: GraphEntityType;
  proposedRelationshipType?: RelationshipType;
  fromId?: string;
  toId?: string;
  /** Target canonical competency this proposal relates to (used for evidence relevance validation). */
  relatedCompetencyId?: string;
  definition: string;
  operationalMeasure: string;
  pedagogicalRationale: string;
  supportingEvidenceIds: string[];
  /** Verified distinct contexts derived strictly from stored EvidenceRecord entries. */
  distinctContexts: string[];
  counterevidenceNotes: string[];
  overlappingEntityIds: string[];
  overlapClassification?: OverlapClassification;
  uncertaintyNotes: string;
  /** Explicit confidence value provided by model/analyst — missing NEVER auto-passes. */
  confidence?: number;
  confidenceSource?: UncertaintySource;
  status: ProposalStatus;
  /** Origin of proposal creation (strictly separated from review authority). */
  source: ProposalOrigin;
  /** Independent review provenance trail. */
  reviewProvenance: ProposalReviewRecord[];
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
  requireConfidenceScore: boolean;
  requireVerifiedEvidenceRecords: boolean;
}

export interface GovernanceCheckItem {
  id: string;
  label: string;
  passed: boolean;
  severity?: 'blocking' | 'advisory';
  detail: string;
}

export interface VerifiedEvidenceSummary {
  verifiedIds: string[];
  missingIds: string[];
  syntheticIds: string[];
  irrelevantIds: string[];
  derivedContexts: string[];
}

export interface GovernanceCheckResult {
  eligibleForValidation: boolean;
  suggestedStatus: ProposalStatus;
  confidenceStatus: ConfidenceStatus;
  overlapClassification: OverlapClassification;
  verifiedEvidence: VerifiedEvidenceSummary;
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

export type DiagnosticTriggerReason =
  | 'repeated_errors'
  | 'recurring_error_pattern'
  | 'low_or_inconsistent_estimate'
  | 'cross_competency_weakness'
  | 'signal_conflict'
  | 'explicit_request';

export interface DiagnosticTriggerResult {
  shouldEscalate: boolean;
  reasons: DiagnosticTriggerReason[];
  summaryId: string;
  targetCompetencyId: string;
  recentErrorCount: number;
  recommendedDepth: 'none' | 'deterministic_only' | 'ai_assisted';
}

export interface DiagnosticExplanation {
  summary: string;
  suspectedMisunderstanding: string;
  supportingCitations: string[];
  alternativeExplanation: string;
  uncertaintyNote: string;
  nextDiagnosticQuestion: string;
  recommendedAction: string;
  provider: string;
  model: string;
  generatedAt: string;
}

export type OrchestrationStage =
  | 'trigger_check'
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

export interface RetrievalDecisionInfo {
  modeUsed: 'semantic_hybrid' | 'metadata_keyword_fallback' | 'none';
  fallbackReason?: string;
  queryText: string;
  candidateCount: number;
  selectedIds: string[];
}

export interface InterventionPlan {
  targetCompetencyId: string;
  interventionEntityId: string;
  strategyLabel: string;
  selectionReason: string;
  selectionTier:
    | 'diagnostic_clarification'
    | 'existing_library'
    | 'targeted_intervention'
    | 'request_generation';
  resourceAction: 'use_existing_library' | 'request_generation';
  recommendedQuestionIds: string[];
  retrievalFilter: {
    kinds: string[];
    skillId?: string;
    domainId?: string;
    chapterId?: string;
    excludeIds?: string[];
  };
  retrievalDecision?: RetrievalDecisionInfo;
  needsMoreEvidenceFirst: boolean;
  hypothesisId?: string;
}

export interface OrchestrationCycleResult {
  cycleId: string;
  executionMode: 'live_learner_activity' | 'lab_simulation';
  finalStage: OrchestrationStage;
  trigger?: DiagnosticTriggerResult;
  reconciliation: ReconciliationResult | null;
  diagnosticGraph: LearnerDiagnosticGraph;
  diagnosticExplanation?: DiagnosticExplanation | null;
  interventionPlan: InterventionPlan | null;
  degradedProviders: string[];
  trace: OrchestrationStepLog[];
  completedAt: string;
}
