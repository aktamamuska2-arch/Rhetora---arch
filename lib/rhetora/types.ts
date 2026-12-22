export type CefrTarget = 'B2' | 'B2+' | 'C1' | 'C2';
export type DifficultyLevel = 1 | 2 | 3 | 4 | 5;
export type DomainId =
  | 'natural_sciences'
  | 'technology_digital'
  | 'environment'
  | 'economics_work'
  | 'psychology_education'
  | 'history_culture'
  | 'cities_engineering'
  | 'society_media';

export type LessonType =
  | 'discover'
  | 'guided_practice'
  | 'mixed_drills'
  | 'mastery_challenge';

export type ExerciseType =
  | 'multiple_choice'
  | 'true_false_not_given'
  | 'matching_headings'
  | 'sentence_completion'
  | 'summary_completion'
  | 'short_answer'
  | 'vocabulary_in_context'
  | 'evidence_identification';

export type MasteryState = 'MASTERED' | 'DEVELOPING' | 'STRUGGLING' | 'FORGOTTEN';

export type ErrorCategory =
  | 'tfng_false_vs_not_given'
  | 'tfng_true_vs_not_given'
  | 'tfng_polarity'
  | 'evidence_mismatch'
  | 'word_limit_exceeded'
  | 'paraphrase_gap'
  | 'vocabulary_nuance'
  | 'heading_main_vs_detail'
  | 'distractor_trap'
  | 'incomplete_answer';

export interface DomainInfo {
  id: DomainId;
  code: string;
  nameEn: string;
  nameId: string;
  subtopics: string[];
}

export interface DiscoverConceptCard {
  title: string;
  summary: string;
  exampleText: string;
  annotation: string;
  tip: string;
}

export interface ChapterDefinition {
  id: string;
  number: number;
  stage: 1 | 2 | 3 | 4;
  title: string;
  subtitleId: string;
  descriptionId: string;
  targetCefr: CefrTarget;
  estimatedDifficulty: DifficultyLevel;
  prerequisiteChapterId: string | null;
  skillIds: string[];
  objectives: string[];
  completionCriteria: string;
  preferredTypes: ExerciseType[];
  domainAffinity: DomainId[];
  discoverCards: DiscoverConceptCard[];
  playable: boolean;
}

export interface FutureStageSummary {
  stage: 2 | 3 | 4;
  title: string;
  targetCefr: string;
  objective: string;
  chapters: { number: number; title: string; focus: string }[];
}

export interface WritingChapterSummary {
  code: string;
  task: 1 | 2;
  title: string;
  focus: string;
}

export interface Paragraph {
  label: string; // 'A', 'B', 'C', ...
  text: string;
}

export type ValidationStatus = 'approved' | 'rejected' | 'pending';

export interface Passage {
  id: string;
  title: string;
  subtitle: string;
  domainId: DomainId;
  subtopic: string;
  cefrTarget: CefrTarget;
  difficulty: DifficultyLevel;
  wordCount: number;
  estimatedMinutes: number;
  paragraphs: Paragraph[];
  sourceType: 'seed_original' | 'ai_generated';
  createdAt: string;
  validationStatus: ValidationStatus;
}

export interface QuestionBase {
  id: string;
  passageId: string;
  chapterId: string;
  skillId: string;
  skillLabel: string;
  type: ExerciseType;
  difficulty: DifficultyLevel;
  cefrTarget: CefrTarget;
  prompt: string;
  explanationId: string;
  hintId: string;
  evidenceParagraph: string; // e.g. 'B'
  evidenceQuote: string; // Exact substring from paragraph
  sourceType: 'seed_original' | 'ai_generated';
  validationStatus: ValidationStatus;
  validationIssues: string[];
  aiReviewNote?: string;
}

export interface MultipleChoiceQuestion extends QuestionBase {
  type: 'multiple_choice' | 'vocabulary_in_context';
  options: { id: string; text: string }[];
  correctAnswer: string; // option id ('A' | 'B' | 'C' | 'D')
  distractorRationale?: Record<string, string>;
  targetWord?: string;
}

export interface TfngQuestion extends QuestionBase {
  type: 'true_false_not_given';
  correctAnswer: 'TRUE' | 'FALSE' | 'NOT GIVEN';
}

export interface MatchingHeadingsQuestion extends QuestionBase {
  type: 'matching_headings';
  headingPool: { id: string; text: string }[];
  targetParagraphs: string[]; // e.g. ['A', 'B', 'C', 'D']
  correctAnswer: Record<string, string>; // { A: 'i', B: 'iii', ... }
}

