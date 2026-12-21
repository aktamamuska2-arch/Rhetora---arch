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
import {
  DEFAULT_AI_SETTINGS,
  DEFAULT_PREFERENCES,
  DEFAULT_SUMMARY,
  loadInitialSnapshot,
  persistAISettings,
  persistAttemptAndSkill,
  persistGeneratedContent,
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

      try {
        await persistAttemptAndSkill(attempt, updatedSkill, nextSummary);
      } catch {
        // Keep in-memory state intact if storage quota/private mode prevents persistence.
      }

      return xp;
    },
    [skills, summary]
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

  const resetProgress = useCallback(async () => {
    setAttempts([]);
    setSkills([]);
    setLessonProgress([]);
    setTestSessions([]);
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
