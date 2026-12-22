'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AISettingsPersisted,
  AttemptRecord,
  ErrorCategory,
  LessonProgressRecord,
  LessonType,
  Passage,
  Question,
  SessionSummary,
  SkillMasteryRecord,
  TestSessionRecord,
  UserPreferences,
  UserResponse,
} from '@/lib/rhetora/types';
import type { ExperimentRecord, IntelligenceConfig, VectorSearchResult } from '@/lib/intelligence/types';
import { vectorStore } from '@/lib/intelligence/vector-store';
import type {
  AssessmentSignal,
  DiagnosticExplanation,
  DiagnosticTriggerResult,
  EvidenceRecord,
  GraphProposal,
  InterventionPlan,
  InterventionRecord,
  LearnerDiagnosticGraph,
  OrchestrationCycleResult,
  ProposalStatus,
  ReviewAuthority,
} from '@/lib/graph/types';
import {
  buildCompetencyAwareRetrievalQuery,
  buildEvidenceFromAttempt,
  createEmptyLearnerDiagnosticGraph,
  createGraphProposal,
  deduplicateEvidenceRecords,
  evaluateDiagnosticTrigger,
  evaluateInterventionEffectiveness,
  rehydrateLearnerDiagnosticGraph,
  runDiagnosticCycle,
  transitionProposalStatus,
  updateLearnerDiagnosticGraph,
  type CreateProposalInput,
} from '@/lib/graph';
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_INTELLIGENCE_CONFIG,
  DEFAULT_PREFERENCES,
  DEFAULT_SUMMARY,
  deleteExperimentRecord,
  deleteGraphProposal,
  loadInitialSnapshot,
  persistAISettings,
  persistActiveLearnerId,
  persistAttemptAndSkill,
  persistEvidenceAndDiagnostic,
  persistExperimentRecord,
  persistGeneratedContent,
  persistGraphProposal,
  persistIntelligenceConfig,
  persistLessonProgress,
  persistPreferences,
  persistReconstructionSubmission,
  persistRetentionAndGroupState,
  persistTestSession,
  resetUserProgress,
} from '@/lib/rhetora/storage';
import { calculateExerciseXp, updateSkillMastery } from '@/lib/rhetora/adaptive';
import { formatApiKeyHeader } from '@/lib/ai/tiers';
import { STAGE_1_CHAPTERS } from '@/lib/rhetora/curriculum';
import { SEED_PASSAGES, SEED_QUESTIONS } from '@/lib/rhetora/seed';
import {
  buildAllStageQuestionGroups,
  buildHybridLearningOverview,
  buildReconstructionPrompt,
  deriveLearnerGroupState,
  evaluateReconstructionDeterministic,
  updateRetentionScheduleItem,
  type HybridLearningOverview,
  type LearnerGroupState,
  type ReconstructionAspect,
  type ReconstructionSubmission,
  type RetentionScheduleItem,
} from '@/lib/learning';

interface RecordAttemptInput {
  question: Question;
  lessonType: LessonType | 'practice_review' | 'timed_test';
  userAnswer: UserResponse;
  correct: boolean;
  score: number;
  usedHint: boolean;
  responseTimeMs: number;
  errorCategory?: ErrorCategory;
  groupId?: string;
}

export interface RunAdaptiveDiagnosisInput {
  competencyId: string;
  question?: Question;
  learnerAnswer?: string;
  deterministicCorrect?: boolean;
  deterministicErrorCategory?: ErrorCategory;
  explicitRequest?: boolean;
  useRemoteAI?: boolean;
}

