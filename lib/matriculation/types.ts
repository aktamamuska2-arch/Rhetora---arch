export type CompetencyId =
  | 'VOC_COL'
  | 'GRAMMAR'
  | 'PARAPHRASE'
  | 'COHESION'
  | 'MAIN_IDEA'
  | 'SCAN_EVIDENCE'
  | 'INFERENCE_CRIT'
  | 'APPLIED_COMM';

export type LegacyCompetencyId = 'VOC' | 'PHR' | 'IDM' | 'COL' | 'CTX';

export type ContextFamily =
  | 'natural_sciences'
  | 'tech_engineering_math'
  | 'social_humanities'
  | 'law_gov_econ_biz'
  | 'everyday_work_edu';

export type MatDifficultyLevel = 1 | 2 | 3 | 4 | 5;

export type MatQuestionType =
  | 'contextual_vocabulary'
  | 'expression_recognition'
  | 'collocation_matching'
  | 'sentence_completion'
  | 'meaning_in_context'
  | 'quick_response'
  | 'synonym_selection'
  | 'contextual_interpretation'
  | 'error_identification'
  | 'paraphrase_selection'
  | 'reference_tracking'
  | 'transition_choice'
  | 'main_idea_heading'
  | 'evidence_locating'
  | 'best_response'
  | 'sentence_ordering';

export type QuestionLifecycleStatus =
  | 'generated'
  | 'validated'
  | 'available'
  | 'delivered'
  | 'retired'
  | 'quarantined';

export type MatMasteryStatus =
  | 'Learning'
  | 'Developing'
  | 'Provisional Mastery'
  | 'Confirmed Mastery'
  | 'Retention Review'
  | 'Insufficient Item Coverage';

export type MatSessionKind = 'diagnostic' | 'practice' | 'retention' | 'probe';

export type PracticeAllocationBucket = 'targeted' | 'progression' | 'retention';

export type FluencyTrend = 'improving' | 'steady' | 'slowing' | 'insufficient_data';

export type MatErrorCategory =
  | 'literal_misinterpretation'
  | 'collocation_mismatch'
  | 'nuance_confusion'
  | 'false_synonym'
  | 'context_missed'
  | 'spelling_or_form'
  | 'distractor_trap'
  | 'incomplete_answer'
  | 'grammar_agreement'
  | 'reference_ambiguity'
  | 'cohesion_mismatch'
  | 'overgeneralization'
  | 'register_mismatch';

export interface CompetencyMeta {
  id: CompetencyId;
  sectionLabel: string;
  nameEn: string;
  nameId: string;
  objectiveId: string;
  targetCount: number;
}

export interface MatQuestionOption {
  id: string;
  text: string;
}

export interface MatQuestionItem {
  questionId: string;
  conceptIds: string[];
  competencyId: CompetencyId;
  subskill: string;
  difficultyLevel: MatDifficultyLevel;
  questionType: MatQuestionType;
  contextCategory: string;
  contextFamily: ContextFamily;
  primaryDomain: string;
  secondaryTags?: string[];
  /** Optional short stimulus (1–4 sentences or brief dialogue) rendered above the prompt. */
  stimulus?: string;
  /** Short English question prompt. */
  prompt: string;
  /** Optional target phrase/expression highlighted for clarity. */
  targetExpression?: string;
  /** Closed-choice options for MCQ-style formats. */
  options?: MatQuestionOption[];
  /** Canonical answer: option ID ('A'..'D') for closed, text string for completion. */
  correctAnswer: string;
  /** Alternative valid free-text spellings/forms (normalized comparison). */
  acceptedAnswers?: string[];
  /** Concise distractor notes in Bahasa Indonesia keyed by option ID. */
  distractorNotesId?: Record<string, string>;
  /** Concise Bahasa Indonesia meaning/explanation shown immediately after submit. */
  explanationId: string;
  /** Fresh short English example sentence reinforcing direct comprehension. */
  exampleEn: string;
  testedConcept: string;
  commonErrorCategory: MatErrorCategory;
  estimatedSeconds: number;
  hintId?: string;
  factualReference?: string;
  /** Precomputed normalized token fingerprint for duplicate screening. */
  semanticFingerprint: string;
  sourceType: 'curated_seed' | 'ai_generated';
  lifecycleStatus: QuestionLifecycleStatus;
  validationStatus: 'approved' | 'rejected' | 'pending';
  validationIssues?: string[];
  createdAt: string;
  aiReviewNote?: string;
}

