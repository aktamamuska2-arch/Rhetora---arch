'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  COMPETENCY_META,
  DIFFICULTY_META,
  QUESTION_TYPE_LABELS,
} from '@/lib/matriculation/config';
import {
  buildLongitudinalMemory,
  buildProfileSnapshot,
  checkAndCompleteCycle,
  processMatriculationAttempt,
} from '@/lib/matriculation/engine';
import {
  clearMatActiveSession,
  loadMatriculationSnapshot,
  persistMatActiveSession,
  persistMatAttemptBundle,
  persistMatCycle,
} from '@/lib/matriculation/storage';
import { transitionQuestionLifecycle } from '@/lib/matriculation/validation';
import type {
  MatAttemptRecord,
  MatriculationFeedback,
  MatriculationSnapshot,
} from '@/lib/matriculation/types';

function formatSec(ms: number | null): string {
  if (!ms || ms <= 0) return '—';
  return `${(ms / 1000).toFixed(1)} dtk`;
}

function getNowMs(): number {
  return Date.now();
}

export function MatriculationSessionView() {
  const { activeLearnerId } = useRhetora();
  const [snapshot, setSnapshot] = useState<MatriculationSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [feedback, setFeedback] = useState<MatriculationFeedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [sessionAttempts, setSessionAttempts] = useState<MatAttemptRecord[]>([]);
  const [finished, setFinished] = useState(false);

  // Measure response time cleanly excluding feedback reading time!
  const questionStartRef = useRef<number>(0);

  useEffect(() => {
    let alive = true;
    loadMatriculationSnapshot(activeLearnerId).then((snap) => {
      if (!alive) return;
      setSnapshot(snap);
      if (snap.activeSession) {
        const existingForSession = snap.attempts.filter(
          (a) => a.sessionId === snap.activeSession!.sessionId
        );
        setSessionAttempts(existingForSession);
      }
      setLoading(false);
      questionStartRef.current = Date.now();
    });
    return () => {
      alive = false;
    };
  }, [activeLearnerId]);

  const activeSession = snapshot?.activeSession ?? null;

  const currentQuestion = useMemo(() => {
    if (!snapshot || !activeSession) return null;
    const qid = activeSession.questionIds[activeSession.currentIndex];
    return snapshot.questions.find((q) => q.questionId === qid) ?? null;
  }, [snapshot, activeSession]);

  const currentSection = useMemo(() => {
    if (!activeSession || !currentQuestion) return null;
    return (
      activeSession.sections.find((s) => s.questionIds.includes(currentQuestion.questionId)) ?? null
    );
  }, [activeSession, currentQuestion]);

  const handleSubmit = async (answerOverride?: string) => {
    if (!snapshot || !activeSession || !currentQuestion || feedback || submitting) return;
    const answerToSubmit = (answerOverride ?? selectedAnswer).trim();
    if (!answerToSubmit) return;

    // Freeze elapsed time immediately on submit so feedback reading time is never counted.
    const responseTimeMs =
      questionStartRef.current > 0 ? Math.max(0, getNowMs() - questionStartRef.current) : 0;
    setSubmitting(true);

    try {
      const compProfile = snapshot.competencies[currentQuestion.competencyId];
      const result = processMatriculationAttempt({
        question: currentQuestion,
        userAnswer: answerToSubmit,
        responseTimeMs,
        sessionId: activeSession.sessionId,
        sessionKind: activeSession.sessionKind,
        bucket: activeSession.bucketByQuestionId[currentQuestion.questionId],
        userId: activeLearnerId,
        cycleId: snapshot.activeCycle.cycleId,
        existingAttempts: snapshot.attempts,
        currentProfile: compProfile,
        questionPool: snapshot.questions,
      });

      const nextAttempts = result.isDuplicateSubmission
        ? snapshot.attempts
        : [...snapshot.attempts, result.attempt];
      const nextCompetencies = {
        ...snapshot.competencies,
        [currentQuestion.competencyId]: result.updatedProfile,
      };
      const updatedQuestion = transitionQuestionLifecycle(currentQuestion, 'delivered');
      const nextQuestions = snapshot.questions.map((q) =>
        q.questionId === updatedQuestion.questionId ? updatedQuestion : q
      );

      let nextCycle = snapshot.activeCycle;
      if (nextCycle.cycleStatus === 'diagnostic_pending') {
        nextCycle = { ...nextCycle, cycleStatus: 'active' };
      }

      const nextAnsweredIds = activeSession.answeredAttemptIds.includes(result.attempt.attemptId)
        ? activeSession.answeredAttemptIds
        : [...activeSession.answeredAttemptIds, result.attempt.attemptId];

      const nextSession = {
        ...activeSession,
        answeredAttemptIds: nextAnsweredIds,
        updatedAt: new Date().toISOString(),
      };

      const nextMemory = buildLongitudinalMemory({
        userId: activeLearnerId,
        attempts: nextAttempts,
        cycles: snapshot.cycles,
      });

      await persistMatAttemptBundle({
        attempt: result.attempt,
        competency: result.updatedProfile,
        cycle: nextCycle,
        session: nextSession,
        memory: nextMemory,
        deliveredQuestion: updatedQuestion,
      });

      setSnapshot({
        ...snapshot,
        questions: nextQuestions,
        attempts: nextAttempts,
        competencies: nextCompetencies,
        activeCycle: nextCycle,
        activeSession: nextSession,
        learnerMemory: nextMemory,
      });
      setSessionAttempts((prev) =>
        prev.some((a) => a.attemptId === result.attempt.attemptId) ? prev : [...prev, result.attempt]
      );
      setFeedback(result.feedback);
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinue = async () => {
    if (!snapshot || !activeSession) return;
    const isLast = activeSession.currentIndex + 1 >= activeSession.questionIds.length;
    if (!isLast) {
      const nextSession = {
        ...activeSession,
        currentIndex: activeSession.currentIndex + 1,
        updatedAt: new Date().toISOString(),
      };
      await persistMatActiveSession(nextSession);
      setSnapshot({ ...snapshot, activeSession: nextSession });
      setSelectedAnswer('');
      setFeedback(null);
      setShowHint(false);
      questionStartRef.current = Date.now();
      return;
    }

    // Complete session & evaluate cycle completion
    const nowIso = new Date().toISOString();
    let updatedCycle = snapshot.activeCycle;
    if (activeSession.sessionKind === 'diagnostic' && !updatedCycle.baselineProfile) {
      updatedCycle = {
        ...updatedCycle,
        cycleStatus: 'active',
        baselineProfile: buildProfileSnapshot(snapshot.competencies, nowIso),
      };
    }
    updatedCycle = checkAndCompleteCycle({
      cycle: updatedCycle,
      competencies: snapshot.competencies,
      attempts: snapshot.attempts,
      nowIso,
    });

    await persistMatCycle(updatedCycle);
    await clearMatActiveSession(activeLearnerId);
    setSnapshot({
      ...snapshot,
      activeCycle: updatedCycle,
      activeSession: null,
    });
    setFinished(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[55vh] text-sm text-[var(--ink-muted)] gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
        <span>Menyiapkan sesi latihan...</span>
      </div>
    );
  }

  // End-of-session Summary
  if (finished) {
    const correctCount = sessionAttempts.filter((a) => a.correctness).length;
    const total = sessionAttempts.length;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const times = sessionAttempts.map((a) => a.responseTimeMs).filter((t) => t > 0).sort((a, b) => a - b);
    const medianMs =
      times.length > 0 ? times[Math.floor(times.length / 2)] : null;
    const understood = Array.from(
      new Set(sessionAttempts.filter((a) => a.correctness).flatMap((a) => a.conceptIds))
    );
    const needReinforcement = Array.from(
      new Set(sessionAttempts.filter((a) => !a.correctness).flatMap((a) => a.conceptIds))
    );

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-3xl mx-auto py-8 flex flex-col gap-6"
      >
        <div className="bg-[var(--surface)] border border-[var(--border-accent)] rounded-3xl p-7 sm:p-8 flex flex-col gap-6 rhetora-card-glow">
          <div className="flex items-center gap-3.5">
            <span className="w-12 h-12 rounded-2xl rhetora-btn-gradient text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--accent)]">Ringkasan Sesi</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
                Sesi Latihan Selesai
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4 text-center">
              <p className="font-mono-num text-2xl font-bold text-[var(--ink)]">{total}</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">Dijawab</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4 text-center">
              <p className="font-mono-num text-2xl font-bold text-[var(--success)]">{correctCount}</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">Benar</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4 text-center">
              <p className="font-mono-num text-2xl font-bold text-[var(--accent)]">{accuracy}%</p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">Akurasi</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4 text-center">
              <p className="font-mono-num text-2xl font-bold text-[var(--ink)]">
                {formatSec(medianMs)}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1">Median Waktu</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/20 p-4">
              <p className="text-xs font-semibold text-[var(--success)] mb-2">
                Konsep Dipahami ({understood.length})
              </p>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                {understood.length > 0
                  ? understood.slice(0, 8).map((c) => c.split('.')[1]?.replace(/_/g, ' ') || c).join(', ')
                  : 'Terus berlatih untuk memperkuat konsep dasar.'}
              </p>
            </div>
            <div className="rounded-2xl bg-rose-500/5 border border-rose-500/20 p-4">
              <p className="text-xs font-semibold text-rose-400 mb-2">
                Perlu Penguatan ({needReinforcement.length})
              </p>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                {needReinforcement.length > 0
                  ? needReinforcement
                      .slice(0, 8)
                      .map((c) => c.split('.')[1]?.replace(/_/g, ' ') || c)
                      .join(', ')
                  : 'Tidak ada kesalahan pada sesi ini!'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/matriculation"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl rhetora-btn-gradient text-white text-sm font-bold"
            >
              <span>Kembali ke Dasbor Matrikulasi</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            {snapshot?.activeCycle.cycleStatus === 'completed' && (
              <span className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Siklus selesai! Laporan lengkap tersedia di dasbor.
              </span>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  if (!activeSession || !currentQuestion) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center flex flex-col items-center gap-4">
        <p className="font-display text-xl font-bold text-[var(--ink)]">
          Belum ada sesi aktif
        </p>
        <p className="text-sm text-[var(--ink-secondary)]">
          Mulai diagnostik atau latihan adaptif dari halaman Matrikulasi.
        </p>
        <Link
          to="/matriculation"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl rhetora-btn-gradient text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Ke Matrikulasi</span>
        </Link>
      </div>
    );
  }

  const progressPct = Math.round(
    ((activeSession.currentIndex + (feedback ? 1 : 0)) / activeSession.questionIds.length) * 100
  );
  const compMeta = COMPETENCY_META[currentQuestion.competencyId];
  const diffMeta = DIFFICULTY_META[currentQuestion.difficultyLevel];
  const qTypeMeta = QUESTION_TYPE_LABELS[currentQuestion.questionType];
  const isClosedMcq = Boolean(currentQuestion.options && currentQuestion.options.length > 0);

  return (
    <div className="max-w-3xl mx-auto py-4 sm:py-6 flex flex-col gap-5">
      {/* Focused Session Header */}
      <header className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/matriculation"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Simpan &amp; Keluar</span>
          </Link>
          <span className="font-mono-num text-xs font-semibold text-[var(--ink-secondary)]">
            {activeSession.currentIndex + 1} / {activeSession.questionIds.length}
          </span>
        </div>

        <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
          <div
            className="h-full rhetora-btn-gradient transition-[width] duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--accent)]">
            {currentSection ? currentSection.title : compMeta.nameEn}
          </span>
          <span className="text-[var(--ink-muted)] inline-flex items-center gap-2">
            <span>Lv.{diffMeta.level} · {diffMeta.name}</span>
            <span aria-hidden="true">·</span>
            <span>{qTypeMeta.labelId}</span>
          </span>
        </div>
      </header>

      {/* Main Question Card */}
      <motion.section
        key={currentQuestion.questionId}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 flex flex-col gap-6"
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-[var(--ink-muted)]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{activeSession.title}</span>
              <span className="capitalize text-[var(--ink-secondary)]">
                · {currentQuestion.primaryDomain.replace(/_/g, ' ')}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Clock className="w-3 h-3" aria-hidden="true" />
              ~{currentQuestion.estimatedSeconds || 25} dtk · Tanpa hitung mundur
            </span>
          </div>

          {currentQuestion.stimulus && (
            <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] px-4 py-3.5 text-sm sm:text-base text-[var(--ink-secondary)] leading-relaxed">
              {currentQuestion.stimulus}
            </div>
          )}

          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)] leading-snug">
            {currentQuestion.prompt}
          </h1>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {currentQuestion.targetExpression ? (
              <p className="text-xs text-[var(--ink-muted)]">
                Fokus ekspresi:{' '}
                <strong className="text-[var(--accent)]">{currentQuestion.targetExpression}</strong>
              </p>
            ) : (
              <span />
            )}

            {currentQuestion.hintId && !feedback && (
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showHint ? 'Tutup Petunjuk' : 'Lihat Petunjuk'}</span>
              </button>
            )}
          </div>

          {showHint && currentQuestion.hintId && !feedback && (
            <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--border-accent)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
              <strong className="text-[var(--accent)]">Petunjuk:</strong> {currentQuestion.hintId}
            </div>
          )}
        </div>

        {isClosedMcq ? (
          <div className="grid grid-cols-1 gap-2.5">
            {currentQuestion.options!.map((opt) => {
              const isSelected = selectedAnswer.toUpperCase() === opt.id.toUpperCase();
              const isCorrectOpt = opt.id.toUpperCase() === currentQuestion.correctAnswer.toUpperCase();

              let optClass =
                'border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)]/60 text-[var(--ink)]';
              if (feedback) {
                if (isCorrectOpt) {
                  optClass = 'border-[var(--success)] bg-emerald-500/12 text-[var(--ink)]';
                } else if (isSelected && !feedback.correct) {
                  optClass = 'border-rose-500 bg-rose-500/12 text-[var(--ink)]';
                } else {
                  optClass = 'border-[var(--border)] bg-[var(--surface-elevated)] opacity-60 text-[var(--ink-muted)]';
                }
              } else if (isSelected) {
                optClass = 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]';
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(feedback) || submitting}
                  onClick={() => {
                    if (feedback || submitting) return;
                    setSelectedAnswer(opt.id);
                    void handleSubmit(opt.id);
                  }}
                  className={`w-full text-left rounded-2xl border px-4 py-3.5 flex items-center gap-3.5 transition-all disabled:cursor-default ${optClass}`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg font-mono-num text-xs font-bold flex items-center justify-center shrink-0 ${
                      feedback && isCorrectOpt
                        ? 'bg-[var(--success)] text-white'
                        : feedback && isSelected && !feedback.correct
                          ? 'bg-rose-500 text-white'
                          : isSelected
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {opt.id}
                  </span>
                  <span className="text-sm sm:text-base font-medium">{opt.text}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <label htmlFor="mat-free-input" className="text-xs font-medium text-[var(--ink-secondary)]">
              Ketik satu kata bahasa Inggris yang paling tepat
            </label>
            <input
              id="mat-free-input"
              type="text"
              value={selectedAnswer}
              disabled={Boolean(feedback)}
              onChange={(e) => setSelectedAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && selectedAnswer.trim() && !feedback) {
                  void handleSubmit();
                }
              }}
              placeholder="Contoh: remove"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-3 text-base text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}

        {!feedback && !isClosedMcq && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!selectedAnswer.trim() || submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl rhetora-btn-gradient text-white text-sm font-bold disabled:opacity-45"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Periksa Jawaban</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Immediate Bilingual Feedback */}
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={`rounded-2xl border p-5 flex flex-col gap-3 ${
              feedback.correct
                ? 'border-emerald-500/35 bg-emerald-500/8'
                : 'border-rose-500/35 bg-rose-500/8'
            }`}
          >
            <div className="flex items-start gap-3">
              {feedback.correct ? (
                <CheckCircle2 className="w-5 h-5 text-[var(--success)] shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <div className="flex flex-col gap-1.5 text-sm">
                <p
                  className={`font-bold ${
                    feedback.correct ? 'text-[var(--success)]' : 'text-rose-400'
                  }`}
                >
                  {feedback.correct ? 'Tepat!' : 'Belum tepat'}
                </p>
                {!feedback.correct && (
                  <p className="text-xs text-[var(--ink)]">
                    Jawaban benar: <strong>{feedback.correctAnswerDisplay}</strong>
                  </p>
                )}
                <p className="text-[var(--ink)] leading-relaxed">{feedback.explanationId}</p>
                {feedback.distractorNoteId && (
                  <p className="text-xs text-[var(--ink-secondary)]">{feedback.distractorNoteId}</p>
                )}
                {feedback.errorGuidanceId && (
                  <p className="text-xs text-[var(--warning)]">{feedback.errorGuidanceId}</p>
                )}
                <p className="text-xs text-[var(--ink-secondary)] pt-1 border-t border-[var(--border)]/60">
                  <strong className="text-[var(--ink)]">Contoh baru:</strong> &ldquo;
                  {feedback.exampleEn}&rdquo;
                </p>
              </div>
            </div>

            {(feedback.probeTriggered || feedback.promotedTo || feedback.retentionOutcome) && (
              <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--border-accent)] px-3.5 py-2 text-xs text-[var(--accent)] font-semibold inline-flex items-center gap-2">
                <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {feedback.promotedTo
                    ? `Selamat! Kompetensi ini naik ke Level ${feedback.promotedTo}.`
                    : feedback.probeTriggered
                      ? '5 benar beruntun! Uji promosi Level berikutnya kini siap di dasbor.'
                      : feedback.retentionOutcome === 'passed'
                        ? 'Cek retensi lulus! Status menjadi Confirmed Mastery.'
                        : 'Cek retensi belum tuntas; kembali ke sesi penguatan.'}
                </span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => void handleContinue()}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl rhetora-btn-gradient text-white text-sm font-bold"
              >
                <span>
                  {activeSession.currentIndex + 1 >= activeSession.questionIds.length
                    ? 'Lihat Ringkasan Sesi'
                    : 'Lanjut Soal Berikutnya'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </motion.section>
    </div>
  );
}