interface AppContextValue {
  hydrated: boolean;
  passages: Passage[];
  questions: Question[];
  attempts: AttemptRecord[];
  skills: SkillMasteryRecord[];
  lessonProgress: LessonProgressRecord[];
  testSessions: TestSessionRecord[];
  summary: SessionSummary;
  preferences: UserPreferences;
  aiSettings: AISettingsPersisted;
  recordAttempt: (input: RecordAttemptInput) => Promise<number>;
  completeLesson: (
    chapterId: string,
    lessonType: LessonType,
    scorePercent: number,
    xpBonus: number
  ) => Promise<void>;
  saveTestSession: (record: TestSessionRecord) => Promise<void>;
  saveGeneratedBatch: (passage: Passage, approvedQuestions: Question[]) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  updateAISettings: (next: AISettingsPersisted) => Promise<void>;
  intelligenceConfig: IntelligenceConfig;
  updateIntelligenceConfig: (patch: Partial<IntelligenceConfig>) => Promise<void>;
  experiments: ExperimentRecord[];
  saveExperiment: (record: ExperimentRecord) => Promise<void>;
  removeExperiment: (id: string) => Promise<void>;
  evidenceRecords: EvidenceRecord[];
  diagnosticGraph: LearnerDiagnosticGraph;
  lastDiagnosticTrigger: DiagnosticTriggerResult | null;
  latestDiagnosticCycle: OrchestrationCycleResult | null;
  runAdaptiveDiagnosis: (input: RunAdaptiveDiagnosisInput) => Promise<OrchestrationCycleResult>;
  startTargetedIntervention: (input: {
    competencyId: string;
    plan: InterventionPlan;
    baselineContextDomain?: string;
  }) => Promise<InterventionRecord>;
  graphProposals: GraphProposal[];
  submitGraphProposal: (input: CreateProposalInput) => Promise<GraphProposal>;
  reviewGraphProposal: (
    id: string,
    targetStatus: ProposalStatus,
    reason: string,
    reviewMeta?: { authority: ReviewAuthority; reviewerLabel: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  removeGraphProposal: (id: string) => Promise<void>;
  activeLearnerId: string;
  switchLearnerProfile: (learnerId: string) => Promise<void>;
  retentionSchedule: RetentionScheduleItem[];
  reconstructions: ReconstructionSubmission[];
  learnerGroupStates: LearnerGroupState[];
  hybridOverview: HybridLearningOverview;
  submitReconstruction: (input: {
    passage: Passage;
    aspect: ReconstructionAspect;
    responseText: string;
  }) => Promise<ReconstructionSubmission>;
  resetProgress: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function computeNextStreak(summary: SessionSummary): { streakDays: number; lastActiveDate: string } {
  const today = new Date().toISOString().slice(0, 10);
  if (!summary.lastActiveDate) {
    return { streakDays: 1, lastActiveDate: today };
  }
  if (summary.lastActiveDate === today) {
    return { streakDays: Math.max(1, summary.streakDays), lastActiveDate: today };
  }
  const prev = new Date(`${summary.lastActiveDate}T00:00:00.000Z`).getTime();
  const curr = new Date(`${today}T00:00:00.000Z`).getTime();
  const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
  return {
    streakDays: diffDays === 1 ? summary.streakDays + 1 : 1,
    lastActiveDate: today,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [passages, setPassages] = useState<Passage[]>(SEED_PASSAGES);
  const [questions, setQuestions] = useState<Question[]>(SEED_QUESTIONS);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [skills, setSkills] = useState<SkillMasteryRecord[]>([]);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord[]>([]);
  const [testSessions, setTestSessions] = useState<TestSessionRecord[]>([]);
  const [summary, setSummary] = useState<SessionSummary>(DEFAULT_SUMMARY);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [aiSettings, setAISettings] = useState<AISettingsPersisted>(DEFAULT_AI_SETTINGS);
  const [intelligenceConfig, setIntelligenceConfig] = useState<IntelligenceConfig>(
    DEFAULT_INTELLIGENCE_CONFIG
  );
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([]);
  const [evidenceRecords, setEvidenceRecords] = useState<EvidenceRecord[]>([]);
  const [diagnosticGraph, setDiagnosticGraph] = useState<LearnerDiagnosticGraph>(
    () => createEmptyLearnerDiagnosticGraph()
  );
  const [lastDiagnosticTrigger, setLastDiagnosticTrigger] =
    useState<DiagnosticTriggerResult | null>(null);
  const [latestDiagnosticCycle, setLatestDiagnosticCycle] =
    useState<OrchestrationCycleResult | null>(null);
  const [graphProposals, setGraphProposals] = useState<GraphProposal[]>([]);
  const [activeLearnerId, setActiveLearnerId] = useState<string>('default_learner');
  const [retentionSchedule, setRetentionSchedule] = useState<RetentionScheduleItem[]>([]);
  const [reconstructions, setReconstructions] = useState<ReconstructionSubmission[]>([]);
  const [learnerGroupStates, setLearnerGroupStates] = useState<LearnerGroupState[]>([]);

  useEffect(() => {
    let active = true;
    loadInitialSnapshot().then((snap) => {
      if (!active) return;
      setPassages(snap.passages);
      setQuestions(snap.questions);
      setAttempts(snap.attempts);
      setSkills(snap.skills);
      setLessonProgress(snap.lessonProgress);
      setTestSessions(snap.testSessions);
      setSummary(snap.summary);
      setPreferences(snap.preferences);
      setAISettings(snap.aiSettings);
      setIntelligenceConfig(snap.intelligenceConfig);
      setExperiments(snap.experiments);
      setGraphProposals(snap.graphProposals);
      setActiveLearnerId(snap.activeLearnerId);
      setRetentionSchedule(snap.retentionSchedule);
      setReconstructions(snap.reconstructions);
      setLearnerGroupStates(snap.learnerGroupStates);

      // V1.3 safe rehydration: preserve historical snapshots & interventions while
      // keeping derived estimates strictly consistent with deduplicated evidence records.
      const passageDomainMap = new Map(snap.passages.map((p) => [p.id, p.domainId]));
      const rehydrated = rehydrateLearnerDiagnosticGraph({
        persistedCompetencies: snap.learnerCompetencies,
        persistedHypotheses: snap.diagnosticHypotheses,
        storedEvidence: snap.evidenceRecords,
        interventions: snap.interventionHistory,
        legacyAttempts: snap.attempts,
        passageDomainMap,
      });

      setEvidenceRecords(rehydrated.evidenceRecords);
      setDiagnosticGraph(rehydrated.diagnosticGraph);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  const recordAttempt = useCallback(
    async (input: RecordAttemptInput): Promise<number> => {
      const now = new Date().toISOString();
      const priorAttemptCount = attempts.filter(
        (a) =>
          (a.learnerId ?? 'default_learner') === activeLearnerId &&
          a.questionId === input.question.id
      ).length;
      const attempt: AttemptRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        learnerId: activeLearnerId,
        groupId: input.groupId,
        activityId: `${input.lessonType}:${input.question.chapterId}`,
        passageVersion: 'seed-v1',
        questionId: input.question.id,
        passageId: input.question.passageId,
        chapterId: input.question.chapterId,
        skillId: input.question.skillId,
        lessonType: input.lessonType,
        questionType: input.question.type,
        difficulty: input.question.difficulty,
        userAnswer: input.userAnswer,
        correct: input.correct,
        score: input.score,
        usedHint: input.usedHint,
        assistanceUsed: input.usedHint,
        attemptNumber: priorAttemptCount + 1,
        responseTimeMs: Math.max(0, input.responseTimeMs),
        errorCategory: input.errorCategory,
        timestamp: now,
      };

      const xp = calculateExerciseXp(
        input.correct,
        input.score,
        input.question.difficulty,
        input.usedHint,
        input.lessonType === 'mastery_challenge'
      );

      const existingSkill = skills.find((s) => s.skillId === input.question.skillId);
      const updatedSkill = updateSkillMastery(existingSkill, attempt, input.question.skillLabel);
      const streak = computeNextStreak(summary);
      const nextSummary: SessionSummary = {
        ...summary,
        totalXp: summary.totalXp + xp,
        streakDays: summary.streakEnabled ? streak.streakDays : summary.streakDays,
        lastActiveDate: streak.lastActiveDate,
      };

      setAttempts((prev) => [...prev, attempt]);
      setSkills((prev) => {
        const idx = prev.findIndex((s) => s.skillId === updatedSkill.skillId);
        if (idx === -1) return [...prev, updatedSkill];
        const copy = [...prev];
        copy[idx] = updatedSkill;
        return copy;
      });
      setSummary(nextSummary);

      // Update isolated V1.3 Learner Diagnostic Graph safely (preserving history & deduplicating).
      const passageDomain =
        passages.find((p) => p.id === attempt.passageId)?.domainId ?? attempt.chapterId;
      const newEvidence = buildEvidenceFromAttempt(attempt, passageDomain, {
        evidenceSpan: input.question.evidenceQuote,
      });
      let nextGraph: LearnerDiagnosticGraph | null = null;
      if (newEvidence) {
        const nextEvidenceList = deduplicateEvidenceRecords([...evidenceRecords, newEvidence]);
        // Re-evaluate any recorded interventions for this competency using new post-intervention evidence.
        const updatedInterventions = diagnosticGraph.interventions.map((item) =>
          item.competencyId === newEvidence.competencyId
            ? evaluateInterventionEffectiveness(item, nextEvidenceList)
            : item
        );
        nextGraph = updateLearnerDiagnosticGraph(
          diagnosticGraph,
          nextEvidenceList,
          updatedInterventions
        );
        setEvidenceRecords(nextEvidenceList);
        setDiagnosticGraph(nextGraph);

        // Run inexpensive deterministic trigger screening (NO automatic AI call here!).
        const trigger = evaluateDiagnosticTrigger(
          nextEvidenceList,
          newEvidence.competencyId,
          nextGraph
        );
        setLastDiagnosticTrigger(trigger);
      }

      const nextAttempts = [...attempts, attempt];
      const existingRetention = retentionSchedule.find(
        (r) => r.id === `${activeLearnerId}:${attempt.skillId}`
      );
      const nextRetention = updateRetentionScheduleItem(existingRetention, {
        learnerId: activeLearnerId,
        skillId: attempt.skillId,
        skillLabel: input.question.skillLabel,
        chapterId: attempt.chapterId,
        groupId: input.groupId,
        score: attempt.score,
        correct: attempt.correct,
        usedHint: attempt.usedHint,
        practicedAt: new Date(now),
      });
      const nextRetentionList = [
        nextRetention,
        ...retentionSchedule.filter((r) => r.id !== nextRetention.id),
      ];
      setRetentionSchedule(nextRetentionList);

      const allGroups = buildAllStageQuestionGroups(STAGE_1_CHAPTERS, questions, passages);
      const matchingGroup =
        allGroups.find((g) => g.id === input.groupId) ??
        allGroups.find((g) => g.questionIds.includes(input.question.id));
      const nextGroupState = matchingGroup
        ? deriveLearnerGroupState(matchingGroup, nextAttempts, nextRetentionList, activeLearnerId)
        : undefined;
      if (nextGroupState) {
        setLearnerGroupStates((prev) => [
          nextGroupState,
          ...prev.filter((s) => s.key !== nextGroupState.key),
        ]);
      }

      try {
        await persistAttemptAndSkill(attempt, updatedSkill, nextSummary);
        await persistRetentionAndGroupState(nextRetention, nextGroupState);
        if (nextGraph) {
          await persistEvidenceAndDiagnostic(newEvidence, nextGraph);
        }
      } catch {
        // Keep in-memory state intact if storage quota/private mode prevents persistence.
      }

      return xp;
    },
    [
      activeLearnerId,
      attempts,
      diagnosticGraph,
      evidenceRecords,
      passages,
      questions,
      retentionSchedule,
      skills,
      summary,
    ]
  );

  const runAdaptiveDiagnosis = useCallback(
    async (input: RunAdaptiveDiagnosisInput): Promise<OrchestrationCycleResult> => {
      const targetCompId = input.competencyId;
      const compEvidence = evidenceRecords.filter((e) => e.competencyId === targetCompId);
      const trigger = evaluateDiagnosticTrigger(evidenceRecords, targetCompId, diagnosticGraph, {
        explicitRequest: input.explicitRequest,
      });

      const signals: AssessmentSignal[] = compEvidence.slice(-4).map((ev) => ({
        source: ev.source,
        score: ev.score,
        uncertaintySource: ev.uncertaintySource,
        uncertaintyValue: ev.uncertaintyScore,
        rubricVersion: ev.rubricVersion,
        modelVersion: ev.modelVersion,
      }));

      const degradedProviders: string[] = [];
      let explanation: DiagnosticExplanation | null = null;

      // 1. Optional competency-aware semantic retrieval using existing Embedding 2 + VectorStore
      let semanticHits: VectorSearchResult[] | null = null;
      let semanticFallbackReason: string | undefined;
      const latestErrId = compEvidence
        .slice()
        .reverse()
        .find((e) => Boolean(e.errorPatternId))?.errorPatternId;
      const queryText = buildCompetencyAwareRetrievalQuery(targetCompId, {
        errorPatternId: latestErrId,
        hypothesisSummary: diagnosticGraph.hypotheses.find((h) =>
          h.targetCompetencyIds.includes(targetCompId)
        )?.summary,
      });

      if (intelligenceConfig.embeddingEnabled) {
        try {
          const meta = await vectorStore.getIndexMetadata();
          if (meta && meta.documentCount > 0) {
            const embRes = await fetch('/api/intelligence/embed', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'query',
                text: queryText,
                taskFormat: 'search_query',
                dimensions: meta.dimensions,
              }),
            });
            const embData = (await embRes.json()) as { vector?: number[] };
            if (embRes.ok && Array.isArray(embData.vector)) {
              semanticHits = await vectorStore.search(embData.vector, queryText, {
                topK: 16,
                mode: 'hybrid',
                expectedModel: meta.model,
                expectedDimensions: meta.dimensions,
                filters: { kinds: ['question'] },
                hybridWeight: intelligenceConfig.hybridWeight,
              });
            } else {
              semanticFallbackReason = 'Embedding 2 tidak merespons — beralih ke metadata & kata kunci lokal.';
              degradedProviders.push('gemini-embedding-2');
            }
          } else {
            semanticFallbackReason = 'Indeks semantik belum dibuat — memakai filter metadata & kata kunci lokal.';
          }
        } catch {
          semanticFallbackReason = 'Gagal mengakses indeks vektor — memakai filter metadata & kata kunci lokal.';
          degradedProviders.push('vector-store');
        }
      } else {
        semanticFallbackReason = 'Embedding 2 nonaktif di Pengaturan.';
      }

      // 2. Selective AI escalation (ONLY when explicitly requested or trigger warrants ai_assisted)
      const shouldCallRemote =
        input.useRemoteAI !== false &&
        Boolean(input.question) &&
        (Boolean(input.explicitRequest) || trigger.recommendedDepth === 'ai_assisted');

      if (shouldCallRemote && input.question) {
        const passage = passages.find((p) => p.id === input.question!.passageId);
        const targetPara = passage?.paragraphs.find(
          (pr) => pr.label === input.question!.evidenceParagraph
        );
        const excerpt = targetPara
          ? `[${targetPara.label}] ${targetPara.text}`
          : passage?.paragraphs.slice(0, 2).map((pr) => `[${pr.label}] ${pr.text}`).join(' ') ?? '';

        try {
          const analyzeRes = await fetch('/api/diagnostic/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              competencyId: targetCompId,
              competencyLabel: input.question.skillLabel,
              questionPrompt: input.question.prompt,
              questionType: input.question.type,
              passageExcerpt: excerpt,
              learnerAnswer: input.learnerAnswer ?? '',
              correctAnswer:
                'correctAnswer' in input.question
                  ? String(input.question.correctAnswer)
                  : '',
              deterministicCorrect: input.deterministicCorrect,
              deterministicErrorCategory: input.deterministicErrorCategory,
              existingExplanation: input.question.explanationId,
              recentErrorHistory: compEvidence
                .filter((e) => e.errorPatternId)
                .slice(-4)
                .map((e) => e.errorPatternId!),
              candidateHypotheses: diagnosticGraph.hypotheses
                .filter((h) => h.targetCompetencyIds.includes(targetCompId))
                .slice(0, 3)
                .map((h) => h.summary),
              decisionEnabled: intelligenceConfig.decisionEnabled,
              llmEnabled: true,
            }),
          });
          if (analyzeRes.ok) {
            const data = (await analyzeRes.json()) as {
              signals?: AssessmentSignal[];
              explanation?: DiagnosticExplanation | null;
              degradedProviders?: string[];
            };
            if (Array.isArray(data.signals)) {
              signals.push(...data.signals);
            }
            if (data.explanation) {
              explanation = data.explanation;
            }
            if (Array.isArray(data.degradedProviders)) {
              degradedProviders.push(...data.degradedProviders);
            }
          } else {
            degradedProviders.push('diagnostic-api');
          }
        } catch {
          degradedProviders.push('diagnostic-api');
        }
      }

      const attemptedPassageDomain = input.question
        ? passages.find((p) => p.id === input.question!.passageId)?.domainId
        : undefined;

      const cycle = runDiagnosticCycle({
        targetCompetencyId: targetCompId,
        currentDiagnosticGraph: diagnosticGraph,
        allEvidence: evidenceRecords,
        signals,
        availableQuestions: questions,
        availablePassages: passages,
        attemptedQuestionIds: attempts.map((a) => a.questionId),
        domainId: attemptedPassageDomain,
        executionMode: 'live_learner_activity',
        explicitTrigger: input.explicitRequest,
        semanticHits,
        semanticFallbackReason,
        diagnosticExplanation: explanation,
        degradedProviders: [...new Set(degradedProviders)],
      });

      setDiagnosticGraph(cycle.diagnosticGraph);
      setLatestDiagnosticCycle(cycle);
      if (cycle.trigger) {
        setLastDiagnosticTrigger(cycle.trigger);
      }

      try {
        await persistEvidenceAndDiagnostic(null, cycle.diagnosticGraph);
      } catch {
        // Keep state in memory safely
      }

      return cycle;
    },
    [
      attempts,
      diagnosticGraph,
      evidenceRecords,
      intelligenceConfig.decisionEnabled,
      intelligenceConfig.embeddingEnabled,
      intelligenceConfig.hybridWeight,
      passages,
      questions,
    ]
  );

  const startTargetedIntervention = useCallback(
    async (input: {
      competencyId: string;
      plan: InterventionPlan;
      baselineContextDomain?: string;
    }): Promise<InterventionRecord> => {
      const state = diagnosticGraph.competencyStates[input.competencyId];
      const preEvidenceIds = evidenceRecords
        .filter((e) => e.competencyId === input.competencyId)
        .map((e) => e.id);
      const record: InterventionRecord = {
        id: `intrec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        competencyId: input.competencyId,
        interventionEntityId: input.plan.interventionEntityId,
        strategy: input.plan.strategyLabel,
        source:
          input.plan.resourceAction === 'use_existing_library'
            ? 'existing_library'
            : 'generated_validated',
        resourceIds: input.plan.recommendedQuestionIds,
        hypothesisId: input.plan.hypothesisId,
        baselineContextDomain:
          input.baselineContextDomain ??
          state?.distinctContexts[state.distinctContexts.length - 1],
        preEvidenceIds,
        postEvidenceIds: [],
        startedAt: new Date().toISOString(),
        beforeEstimate: state?.estimate ?? null,
        outcome: 'pending',
        notes: input.plan.selectionReason,
      };

      const nextInterventions = [record, ...diagnosticGraph.interventions];
      const nextGraph = updateLearnerDiagnosticGraph(
        diagnosticGraph,
        evidenceRecords,
        nextInterventions
      );
      setDiagnosticGraph(nextGraph);

      try {
        await persistEvidenceAndDiagnostic(null, nextGraph);
      } catch {
        // Preserve in-memory record gracefully
      }
      return record;
    },
    [diagnosticGraph, evidenceRecords]
  );

  const completeLesson = useCallback(
    async (
      chapterId: string,
      lessonType: LessonType,
      scorePercent: number,
      xpBonus: number
    ) => {
      const key = `${chapterId}:${lessonType}`;
      const existing = lessonProgress.find((lp) => lp.key === key);
      const now = new Date().toISOString();
      const record: LessonProgressRecord = {
        key,
        chapterId,
        lessonType,
        completedAt: now,
        bestScore: Math.max(existing?.bestScore ?? 0, scorePercent),
        attempts: (existing?.attempts ?? 0) + 1,
        xpEarned: (existing?.xpEarned ?? 0) + xpBonus,
      };

      const streak = computeNextStreak(summary);
      const nextSummary: SessionSummary = {
        ...summary,
        totalXp: summary.totalXp + xpBonus,
        sessionsCompleted: summary.sessionsCompleted + 1,
        streakDays: summary.streakEnabled ? streak.streakDays : summary.streakDays,
        lastActiveDate: streak.lastActiveDate,
      };

      setLessonProgress((prev) => {
        const idx = prev.findIndex((p) => p.key === key);
        if (idx === -1) return [...prev, record];
        const copy = [...prev];
        copy[idx] = record;
        return copy;
      });
      setSummary(nextSummary);

      try {
        await persistLessonProgress(record, nextSummary);
      } catch {
        // Ignore storage write error gracefully.
      }
    },
    [lessonProgress, summary]
  );

  const saveTestSession = useCallback(
    async (record: TestSessionRecord) => {
      const xpBonus = Math.max(20, Math.round(record.score * 4));
      const nextSummary: SessionSummary = {
        ...summary,
        totalXp: summary.totalXp + xpBonus,
        sessionsCompleted: summary.sessionsCompleted + 1,
      };
      setTestSessions((prev) => [record, ...prev]);
      setSummary(nextSummary);
      try {
        await persistTestSession(record, nextSummary);
      } catch {
        // Ignore storage error gracefully.
      }
    },
    [summary]
  );

  const saveGeneratedBatch = useCallback(
    async (passage: Passage, approvedQuestions: Question[]) => {
      setPassages((prev) => [passage, ...prev.filter((p) => p.id !== passage.id)]);
      setQuestions((prev) => {
        const existingIds = new Set(approvedQuestions.map((q) => q.id));
        return [...approvedQuestions, ...prev.filter((q) => !existingIds.has(q.id))];
      });
      try {
        await persistGeneratedContent(passage, approvedQuestions);
      } catch {
        // Ignore storage error gracefully.
      }
    },
    []
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = { ...preferences, ...patch };
      setPreferences(next);
      if (typeof patch.streakEnabled === 'boolean') {
        setSummary((prev) => ({ ...prev, streakEnabled: patch.streakEnabled! }));
      }
      try {
        await persistPreferences(next);
      } catch {
        // Ignore storage error gracefully.
      }
    },
    [preferences]
  );

  const updateAISettings = useCallback(async (next: AISettingsPersisted) => {
    setAISettings(next);
    try {
      const toPersist: AISettingsPersisted =
        next.rememberApiKeys === false ? { ...next, clientApiKeys: {} } : next;
      await persistAISettings(toPersist);
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const updateIntelligenceConfig = useCallback(
    async (patch: Partial<IntelligenceConfig>) => {
      const next = { ...intelligenceConfig, ...patch };
      setIntelligenceConfig(next);
      try {
        await persistIntelligenceConfig(next);
      } catch {
        // Ignore storage error gracefully.
      }
    },
    [intelligenceConfig]
  );

  const saveExperiment = useCallback(async (record: ExperimentRecord) => {
    setExperiments((prev) => [record, ...prev.filter((e) => e.id !== record.id)]);
    try {
      await persistExperimentRecord(record);
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const removeExperiment = useCallback(async (id: string) => {
    setExperiments((prev) => prev.filter((e) => e.id !== id));
    try {
      await deleteExperimentRecord(id);
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const submitGraphProposal = useCallback(
    async (input: CreateProposalInput) => {
      const proposal = createGraphProposal(input, evidenceRecords);
      setGraphProposals((prev) => [proposal, ...prev]);
      try {
        await persistGraphProposal(proposal);
      } catch {
        // Keep in-memory proposal state if storage unavailable.
      }
      return proposal;
    },
    [evidenceRecords]
  );

  const reviewGraphProposal = useCallback(
    async (
      id: string,
      targetStatus: ProposalStatus,
      reason: string,
      reviewMeta?: { authority: ReviewAuthority; reviewerLabel: string }
    ) => {
      const target = graphProposals.find((p) => p.id === id);
      if (!target) {
        return { ok: false, error: 'Proposal tidak ditemukan.' };
      }
      const res = transitionProposalStatus(
        target,
        targetStatus,
        reason,
        evidenceRecords,
        reviewMeta
      );
      if (!res.ok) {
        return { ok: false, error: res.error };
      }
      setGraphProposals((prev) => prev.map((p) => (p.id === id ? res.proposal : p)));
      try {
        await persistGraphProposal(res.proposal);
      } catch {
        // Ignore storage error gracefully.
      }
      return { ok: true };
    },
    [evidenceRecords, graphProposals]
  );

  const removeGraphProposal = useCallback(async (id: string) => {
    setGraphProposals((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteGraphProposal(id);
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const switchLearnerProfile = useCallback(async (learnerId: string) => {
    const clean = learnerId.trim() || 'default_learner';
    setActiveLearnerId(clean);
    try {
      await persistActiveLearnerId(clean);
    } catch {
      // Preserve in-memory profile gracefully
    }
  }, []);

  const submitReconstruction = useCallback(
    async (input: {
      passage: Passage;
      aspect: ReconstructionAspect;
      responseText: string;
    }): Promise<ReconstructionSubmission> => {
      const passageQuestions = questions.filter(
        (q) => q.validationStatus === 'approved' && q.passageId === input.passage.id
      );
      const prompt = buildReconstructionPrompt(input.passage, passageQuestions, input.aspect);
      let rubric = evaluateReconstructionDeterministic(prompt, input.passage, input.responseText);

      // Optional AI semantic evaluation grounded in passage (graceful fallback if unavailable)
      const providerPref = aiSettings.routing.learning_assistant?.provider ?? aiSettings.defaultProvider;
      const modelPref = aiSettings.routing.learning_assistant?.model ?? 'auto';
      const apiKeyHeader = formatApiKeyHeader(aiSettings.clientApiKeys?.[providerPref]);
      try {
        const res = await fetch('/api/learning/reconstruct', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKeyHeader ? { 'x-rhetora-api-key': apiKeyHeader } : {}),
          },
          body: JSON.stringify({
            passageTitle: input.passage.title,
            passageText: input.passage.paragraphs.map((p) => `[${p.label}] ${p.text}`).join('\n\n'),
            aspect: input.aspect,
            expectedAnchors: prompt.expectedAnchors,
            learnerResponse: input.responseText,
            preferredProvider: providerPref,
            preferredModel: modelPref,
            customBaseUrl: aiSettings.customBaseUrl,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            ok?: boolean;
            rubric?: ReconstructionSubmission['rubric'];
          };
          if (data.ok && data.rubric) {
            rubric = data.rubric;
          }
        }
      } catch {
        // Keep deterministic passage-grounded rubric seamlessly
      }

      const submission: ReconstructionSubmission = {
        id: `recon-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        learnerId: activeLearnerId,
        passageId: input.passage.id,
        passageTitle: input.passage.title,
        chapterId: prompt.chapterId,
        aspect: input.aspect,
        responseText: input.responseText.trim(),
        rubric,
        createdAt: new Date().toISOString(),
      };

      setReconstructions((prev) => [submission, ...prev]);
      try {
        await persistReconstructionSubmission(submission);
      } catch {
        // Preserve state cleanly in memory
      }
      return submission;
    },
    [activeLearnerId, aiSettings, questions]
  );

  const hybridOverview = React.useMemo(
    () =>
      buildHybridLearningOverview({
        learnerId: activeLearnerId,
        stage: 1,
        chapters: STAGE_1_CHAPTERS,
        passages,
        questions,
        attempts,
        skills,
        retentionSchedule,
        reconstructions,
      }),
    [activeLearnerId, attempts, passages, questions, reconstructions, retentionSchedule, skills]
  );

  const resetProgress = useCallback(async () => {
    setAttempts([]);
    setSkills([]);
    setLessonProgress([]);
    setTestSessions([]);
    setEvidenceRecords([]);
    setRetentionSchedule([]);
    setReconstructions([]);
    setLearnerGroupStates([]);
    setLastDiagnosticTrigger(null);
    setLatestDiagnosticCycle(null);
    setDiagnosticGraph(createEmptyLearnerDiagnosticGraph());
    setSummary(DEFAULT_SUMMARY);
    try {
      await resetUserProgress();
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const contextValue = React.useMemo<AppContextValue>(
    () => ({
      hydrated,
      passages,
      questions,
      attempts,
      skills,
      lessonProgress,
      testSessions,
      summary,
      preferences,
      aiSettings,
      recordAttempt,
      completeLesson,
      saveTestSession,
      saveGeneratedBatch,
      updatePreferences,
      updateAISettings,
      intelligenceConfig,
      updateIntelligenceConfig,
      experiments,
      saveExperiment,
      removeExperiment,
      evidenceRecords,
      diagnosticGraph,
      lastDiagnosticTrigger,
      latestDiagnosticCycle,
      runAdaptiveDiagnosis,
      startTargetedIntervention,
      graphProposals,
      submitGraphProposal,
      reviewGraphProposal,
      removeGraphProposal,
      activeLearnerId,
      switchLearnerProfile,
      retentionSchedule,
      reconstructions,
      learnerGroupStates,
      hybridOverview,
      submitReconstruction,
      resetProgress,
    }),
    [
      activeLearnerId,
      aiSettings,
      attempts,
      completeLesson,
      diagnosticGraph,
      evidenceRecords,
      experiments,
      graphProposals,
      hybridOverview,
      hydrated,
      intelligenceConfig,
      lastDiagnosticTrigger,
      latestDiagnosticCycle,
      learnerGroupStates,
      lessonProgress,
      passages,
      preferences,
      questions,
      reconstructions,
      recordAttempt,
      removeExperiment,
      removeGraphProposal,
      resetProgress,
      retentionSchedule,
      reviewGraphProposal,
      runAdaptiveDiagnosis,
      saveExperiment,
      saveGeneratedBatch,
      saveTestSession,
      skills,
      startTargetedIntervention,
      submitGraphProposal,
      submitReconstruction,
      summary,
      switchLearnerProfile,
      testSessions,
      updateAISettings,
      updateIntelligenceConfig,
      updatePreferences,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useRhetora() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useRhetora must be used inside AppProvider.');
  }
  return ctx;
}
