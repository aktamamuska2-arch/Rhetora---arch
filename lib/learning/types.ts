import type {
  AttemptRecord,
  CefrTarget,
  ChapterDefinition,
  DifficultyLevel,
  DomainId,
  ErrorCategory,
  ExerciseType,
  LessonType,
  Passage,
  Question,
  SkillMasteryRecord,
} from '@/lib/rhetora/types';

export type LearningStateKind = 'focus' | 'consolidation' | 'retention';

export type LearningIntent = 'read_explore' | 'build_skill' | 'ielts_practice';

export type RetentionStatus = 'new' | 'scheduled' | 'due' | 'strengthened' | 'needs_reinforcement';

export type EvidenceConfidence = 'insufficient_evidence' | 'tentative' | 'moderate' | 'strong';

export interface QuestionGroupDefinition {
  id: string;
  stage: 1 | 2 | 3 | 4;
  chapterId: string;
  chapterNumber: number;
  competencyId: string;
  skillId: string;
  skillLabel: string;
  exerciseType: ExerciseType;
  groupSequence: number;
  title: string;
  pedagogicalPurpose: string;
  questionIds: string[];
  passageIds: string[];
  recommendedMinObservations: number;
}

export interface OrderedQuestionGroup {
  definition: QuestionGroupDefinition;
  questions: Question[];
  learnerState: LearningStateKind;
  stateReason: string;
}

export interface LearnerGroupState {
  key: string; // `${learnerId}:${groupId}`
  learnerId: string;
  groupId: string;
  stage: 1 | 2 | 3 | 4;
  chapterId: string;
  competencyId: string;
  skillId: string;
  learningState: LearningStateKind;
  attemptsCount: number;
  correctCount: number;
  unassistedCorrectCount: number;
  distinctPassagesAttempted: string[];
  distinctQuestionsAttempted: string[];
  confidence: EvidenceConfidence;
  lastPracticedAt: string | null;
  updatedAt: string;
}

export interface RetentionScheduleItem {
  id: string; // `${learnerId}:${competencyKey}`
  learnerId: string;
  competencyKey: string; // skillId or groupId
  skillId: string;
  skillLabel: string;
  chapterId: string;
  groupId?: string;
  intervalIndex: number; // index into intervalsDays
  intervalsDays: number[]; // default [1, 3, 7, 14, 30]
  currentIntervalDays: number;
  lastPracticedAt: string;
  nextReviewAt: string;
  reviewCount: number;
  lastStatus: 'unassisted_success' | 'assisted_success' | 'struggle';
  retentionStatus: RetentionStatus;
  dueReason: string;
  promptToRecall: string;
}

export interface MasteryEvidenceAssessment {
  skillId: string;
  skillLabel: string;
  chapterId: string;
  totalAttempts: number;
  distinctQuestions: number;
  distinctPassages: number;
  overallAccuracy: number;
  unassistedAccuracy: number;
  hintRate: number;
  recentAccuracy: number;
  transferVerified: boolean;
  confidence: EvidenceConfidence;
  learningState: LearningStateKind;
  masteryReady: boolean;
  summary: string;
}

export type ReconstructionAspect =
  | 'main_argument'
  | 'main_idea'
  | 'supporting_claims'
  | 'evidence_relationships'
  | 'paragraph_functions'
  | 'concept_relationships'
  | 'author_conclusions';

export interface ReconstructionPrompt {
  id: string;
  passageId: string;
  passageTitle: string;
  chapterId: string;
  aspect: ReconstructionAspect;
  title: string;
  instruction: string;
  expectedAnchors: string[];
  keyParagraphLabels: string[];
}

export interface StructuredAssessmentCriteria {
  correctness: number; // 0..1
  reasoningQuality: number; // 0..1
  evidenceUsage: number; // 0..1
  completeness: number; // 0..1
  independentPerformance: boolean;
  assistanceUsage: 'none' | 'hint_used' | 'scaffolded';
}

export interface ReconstructionRubricResult {
  mainPointAccuracy: number; // 0..1
  evidenceAlignment: number; // 0..1
  relationshipClarity: number; // 0..1
  completeness: number; // 0..1
  overallScore: number; // 0..1
  passed: boolean;
  mode: 'deterministic_passage_grounded' | 'ai_semantic';
  strengths: string[];
  gaps: string[];
  matchedAnchors: string[];
  missedAnchors: string[];
  suggestedCitations: string[];
  feedbackSummary: string;
}

export interface ReconstructionSubmission {
  id: string;
  learnerId: string;
  passageId: string;
  passageTitle: string;
  chapterId: string;
  aspect: ReconstructionAspect;
  responseText: string;
  rubric: ReconstructionRubricResult;
  createdAt: string;
}

export interface GroupedLessonSession {
  stage: 1 | 2 | 3 | 4;
  chapterId: string;
  lessonType: LessonType;
  groups: OrderedQuestionGroup[];
  questions: Question[];
  passageById: Record<string, Passage>;
  allowHints: boolean;
  xpBonus: number;
  orderingRule: 'stage_chapter_competency_group_sequence';
}

export interface ExtensiveReadingPack {
  passage: Passage;
  chapterId: string;
  readingPurpose: string;
  globalCheckQuestions: Question[];
  reflectionPrompts: string[];
  reconstructionPrompt: ReconstructionPrompt;
}

export interface IntensiveAnnotationGuide {
  passageId: string;
  paragraphRoles: Array<{
    label: string;
    roleSummary: string;
    topicSentence: string;
    discourseSignals: string[];
    cautionNote: string;
  }>;
}

export interface RemediationRecommendation {
  targetSkillId: string;
  targetSkillLabel: string;
  canonicalCompetencyId: string;
  errorPatternId?: ErrorCategory;
  prerequisiteSkillIds: string[];
  prerequisiteGroups: QuestionGroupDefinition[];
  rationale: string;
}

export interface TransferCheckPack {
  skillId: string;
  skillLabel: string;
  seenPassageIds: string[];
  unseenPassages: Passage[];
  transferQuestions: Question[];
  isGenuineUnseenTransfer: boolean;
  explanation: string;
}

export interface HybridLearningOverview {
  learnerId: string;
  stage: 1 | 2 | 3 | 4;
  focusGroups: OrderedQuestionGroup[];
  consolidationGroups: OrderedQuestionGroup[];
  retentionDueItems: RetentionScheduleItem[];
  retentionUpcomingItems: RetentionScheduleItem[];
  recommendedIntentActions: Array<{
    intent: LearningIntent;
    title: string;
    subtitle: string;
    href: string;
    targetLabel: string;
  }>;
  masteryAssessments: MasteryEvidenceAssessment[];
}

/**
 * Reusable stage contract so Stage II, III, and IV can plug into the same
 * Orchestrator, Question Group engine, Spaced Retention scheduler, and Assessment engines.
 */
export interface StageCurriculumContract {
  stage: 1 | 2 | 3 | 4;
  title: string;
  targetCefr: CefrTarget | string;
  chapters: ChapterDefinition[];
  passages: Passage[];
  questions: Question[];
  defaultIntervalsDays?: number[];
}

export interface OrchestrationContextInput {
  learnerId: string;
  stage?: 1 | 2 | 3 | 4;
  chapters: ChapterDefinition[];
  passages: Passage[];
  questions: Question[];
  attempts: AttemptRecord[];
  skills: SkillMasteryRecord[];
  retentionSchedule: RetentionScheduleItem[];
  reconstructions: ReconstructionSubmission[];
  now?: Date;
}