export interface CompletionQuestion extends QuestionBase {
  type: 'sentence_completion' | 'summary_completion' | 'short_answer';
  wordLimit: number;
  contextText?: string; // Sentence or summary containing '____'
  acceptableAnswers: string[];
  correctAnswer: string;
}

export interface EvidenceIdentificationQuestion extends QuestionBase {
  type: 'evidence_identification';
  correctAnswer: string; // paragraph label e.g. 'C'
}

export type Question =
  | MultipleChoiceQuestion
  | TfngQuestion
  | MatchingHeadingsQuestion
  | CompletionQuestion
  | EvidenceIdentificationQuestion;

export type UserResponse =
  | string
  | Record<string, string>;

export interface EvaluationResult {
  correct: boolean;
  score: number; // 0..1
  expectedDisplay: string;
  errorCategory?: ErrorCategory;
  feedbackTitleId: string;
  feedbackDetailId: string;
}

export interface AttemptRecord {
  id: string;
  learnerId?: string;
  groupId?: string;
  activityId?: string;
  passageVersion?: string;
  questionId: string;
  passageId: string;
  chapterId: string;
  skillId: string;
  lessonType: LessonType | 'practice_review' | 'timed_test';
  questionType: ExerciseType;
  difficulty: DifficultyLevel;
  userAnswer: UserResponse;
  correct: boolean;
  score: number;
  usedHint: boolean;
  assistanceUsed?: boolean;
  attemptNumber?: number;
  responseTimeMs: number;
  errorCategory?: ErrorCategory;
  timestamp: string;
}

export interface SkillMasteryRecord {
  skillId: string;
  label: string;
  chapterId: string;
  attempts: number;
  correctCount: number;
  recentOutcomes: boolean[]; // last 6 attempts
  totalHintsUsed: number;
  avgResponseTimeMs: number;
  lastPracticedAt: string;
  lastErrorCategory?: ErrorCategory;
  state: MasteryState;
}

export interface LessonProgressRecord {
  key: string; // `${chapterId}:${lessonType}`
  chapterId: string;
  lessonType: LessonType;
  completedAt: string;
  bestScore: number; // 0..100
  attempts: number;
  xpEarned: number;
}

export interface TestSessionRecord {
  id: string;
  title: string;
  passageIds: string[];
  questionIds: string[];
  answers: Record<string, UserResponse>;
  score: number;
  total: number;
  accuracyPercent: number;
  durationSeconds: number;
  timeLimitSeconds: number;
  completedAt: string;
  internalBandEstimate: string;
}

export interface SessionSummary {
  totalXp: number;
  streakEnabled: boolean;
  streakDays: number;
  lastActiveDate: string | null;
  sessionsCompleted: number;
}

export interface UserPreferences {
  theme: 'light' | 'dark';
  uiLanguage: 'id' | 'en';
  passageFontSize: 'sm' | 'md' | 'lg';
  streakEnabled: boolean;
}

export interface ValidationResult {
  valid: boolean;
  issues: string[];
  warnings: string[];
}

export type AIProviderId = 'gemini' | 'openai' | 'anthropic' | 'custom_openai';
export type AIRoleId =
  | 'question_generator'
  | 'question_validator'
  | 'writing_examiner'
  | 'learning_assistant';

export interface RoleRoutingConfig {
  provider: AIProviderId;
  model: string;
}

export interface AISettingsPersisted {
  routing: Record<AIRoleId, RoleRoutingConfig>;
  enabledProviders: Record<AIProviderId, boolean>;
  customBaseUrl: string;
  defaultProvider: AIProviderId;
  failoverModels?: Partial<Record<AIProviderId, string[]>>;
  clientApiKeys?: Partial<Record<AIProviderId, string>>;
  rememberApiKeys?: boolean;
  poolStrategy?: 'priority' | 'round_robin';
}

export interface GenerationParams {
  chapterId: string;
  domainId: DomainId;
  cefrTarget: CefrTarget;
  difficulty: DifficultyLevel;
  questionTypes: ExerciseType[];
  questionCount: number;
  passageWordCount: number;
  skillFocus?: string;
  customInstructions?: string;
  runAiReview: boolean;
}

export interface GeneratedBatchResult {
  passage: Passage;
  approvedQuestions: Question[];
  rejectedQuestions: Question[];
  providerUsed: AIProviderId;
  modelUsed: string;
  reviewRan: boolean;
  reviewSummary?: string;
  durationMs: number;
}
