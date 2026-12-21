'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  EXERCISE_TYPE_LABELS,
  getChapterById,
  LESSON_META,
} from '@/lib/rhetora/curriculum';
import { buildLessonSession } from '@/lib/rhetora/lesson-builder';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { PassagePane } from '@/components/PassagePane';
import { ExerciseRenderer, isResponseReady } from '@/components/exercises/ExerciseRenderer';
import type { EvaluationResult, LessonType, UserResponse } from '@/lib/rhetora/types';

export function LessonPlayerView({
  chapterId,
  lessonType,
}: {
  chapterId: string;
  lessonType: LessonType;
}) {
  const {
    passages,
    questions,
    preferences,
    updatePreferences,
    recordAttempt,
    completeLesson,
  } = useRhetora();

  const chapter = getChapterById(chapterId);
  const meta = LESSON_META[lessonType] ?? LESSON_META.guided_practice;

  const session = useMemo(
    () => buildLessonSession(chapterId, lessonType, passages, questions),
    [chapterId, lessonType, passages, questions]
  );

  // Discover lessons show brief concept cards first before jumping into exercises.
  const [phase, setPhase] = useState<'concept' | 'exercise' | 'summary'>(
    lessonType === 'discover' && chapter?.discoverCards.length ? 'concept' : 'exercise'
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState<UserResponse | undefined>(undefined);
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<EvaluationResult | null>(null);
  const [results, setResults] = useState<
    Array<{ questionId: string; correct: boolean; score: number; xp: number }>
  >([]);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  const currentQuestion = session.questions[currentIndex];
  const currentPassage = currentQuestion
    ? session.passageById[currentQuestion.passageId]
    : undefined;

  if (!chapter) {
    return (
      <div className="max-w-xl mx-auto py-20 px-6 text-center">
        <h1 className="font-display text-2xl font-semibold mb-2">Chapter tidak ditemukan</h1>
        <p className="text-sm text-[var(--ink-secondary)] mb-6">
          Kembali ke jalur belajar untuk memilih salah satu dari 8 chapter Stage I.
        </p>
        <Link
          href="/path"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] text-white dark:text-slate-950 text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Jalur Belajar</span>
        </Link>
      </div>
    );
  }

  const handleSubmit = async () => {
    if (!currentQuestion || feedback) return;
    if (!isResponseReady(currentQuestion, draftAnswer)) return;

    const evaluated = evaluateAnswer(currentQuestion, draftAnswer!);
    const elapsed = Date.now() - startedAtRef.current;
    setFeedback(evaluated);

    const xpEarned = await recordAttempt({
      question: currentQuestion,
      lessonType,
      userAnswer: draftAnswer!,
      correct: evaluated.correct,
      score: evaluated.score,
      usedHint: showHint,
      responseTimeMs: elapsed,
      errorCategory: evaluated.errorCategory,
    });

    setResults((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        correct: evaluated.correct,
        score: evaluated.score,
        xp: xpEarned,
      },
    ]);
  };

  const handleNext = async () => {
    if (currentIndex + 1 < session.questions.length) {
      setCurrentIndex((i) => i + 1);
      setDraftAnswer(undefined);
      setShowHint(false);
      setFeedback(null);
      startedAtRef.current = Date.now();
    } else {
      const avgScore =
        results.length > 0
          ? Math.round(
              (results.reduce((sum, r) => sum + r.score, 0) / results.length) * 100
            )
          : 0;
      await completeLesson(chapterId, lessonType, avgScore, session.xpBonus);
      setPhase('summary');
    }
  };

  const handleRestart = () => {
    setPhase(lessonType === 'discover' ? 'concept' : 'exercise');
    setCurrentIndex(0);
    setDraftAnswer(undefined);
    setShowHint(false);
    setFeedback(null);
    setResults([]);
    startedAtRef.current = Date.now();
  };

  const progressPct =
    phase === 'summary'
      ? 100
      : session.questions.length > 0
        ? Math.round(((currentIndex + (feedback ? 1 : 0)) / session.questions.length) * 100)
        : 0;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col">
      {/* Slim Focus Header */}
      <header className="sticky top-0 z-20 bg-[var(--surface)] border-b border-[var(--border)] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/path"
            aria-label="Kembali ke Jalur Belajar"
            className="p-1.5 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ink)] truncate">
              Ch. {String(chapter.number).padStart(2, '0')} · {chapter.title}
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              {meta.title} · {phase === 'concept' ? 'Konsep Inti' : `${Math.min(currentIndex + 1, session.questions.length)}/${session.questions.length}`}
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-3 w-52 shrink-0">
          <div className="flex-1 h-2 bg-[var(--surface-muted)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="font-mono-num text-xs text-[var(--ink-muted)] w-9 text-right">
            {progressPct}%
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 lg:py-8">
        {phase === 'concept' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-3xl mx-auto flex flex-col gap-6"
          >
            <div>
              <p className="text-xs font-medium text-[var(--accent)] mb-1">
                Discover · Pengantar Konsep
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--ink)]">
                {chapter.title}
              </h1>
              <p className="text-sm text-[var(--ink-secondary)] mt-2 leading-relaxed">
                {chapter.descriptionId}
              </p>
            </div>

            <div className="flex flex-col gap-4">
              {chapter.discoverCards.map((card, i) => (
                <article
                  key={i}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>Konsep 0{i + 1}</span>
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                    {card.title}
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                    {card.summary}
                  </p>
                  <blockquote className="passage-prose text-sm sm:text-[15px] bg-[var(--surface-muted)] rounded-lg p-4 text-[var(--ink)] whitespace-pre-line">
                    {card.exampleText}
                  </blockquote>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink)]">Anotasi:</strong> {card.annotation}
                  </p>
                  <p className="text-xs text-[var(--accent)] flex items-start gap-2">
                    <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{card.tip}</span>
                  </p>
                </article>
              ))}
            </div>

            <div className="flex items-center justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  startedAtRef.current = Date.now();
                  setPhase('exercise');
                }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold transition-colors"
              >
                <span>Mulai {session.questions.length} Latihan Pengenalan</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'exercise' && currentQuestion && currentPassage && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Reading Passage */}
            <div className="lg:col-span-6 xl:col-span-7 lg:sticky lg:top-20">
              <PassagePane
                passage={currentPassage}
                fontSize={preferences.passageFontSize}
                onFontSizeChange={(next) => void updatePreferences({ passageFontSize: next })}
                highlightParagraph={feedback ? currentQuestion.evidenceParagraph : null}
                highlightQuote={feedback ? currentQuestion.evidenceQuote : null}
                selectableParagraphs={currentQuestion.type === 'evidence_identification'}
                selectedParagraph={
                  currentQuestion.type === 'evidence_identification' &&
                  typeof draftAnswer === 'string'
                    ? draftAnswer
                    : null
                }
                onSelectParagraph={(label) => setDraftAnswer(label)}
                submitted={Boolean(feedback)}
              />
            </div>

            {/* Right: Question Controls */}
            <div className="lg:col-span-6 xl:col-span-5 flex flex-col gap-4">
              <AnimatePresence mode="wait">
                <motion.section
                  key={currentQuestion.id}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.18 }}
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 sm:p-6 flex flex-col gap-5"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] border-b border-[var(--border)] pb-3">
                    <span className="font-medium text-[var(--accent)]">
                      {EXERCISE_TYPE_LABELS[currentQuestion.type]}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{currentQuestion.skillLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{currentQuestion.cefrTarget}</span>
                  </div>

                  <h1 className="text-base sm:text-[17px] font-semibold text-[var(--ink)] leading-relaxed">
                    {currentQuestion.prompt}
                  </h1>

                  <ExerciseRenderer
                    question={currentQuestion}
                    passage={currentPassage}
                    value={draftAnswer}
                    onChange={setDraftAnswer}
                    disabled={Boolean(feedback)}
                    revealCorrect={Boolean(feedback)}
                  />

                  {/* Hint */}
                  {session.allowHints && !feedback && (
                    <div>
                      {showHint ? (
                        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 p-3.5 text-xs text-[var(--ink)] leading-relaxed">
                          <span className="font-semibold">Petunjuk: </span>
                          {currentQuestion.hintId}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowHint(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
                        >
                          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tampilkan petunjuk strategi</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Feedback Block */}
                  {feedback && (
                    <div
                      role="status"
                      className={`rounded-lg border p-4 flex flex-col gap-2 ${
                        feedback.correct
                          ? 'border-emerald-600/60 bg-emerald-50/70 dark:bg-emerald-950/25'
                          : 'border-rose-600/60 bg-rose-50/70 dark:bg-rose-950/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                        {feedback.correct ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                        )}
                        <span>{feedback.feedbackTitleId}</span>
                      </div>
                      {!feedback.correct && (
                        <p className="text-xs text-[var(--ink)]">
                          <strong>Jawaban yang diharapkan:</strong> {feedback.expectedDisplay}
                        </p>
                      )}
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {feedback.feedbackDetailId}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)] border-t border-[var(--border)] pt-2 mt-1">
                        Bukti disorot di <strong>Paragraf {currentQuestion.evidenceParagraph}</strong>: “{currentQuestion.evidenceQuote}”
                      </p>
                    </div>
                  )}

                  {/* Primary Action */}
                  <div className="flex items-center justify-end gap-3 pt-1">
                    {!feedback ? (
                      <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={!isResponseReady(currentQuestion, draftAnswer)}
                        className="px-6 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        Periksa Jawaban
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleNext()}
                        className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[var(--ink)] hover:opacity-90 text-[var(--surface)] text-sm font-semibold transition-opacity"
                      >
                        <span>
                          {currentIndex + 1 < session.questions.length
                            ? 'Soal Berikutnya'
                            : 'Lihat Ringkasan Sesi'}
                        </span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </motion.section>
              </AnimatePresence>
            </div>
          </div>
        )}

        {phase === 'summary' && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-xl mx-auto bg-[var(--surface)] border border-[var(--border)] rounded-xl p-7 sm:p-8 flex flex-col gap-6"
          >
            <div>
              <p className="text-xs font-medium text-[var(--accent)] mb-1">
                Sesi Selesai · {meta.title}
              </p>
              <h1 className="font-display text-3xl font-semibold text-[var(--ink)]">
                Kerja tajam pada Ch. {String(chapter.number).padStart(2, '0')}.
              </h1>
              <p className="text-sm text-[var(--ink-secondary)] mt-2">
                {chapter.title} telah direkam ke progres lokal dan model penguasaan keterampilan Anda.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 border-y border-[var(--border)] py-5">
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Akurasi</p>
                <p className="font-mono-num text-2xl font-semibold text-[var(--ink)] mt-0.5">
                  {results.length > 0
                    ? Math.round(
                        (results.reduce((s, r) => s + r.score, 0) / results.length) * 100
                      )
                    : 0}
                  %
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Tepat</p>
                <p className="font-mono-num text-2xl font-semibold text-[var(--ink)] mt-0.5">
                  {results.filter((r) => r.correct).length}/{results.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--ink-muted)]">Reading XP</p>
                <p className="font-mono-num text-2xl font-semibold text-[var(--accent)] mt-0.5">
                  +{results.reduce((s, r) => s + r.xp, 0) + session.xpBonus}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <Link
                href="/path"
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold"
              >
                <span>Kembali ke Jalur Belajar</span>
              </Link>
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--border)] text-sm font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Ulangi</span>
              </button>
            </div>
          </motion.section>
        )}
      </main>
    </div>
  );
}
