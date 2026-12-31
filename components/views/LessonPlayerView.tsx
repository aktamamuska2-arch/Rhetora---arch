'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  HelpCircle,
  Layers,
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
import {
  buildIntensiveAnnotationGuide,
  evaluateStructuredAttempt,
} from '@/lib/learning';
import { PassagePane } from '@/components/PassagePane';
import {
  ExerciseRenderer,
  isMultipleChoiceQuestion,
  isResponseReady,
} from '@/components/exercises/ExerciseRenderer';
import type { EvaluationResult, LessonType, UserResponse } from '@/lib/rhetora/types';
import type { StructuredAssessmentCriteria } from '@/lib/learning/types';

export function LessonPlayerView({
  chapterId,
  lessonType,
  preferredGroupId,
  preferredPassageId,
}: {
  chapterId: string;
  lessonType: LessonType;
  preferredGroupId?: string;
  preferredPassageId?: string;
}) {
  const {
    passages,
    questions,
    attempts,
    retentionSchedule,
    activeLearnerId,
    preferences,
    updatePreferences,
    recordAttempt,
    completeLesson,
  } = useRhetora();

  const chapter = getChapterById(chapterId);
  const meta = LESSON_META[lessonType] ?? LESSON_META.guided_practice;

  const session = useMemo(
    () =>
      buildLessonSession(chapterId, lessonType, passages, questions, preferredPassageId, {
        attempts,
        retentionSchedule,
        learnerId: activeLearnerId,
        preferredGroupId,
      }),
    [
      activeLearnerId,
      attempts,
      chapterId,
      lessonType,
      passages,
      preferredGroupId,
      preferredPassageId,
      questions,
      retentionSchedule,
    ]
  );

  const [phase, setPhase] = useState<'concept' | 'exercise' | 'summary'>(
    lessonType === 'discover' && !preferredGroupId && chapter?.discoverCards.length
      ? 'concept'
      : 'exercise'
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState<UserResponse | undefined>(undefined);
  const [showHint, setShowHint] = useState(false);
  const [showIntensiveGuide, setShowIntensiveGuide] = useState(false);
  const [feedback, setFeedback] = useState<{
    evalRes: EvaluationResult;
    criteria: StructuredAssessmentCriteria;
  } | null>(null);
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

  const activeGroupIndex = useMemo(() => {
    if (!currentQuestion) return 0;
    const idx = session.groups.findIndex((g) =>
      g.questions.some((q) => q.id === currentQuestion.id)
    );
    return idx === -1 ? 0 : idx;
  }, [currentQuestion, session.groups]);

  const activeGroup = session.groups[activeGroupIndex];

  const questionIndexInsideGroup = useMemo(() => {
    if (!currentQuestion || !activeGroup) return 1;
    const idx = activeGroup.questions.findIndex((q) => q.id === currentQuestion.id);
    return idx === -1 ? 1 : idx + 1;
  }, [activeGroup, currentQuestion]);

  const intensiveGuide = useMemo(
    () => (currentPassage ? buildIntensiveAnnotationGuide(currentPassage) : null),
    [currentPassage]
  );

  if (!chapter) {
    return (
      <div className="max-w-xl mx-auto py-20 px-6 text-center">
        <h1 className="font-display text-2xl font-bold mb-2">Chapter tidak ditemukan</h1>
        <p className="text-sm text-[var(--ink-secondary)] mb-6">
          Kembali ke jalur belajar untuk memilih salah satu dari 8 chapter Stage I.
        </p>
        <Link
          to="/path"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Jalur Belajar</span>
        </Link>
      </div>
    );
  }

  const isInstantMcq = currentQuestion ? isMultipleChoiceQuestion(currentQuestion) : false;

  const handleSubmit = async (answerOverride?: UserResponse) => {
    if (!currentQuestion || feedback) return;
    const responseToSubmit = answerOverride ?? draftAnswer;
    if (!isResponseReady(currentQuestion, responseToSubmit)) return;

    const { evaluation, criteria } = evaluateStructuredAttempt(
      currentQuestion,
      responseToSubmit!,
      showHint
    );
    const elapsed = Date.now() - startedAtRef.current;
    setFeedback({ evalRes: evaluation, criteria });

    const xpEarned = await recordAttempt({
      question: currentQuestion,
      lessonType,
      userAnswer: responseToSubmit!,
      correct: evaluation.correct,
      score: evaluation.score,
      usedHint: showHint,
      responseTimeMs: elapsed,
      errorCategory: evaluation.errorCategory,
      groupId: activeGroup?.definition.id,
    });

    setResults((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        correct: evaluation.correct,
        score: evaluation.score,
        xp: xpEarned,
      },
    ]);
  };

  const handleDraftChange = (next: UserResponse) => {
    if (feedback) return;
    setDraftAnswer(next);
    if (isInstantMcq) {
      void handleSubmit(next);
    }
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
    setPhase(lessonType === 'discover' && !preferredGroupId ? 'concept' : 'exercise');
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

  const firstPassageId = session.questions[0]?.passageId;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col">
      {/* Slim Focus Header */}
      <header className="sticky top-0 z-20 bg-[var(--surface)]/95 backdrop-blur-sm border-b border-[var(--border)] px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/path"
            aria-label="Kembali ke Jalur Belajar"
            className="p-2 rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[var(--ink)] truncate">
              Ch. {String(chapter.number).padStart(2, '0')} · {chapter.title}
            </p>
            <p className="text-xs text-[var(--ink-muted)] truncate">
              {meta.title}
              {' · '}
              {phase === 'concept'
                ? 'Konsep Inti'
                : `Soal ${Math.min(currentIndex + 1, session.questions.length)}/${session.questions.length}`}
            </p>
          </div>
        </div>

        {/* Segmented Progress Bar */}
        <div className="hidden sm:flex items-center gap-3 w-64 shrink-0">
          <div className="flex-1 flex items-center gap-1" aria-label={`Progres ${progressPct}%`}>
            {session.questions.map((q, idx) => {
              const done = idx < currentIndex || (idx === currentIndex && Boolean(feedback)) || phase === 'summary';
              const active = phase === 'exercise' && idx === currentIndex && !feedback;
              return (
                <span
                  key={q.id}
                  className={`h-2 flex-1 rounded-full transition-colors ${
                    done
                      ? 'bg-[var(--accent)]'
                      : active
                        ? 'bg-[var(--accent)]/40'
                        : 'bg-[var(--surface-muted)]'
                  }`}
                />
              );
            })}
          </div>
          <span className="font-mono-num text-xs font-bold text-[var(--accent)] w-9 text-right">
            {progressPct}%
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 lg:py-7">
        {phase === 'concept' && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-3xl mx-auto flex flex-col gap-6"
          >
            <div>
              <p className="text-xs font-semibold text-[var(--accent)] mb-1">
                Discover · Konsep Inti
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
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
                  className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)]">
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Konsep 0{i + 1}</span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                    {card.title}
                  </h2>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                    {card.summary}
                  </p>
                  <blockquote className="passage-prose text-sm sm:text-base bg-[var(--surface-muted)] rounded-xl p-4 text-[var(--ink)] whitespace-pre-line">
                    {card.exampleText}
                  </blockquote>
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                    <strong className="text-[var(--ink)]">Anotasi:</strong> {card.annotation}
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--accent)] font-medium flex items-start gap-2">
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
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-bold transition-colors"
              >
                <span>Mulai {session.questions.length} Latihan</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'exercise' && currentQuestion && currentPassage && (
          <div className="flex flex-col gap-4">
            {/* Compact 1-Line Question Context Bar */}
            {activeGroup && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {activeGroup.definition.title}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    Item {questionIndexInsideGroup}/{activeGroup.questions.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowIntensiveGuide((v) => !v)}
                  className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
                >
                  {showIntensiveGuide ? 'Tutup Peta Paragraf' : 'Lihat Peta Paragraf'}
                </button>
              </div>
            )}

            {showIntensiveGuide && intensiveGuide && (
              <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col gap-3">
                <h2 className="text-xs font-bold text-[var(--accent)]">
                  Peta Fungsi Paragraf &amp; Penanda Wacana
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {intensiveGuide.paragraphRoles.map((role) => (
                    <div
                      key={role.label}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-3 flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-bold text-[var(--ink)]">
                          Paragraf {role.label}
                        </span>
                        {role.discourseSignals.length > 0 && (
                          <span className="text-[var(--accent)] font-medium">
                            {role.discourseSignals.slice(0, 2).join(', ')}
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--ink-secondary)]">{role.roleSummary}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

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
                    className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 sm:p-6 flex flex-col gap-5"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)] border-b border-[var(--border)] pb-3">
                      <span className="font-semibold text-[var(--accent)]">
                        {EXERCISE_TYPE_LABELS[currentQuestion.type]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentQuestion.skillLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{currentQuestion.cefrTarget}</span>
                    </div>

                    <h1 className="text-base sm:text-lg font-bold text-[var(--ink)] leading-snug">
                      {currentQuestion.prompt}
                    </h1>

                    <ExerciseRenderer
                      question={currentQuestion}
                      passage={currentPassage}
                      value={draftAnswer}
                      onChange={handleDraftChange}
                      disabled={Boolean(feedback)}
                      revealCorrect={Boolean(feedback)}
                    />

                    {/* Hint */}
                    {session.allowHints && !feedback && (
                      <div>
                        {showHint ? (
                          <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 p-3.5 text-xs sm:text-sm text-[var(--ink)] leading-relaxed">
                            <span className="font-bold text-[var(--accent)]">Petunjuk: </span>
                            {currentQuestion.hintId}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowHint(true)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
                          >
                            <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lihat petunjuk strategi</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Feedback Block */}
                    {feedback && (
                      <div
                        role="status"
                        className={`rounded-xl border p-4 flex flex-col gap-2 ${
                          feedback.evalRes.correct
                            ? 'border-emerald-600/60 bg-emerald-50 dark:bg-emerald-950/25'
                            : 'border-rose-600/60 bg-rose-50 dark:bg-rose-950/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-sm font-bold text-[var(--ink)]">
                          <span className="inline-flex items-center gap-2">
                            {feedback.evalRes.correct ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0" />
                            )}
                            <span>{feedback.evalRes.feedbackTitleId}</span>
                          </span>
                          <span className="text-xs font-mono-num text-[var(--ink-muted)]">
                            {feedback.criteria.independentPerformance
                              ? 'Mandiri'
                              : feedback.criteria.assistanceUsage === 'hint_used'
                                ? 'Dengan petunjuk'
                                : 'Penguatan'}
                          </span>
                        </div>
                        {!feedback.evalRes.correct && (
                          <p className="text-xs sm:text-sm text-[var(--ink)]">
                            <strong>Jawaban tepat:</strong> {feedback.evalRes.expectedDisplay}
                          </p>
                        )}
                        <p className="text-xs sm:text-sm text-[var(--ink-secondary)] leading-relaxed">
                          {feedback.evalRes.feedbackDetailId}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-2 mt-1">
                          Bukti di <strong>Paragraf {currentQuestion.evidenceParagraph}</strong>: “{currentQuestion.evidenceQuote}”
                        </p>
                      </div>
                    )}

                    {/* Primary Action */}
                    {(!isInstantMcq || feedback) && (
                      <div className="flex items-center justify-end gap-3 pt-1">
                        {!feedback ? (
                          <button
                            type="button"
                            onClick={() => void handleSubmit()}
                            disabled={!isResponseReady(currentQuestion, draftAnswer)}
                            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            Periksa Jawaban
                          </button>
                        ) : (
                        <button
                          type="button"
                          onClick={() => void handleNext()}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[var(--ink)] hover:opacity-90 text-[var(--surface)] text-sm font-bold transition-opacity"
                        >
                          <span>
                            {currentIndex + 1 < session.questions.length
                              ? 'Soal Berikutnya'
                              : 'Lihat Hasil Sesi'}
                          </span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                      </div>
                    )}
                  </motion.section>
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {phase === 'summary' && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-xl mx-auto bg-[var(--surface)] border border-[var(--border)] rounded-2xl overflow-hidden"
          >
            <div className="bg-[var(--accent)] text-[var(--accent-ink)] p-7 sm:p-8">
              <p className="text-xs font-semibold opacity-90 mb-1">
                Sesi Selesai · {meta.title}
              </p>
              <h1 className="font-display text-3xl font-bold">
                Mantap! Ch. {String(chapter.number).padStart(2, '0')} tuntas.
              </h1>
              <p className="text-sm opacity-90 mt-2 leading-relaxed">
                Progresmu pada {chapter.title} sudah tersimpan ke peta skill dan jadwal ulasan.
              </p>
            </div>

            <div className="p-7 sm:p-8 flex flex-col gap-6">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <p className="text-xs text-[var(--ink-muted)]">Akurasi</p>
                  <p className="font-mono-num text-2xl font-bold text-[var(--ink)] mt-0.5">
                    {results.length > 0
                      ? Math.round(
                          (results.reduce((s, r) => s + r.score, 0) / results.length) * 100
                        )
                      : 0}
                    %
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--surface-muted)] p-3.5">
                  <p className="text-xs text-[var(--ink-muted)]">Tepat</p>
                  <p className="font-mono-num text-2xl font-bold text-[var(--ink)] mt-0.5">
                    {results.filter((r) => r.correct).length}/{results.length}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--accent-soft)] p-3.5">
                  <p className="text-xs text-[var(--accent)] font-medium">Reading XP</p>
                  <p className="font-mono-num text-2xl font-bold text-[var(--accent)] mt-0.5">
                    +{results.reduce((s, r) => s + r.xp, 0) + session.xpBonus}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <Link
                  to={
                    firstPassageId
                      ? `/practice?mode=extensive&passageId=${firstPassageId}`
                      : '/practice?mode=extensive'
                  }
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-bold"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Uji Ringkas Teks</span>
                </Link>
                <Link
                  to="/path"
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                >
                  <span>Jalur Belajar</span>
                </Link>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-[var(--border)] text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Ulangi</span>
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </main>
    </div>
  );
}
