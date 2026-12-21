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
  SessionProviderCredentials,
  SessionSummary,
  SkillMasteryRecord,
  TestSessionRecord,
  UserPreferences,
  UserResponse,
} from '@/lib/rhetora/types';
import type { ExperimentRecord, IntelligenceConfig } from '@/lib/intelligence/types';
import type {
  EvidenceRecord,
  GraphProposal,
  LearnerDiagnosticGraph,
  ProposalStatus,
} from '@/lib/graph/types';
import {
  buildEvidenceFromAttempt,
  createEmptyLearnerDiagnosticGraph,
  createGraphProposal,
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
  persistAttemptAndSkill,
  persistEvidenceAndDiagnostic,
  persistExperimentRecord,
  persistGeneratedContent,
  persistGraphProposal,
  persistIntelligenceConfig,
  persistLessonProgress,
  persistPreferences,
  persistTestSession,
  resetUserProgress,
} from '@/lib/rhetora/storage';
import { calculateExerciseXp, updateSkillMastery } from '@/lib/rhetora/adaptive';
import { SEED_PASSAGES, SEED_QUESTIONS } from '@/lib/rhetora/seed';

interface RecordAttemptInput {
  question: Question;
  lessonType: LessonType | 'practice_review' | 'timed_test';
  userAnswer: UserResponse;
  correct: boolean;
  score: number;
  usedHint: boolean;
  responseTimeMs: number;
  errorCategory?: ErrorCategory;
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
  sessionCredentials: SessionProviderCredentials;
  setSessionCredential: (provider: keyof SessionProviderCredentials, value: string) => void;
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
  graphProposals: GraphProposal[];
  submitGraphProposal: (input: CreateProposalInput) => Promise<GraphProposal>;
  reviewGraphProposal: (
    id: string,
    targetStatus: ProposalStatus,
    reason: string
  ) => Promise<{ ok: boolean; error?: string }>;
  removeGraphProposal: (id: string) => Promise<void>;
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
  const [graphProposals, setGraphProposals] = useState<GraphProposal[]>([]);
  // Session-only in React memory — NEVER written to localStorage or IndexedDB.
  const [sessionCredentials, setSessionCredentials] = useState<SessionProviderCredentials>({});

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

      // Reconstruct or backfill isolated Learner Diagnostic Graph deterministically
      // from stored evidence (or legacy V1.0/V1.1 attempts on first v3 upgrade).
      let resolvedEvidence = snap.evidenceRecords;
      if (resolvedEvidence.length === 0 && snap.attempts.length > 0) {
        const passageDomainMap = new Map(snap.passages.map((p) => [p.id, p.domainId]));
        resolvedEvidence = snap.attempts
          .map((att) =>
            buildEvidenceFromAttempt(att, passageDomainMap.get(att.passageId) ?? att.chapterId)
          )
          .filter((e): e is EvidenceRecord => Boolean(e));
      }
      setEvidenceRecords(resolvedEvidence);
      setDiagnosticGraph(
        updateLearnerDiagnosticGraph(
          createEmptyLearnerDiagnosticGraph(),
          resolvedEvidence,
          snap.interventionHistory
        )
      );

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

  const setSessionCredential = useCallback(
    (provider: keyof SessionProviderCredentials, value: string) => {
      setSessionCredentials((prev) => ({ ...prev, [provider]: value }));
    },
    []
  );

  const recordAttempt = useCallback(
    async (input: RecordAttemptInput): Promise<number> => {
      const now = new Date().toISOString();
      const attempt: AttemptRecord = {
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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

      // Update isolated V1.2 Learner Diagnostic Graph safely (never mutates canonical ontology).
      const passageDomain =
        passages.find((p) => p.id === attempt.passageId)?.domainId ?? attempt.chapterId;
      const newEvidence = buildEvidenceFromAttempt(attempt, passageDomain);
      let nextGraph: LearnerDiagnosticGraph | null = null;
      if (newEvidence) {
        const nextEvidenceList = [...evidenceRecords, newEvidence];
        nextGraph = updateLearnerDiagnosticGraph(diagnosticGraph, nextEvidenceList);
        setEvidenceRecords(nextEvidenceList);
        setDiagnosticGraph(nextGraph);
      }

      try {
        await persistAttemptAndSkill(attempt, updatedSkill, nextSummary);
        if (nextGraph) {
          await persistEvidenceAndDiagnostic(newEvidence, nextGraph);
        }
      } catch {
        // Keep in-memory state intact if storage quota/private mode prevents persistence.
      }

      return xp;
    },
    [diagnosticGraph, evidenceRecords, passages, skills, summary]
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
      await persistAISettings(next);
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

  const submitGraphProposal = useCallback(async (input: CreateProposalInput) => {
    const proposal = createGraphProposal(input);
    setGraphProposals((prev) => [proposal, ...prev]);
    try {
      await persistGraphProposal(proposal);
    } catch {
      // Keep in-memory proposal state if storage unavailable.
    }
    return proposal;
  }, []);

  const reviewGraphProposal = useCallback(
    async (id: string, targetStatus: ProposalStatus, reason: string) => {
      const target = graphProposals.find((p) => p.id === id);
      if (!target) {
        return { ok: false, error: 'Proposal tidak ditemukan.' };
      }
      const res = transitionProposalStatus(target, targetStatus, reason);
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
    [graphProposals]
  );

  const removeGraphProposal = useCallback(async (id: string) => {
    setGraphProposals((prev) => prev.filter((p) => p.id !== id));
    try {
      await deleteGraphProposal(id);
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  const resetProgress = useCallback(async () => {
    setAttempts([]);
    setSkills([]);
    setLessonProgress([]);
    setTestSessions([]);
    setEvidenceRecords([]);
    setDiagnosticGraph(createEmptyLearnerDiagnosticGraph());
    setSummary(DEFAULT_SUMMARY);
    try {
      await resetUserProgress();
    } catch {
      // Ignore storage error gracefully.
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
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
        sessionCredentials,
        setSessionCredential,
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
        graphProposals,
        submitGraphProposal,
        reviewGraphProposal,
        removeGraphProposal,
        resetProgress,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useRhetora() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useRhetora must be used inside AppProvider.');
  }
  return ctx;
}