export interface MatAttemptRecord {
  attemptId: string;
  userId: string;
  cycleId: string;
  sessionId: string;
  sessionKind: MatSessionKind;
  bucket?: PracticeAllocationBucket;
  questionId: string;
  competencyId: CompetencyId;
  conceptIds: string[];
  difficultyLevel: MatDifficultyLevel;
  questionType: MatQuestionType;
  contextCategory: string;
  answer: string;
  correctness: boolean;
  responseTimeMs: number;
  errorCategory?: MatErrorCategory;
  attemptedAt: string;
  isProbeAttempt?: boolean;
  isRetentionAttempt?: boolean;
  /** True if the underlying question was later quarantined (excluded from mastery). */
  invalidated?: boolean;
}

export interface PromotionProbeState {
  active: boolean;
  targetDifficulty: MatDifficultyLevel;
  questionIds: string[];
  answeredIds: string[];
  correctCount: number;
  startedAt: string;
}

export interface RetentionCheckState {
  scheduledAt: string;
  dueAt: string;
  questionIds: string[];
  answeredIds: string[];
  correctCount: number;
  lastOutcome?: 'passed' | 'failed';
}

export interface MasteryHistoryEntry {
  status: MatMasteryStatus;
  difficulty: MatDifficultyLevel;
  accuracy: number | null;
  recordedAt: string;
  note: string;
}

export interface FluencyProfile {
  medianResponseTimeMs: number | null;
  baselineMedianMs: number | null;
  recentMedianMs: number | null;
  trend: FluencyTrend;
  /** Coefficient of variation proxy (0 = very consistent, higher = erratic). */
  consistencyScore: number | null;
  accuracyByFormat: Partial<Record<MatQuestionType, { correct: number; total: number; accuracy: number }>>;
  medianByDifficulty: Partial<Record<MatDifficultyLevel, number>>;
}

export interface MatCompetencyProfile {
  competencyId: CompetencyId;
  currentDifficulty: MatDifficultyLevel;
  masteryStatus: MatMasteryStatus;
  accuracyPercent: number | null;
  validAttemptsCount: number;
  distinctFormats: MatQuestionType[];
  distinctContexts: string[];
  /** Rolling recent accuracy snapshots (chronological, capped). */
  accuracyTrend: number[];
  medianResponseTimeMs: number | null;
  fluency: FluencyProfile;
  consecutiveCorrect: number;
  errorPatterns: Partial<Record<MatErrorCategory, number>>;
  weakConceptIds: string[];
  retentionStatus: 'none' | 'scheduled' | 'due' | 'passed' | 'failed';
  retentionCheck: RetentionCheckState | null;
  promotionProbe: PromotionProbeState | null;
  masteryHistory: MasteryHistoryEntry[];
  lastReviewedAt: string | null;
}

export interface MatCycleProfileSnapshot {
  capturedAt: string;
  competencies: Record<
    CompetencyId,
    {
      difficulty: MatDifficultyLevel;
      masteryStatus: MatMasteryStatus;
      accuracyPercent: number | null;
      medianResponseTimeMs: number | null;
      validAttemptsCount: number;
    }
  >;
}

export interface MatCycleReport {
  cycleId: string;
  completedAt: string;
  totalAttempts: number;
  overallAccuracy: number;
  strongestCompetencies: CompetencyId[];
  developmentalOpportunities: CompetencyId[];
  retentionPassRate: number | null;
  competencyDeltas: Array<{
    competencyId: CompetencyId;
    initialDifficulty: MatDifficultyLevel;
    finalDifficulty: MatDifficultyLevel;
    initialAccuracy: number | null;
    finalAccuracy: number | null;
    accuracyDelta: number | null;
    initialMedianMs: number | null;
    finalMedianMs: number | null;
    fluencyDeltaMs: number | null;
    retentionStatus: MatCompetencyProfile['retentionStatus'];
  }>;
  summaryNoteId: string;
}

export interface MatCycleRecord {
  cycleId: string;
  userId: string;
  cycleNumber: number;
  cycleStatus: 'diagnostic_pending' | 'active' | 'completed';
  targetCompetencies: CompetencyId[];
  startDate: string;
  completionDate: string | null;
  baselineProfile: MatCycleProfileSnapshot | null;
  finalProfile: MatCycleProfileSnapshot | null;
  report: MatCycleReport | null;
}

export interface MatSessionSection {
  competencyId: CompetencyId;
  title: string;
  questionIds: string[];
}

export interface MatActiveSession {
  sessionId: string;
  userId: string;
  cycleId: string;
  sessionKind: MatSessionKind;
  title: string;
  sections: MatSessionSection[];
  questionIds: string[];
  bucketByQuestionId: Record<string, PracticeAllocationBucket>;
  currentIndex: number;
  answeredAttemptIds: string[];
  startedAt: string;
  updatedAt: string;
  completedAt: string | null;
  status: 'in_progress' | 'completed';
}

export interface QuestionGenerationBlueprint {
  competencyId: CompetencyId;
  conceptIds: string[];
  difficultyLevel: MatDifficultyLevel;
  questionTypes: MatQuestionType[];
  learningObjective: string;
  languageConfig: {
    questionLanguage: 'en';
    explanationLanguage: 'id';
    exampleLanguage: 'en';
  };
  maxPromptWords: number;
  contextCategories: string[];
  excludedQuestionIds: string[];
  semanticExclusions: string[];
  batchSize: number;
  reason: string;
}

export interface MatGenerationRecord {
  generationId: string;
  providerId: string;
  modelUsed: string;
  slotUsed?: number;
  blueprint: QuestionGenerationBlueprint;
  candidateCount: number;
  approvedCount: number;
  rejectedCount: number;
  duplicateCount: number;
  estimatedInputTokens?: number;
  estimatedOutputTokens?: number;
  estimatedCostUsd?: number;
  latencyMs: number;
  generationStatus: 'completed' | 'partial' | 'failed';
  errorMessage?: string;
  createdAt: string;
}

export interface RecurringWeaknessPattern {
  competencyId: CompetencyId;
  errorCategory: MatErrorCategory;
  count: number;
  conceptIds: string[];
  cyclesObserved: number;
}

export interface LongitudinalLearnerMemory {
  userId: string;
  updatedAt: string;
  totalCyclesCompleted: number;
  totalUniqueQuestionsDelivered: number;
  recurringWeaknesses: RecurringWeaknessPattern[];
  conceptPerformance: Record<string, { correct: number; total: number; lastAttemptAt: string }>;
  /** Minimized, anonymized summary safe to include in external AI generation blueprints. */
  minimizedAiContextSummary: string;
}

export interface MatriculationFeedback {
  correct: boolean;
  correctAnswerDisplay: string;
  userAnswerDisplay: string;
  explanationId: string;
  distractorNoteId?: string;
  exampleEn: string;
  errorCategory?: MatErrorCategory;
  errorGuidanceId?: string;
  probeTriggered?: boolean;
  probeOutcome?: 'in_progress' | 'passed' | 'failed';
  promotedTo?: MatDifficultyLevel;
  masteryChangedTo?: MatMasteryStatus;
  retentionOutcome?: 'passed' | 'failed';
}

export interface MatriculationSnapshot {
  questions: MatQuestionItem[];
  attempts: MatAttemptRecord[];
  competencies: Record<CompetencyId, MatCompetencyProfile>;
  cycles: MatCycleRecord[];
  activeCycle: MatCycleRecord;
  activeSession: MatActiveSession | null;
  generationRecords: MatGenerationRecord[];
  learnerMemory: LongitudinalLearnerMemory;
}
