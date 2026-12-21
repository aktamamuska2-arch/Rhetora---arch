'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  ACADEMIC_DOMAINS,
  EXERCISE_TYPE_LABELS,
  getDomainById,
} from '@/lib/rhetora/curriculum';
import {
  buildAdaptiveRecommendations,
  ERROR_CATEGORY_LABELS,
} from '@/lib/rhetora/adaptive';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { PassagePane } from '@/components/PassagePane';
import { ExerciseRenderer, isResponseReady } from '@/components/exercises/ExerciseRenderer';
import type { EvaluationResult, Question, UserResponse } from '@/lib/rhetora/types';

export function PracticeView() {
  const {
    passages,
    questions,
    attempts,
    skills,
    preferences,
    updatePreferences,
    recordAttempt,
  } = useRhetora();

  const [tab, setTab] = useState<'hub' | 'bank'>('hub');
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [draftAnswer, setDraftAnswer] = useState<UserResponse | undefined>(undefined);
  const [feedback, setFeedback] = useState<EvaluationResult | null>(null);

  const recommendations = useMemo(
    () => buildAdaptiveRecommendations(skills, questions, attempts, 6),
    [skills, questions, attempts]
  );

  const recentMistakes = useMemo(() => {
    const qMap = new Map(questions.map((q) => [q.id, q]));
    return [...attempts]
      .reverse()
      .filter((a) => !a.correct)
      .slice(0, 8)
      .map((a) => ({ attempt: a, question: qMap.get(a.questionId) }))
      .filter((x): x is { attempt: typeof x.attempt; question: Question } => Boolean(x.question));
  }, [attempts, questions]);

  const filteredQuestions = useMemo(() => {
    const pMap = new Map(passages.map((p) => [p.id, p]));
    return questions
      .filter((q) => q.validationStatus === 'approved')
      .filter((q) => {
        if (domainFilter !== 'all') {
          const p = pMap.get(q.passageId);
          if (!p || p.domainId !== domainFilter) return false;
        }
        if (typeFilter !== 'all' && q.type !== typeFilter) return false;
        return true;
      });
  }, [questions, passages, domainFilter, typeFilter]);

  const openPracticeQuestion = (q: Question) => {
    setActiveQuestion(q);
    setDraftAnswer(undefined);
    setFeedback(null);
  };

  const activePassage = activeQuestion
    ? passages.find((p) => p.id === activeQuestion.passageId)
    : undefined;

  const submitReview = async () => {
    if (!activeQuestion || feedback || !isResponseReady(activeQuestion, draftAnswer)) return;
    const res = evaluateAnswer(activeQuestion, draftAnswer!);
    setFeedback(res);
    await recordAttempt({
      question: activeQuestion,
      lessonType: 'practice_review',
      userAnswer: draftAnswer!,
      correct: res.correct,
      score: res.score,
      usedHint: false,
      responseTimeMs: 8000,
      errorCategory: res.errorCategory,
    });
  };

  if (activeQuestion && activePassage) {
    return (
      <div className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <button
            type="button"
            onClick={() => setActiveQuestion(null)}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            ← Kembali ke Practice Hub
          </button>
          <span className="text-xs text-[var(--ink-muted)]">
            Latihan Terarah · {EXERCISE_TYPE_LABELS[activeQuestion.type]}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7">
            <PassagePane
              passage={activePassage}
              fontSize={preferences.passageFontSize}
              onFontSizeChange={(next) => void updatePreferences({ passageFontSize: next })}
              highlightParagraph={feedback ? activeQuestion.evidenceParagraph : null}
              highlightQuote={feedback ? activeQuestion.evidenceQuote : null}
              selectableParagraphs={activeQuestion.type === 'evidence_identification'}
              selectedParagraph={
                activeQuestion.type === 'evidence_identification' &&
                typeof draftAnswer === 'string'
                  ? draftAnswer
                  : null
              }
              onSelectParagraph={(label) => setDraftAnswer(label)}
              submitted={Boolean(feedback)}
            />
          </div>
          <div className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
            <p className="text-xs text-[var(--ink-muted)]">
              {activeQuestion.skillLabel} · {activeQuestion.cefrTarget}
            </p>
            <h2 className="text-base font-semibold text-[var(--ink)] leading-relaxed">
              {activeQuestion.prompt}
            </h2>
            <ExerciseRenderer
              question={activeQuestion}
              passage={activePassage}
              value={draftAnswer}
              onChange={setDraftAnswer}
              disabled={Boolean(feedback)}
              revealCorrect={Boolean(feedback)}
            />
            {feedback && (
              <div
                className={`rounded-lg border p-4 text-xs flex flex-col gap-1.5 ${
                  feedback.correct
                    ? 'border-emerald-600/60 bg-emerald-50/70 dark:bg-emerald-950/25'
                    : 'border-rose-600/60 bg-rose-50/70 dark:bg-rose-950/25'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold text-sm">
                  {feedback.correct ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-400" />
                  )}
                  <span>{feedback.feedbackTitleId}</span>
                </div>
                <p className="text-[var(--ink-secondary)] leading-relaxed">
                  {feedback.feedbackDetailId}
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              {!feedback ? (
                <button
                  type="button"
                  onClick={() => void submitReview()}
                  disabled={!isResponseReady(activeQuestion, draftAnswer)}
                  className="px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold disabled:opacity-40"
                >
                  Periksa Jawaban
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveQuestion(null)}
                  className="px-5 py-2.5 rounded-lg bg-[var(--ink)] text-[var(--surface)] text-sm font-semibold"
                >
                  Selesai Tinjau
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-7"
    >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
            Pembelajaran Adaptif & Bank Soal
          </p>
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
            Practice Hub
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl">
            Tinjau kembali kesalahan berulang dalam konteks teks yang berbeda atau jelajahi seluruh bank soal tervalidasi.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] self-start">
          <button
            type="button"
            onClick={() => setTab('hub')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'hub'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Rekomendasi & Tinjauan
          </button>
          <button
            type="button"
            onClick={() => setTab('bank')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'bank'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Bank Soal ({questions.filter((q) => q.validationStatus === 'approved').length})
          </button>
        </div>
      </header>

      {tab === 'hub' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Rekomendasi Keterampilan
            </h2>
            {recommendations.length === 0 ? (
              <div className="py-6 text-sm text-[var(--ink-secondary)] flex flex-col gap-3">
                <p>
                  Belum ada riwayat keterampilan. Selesaikan satu pelajaran di Stage I agar mesin adaptif dapat menyusun rekomendasi prioritas.
                </p>
                <Link
                  href="/path"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Buka Jalur Belajar <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {recommendations.map((rec) => (
                  <div key={rec.skillId} className="py-4 first:pt-0 last:pb-0 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">{rec.label}</h3>
                      <span className="font-mono-num text-[11px] font-medium text-[var(--accent)]">
                        {rec.state}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">{rec.reasonId}</p>
                    {rec.recommendedQuestions[0] && (
                      <div>
                        <button
                          type="button"
                          onClick={() => openPracticeQuestion(rec.recommendedQuestions[0])}
                          className="text-xs font-semibold text-[var(--accent)] hover:underline"
                        >
                          Mulai latihan konteks segar →
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Tinjauan Kesalahan Terbaru
            </h2>
            {recentMistakes.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)] py-6 leading-relaxed">
                Tidak ada kesalahan yang menunggu ditinjau. Teruskan latihan lintas domain untuk menguji konsistensi pemahaman.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {recentMistakes.map(({ attempt, question }) => (
                  <div key={attempt.id} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                    <p className="text-xs text-[var(--ink-muted)]">
                      {attempt.errorCategory
                        ? ERROR_CATEGORY_LABELS[attempt.errorCategory]
                        : question.skillLabel}
                    </p>
                    <p className="text-sm text-[var(--ink)] line-clamp-2">{question.prompt}</p>
                    <button
                      type="button"
                      onClick={() => openPracticeQuestion(question)}
                      className="self-start text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      Coba ulang soal ini →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex flex-col gap-1 sm:w-64">
              <label htmlFor="filter-domain" className="text-xs text-[var(--ink-muted)]">
                Domain Akademik
              </label>
              <select
                id="filter-domain"
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm px-3 py-2 text-[var(--ink)]"
              >
                <option value="all">Semua Domain (8)</option>
                {ACADEMIC_DOMAINS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}. {d.nameId}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1 sm:w-64">
              <label htmlFor="filter-type" className="text-xs text-[var(--ink-muted)]">
                Tipe Latihan
              </label>
              <select
                id="filter-type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm px-3 py-2 text-[var(--ink)]"
              >
                <option value="all">Semua Tipe (8)</option>
                {Object.entries(EXERCISE_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl divide-y divide-[var(--border)]">
            {filteredQuestions.slice(0, 40).map((q) => {
              const p = passages.find((item) => item.id === q.passageId);
              const dom = p ? getDomainById(p.domainId) : null;
              return (
                <div
                  key={q.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--ink-muted)] mb-1">
                      <span className="font-medium text-[var(--accent)]">
                        {EXERCISE_TYPE_LABELS[q.type]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{dom?.nameId ?? q.passageId}</span>
                      <span aria-hidden="true">·</span>
                      <span>{q.cefrTarget}</span>
                      {q.sourceType === 'ai_generated' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[var(--ink)]">AI</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[var(--ink)] line-clamp-1">{q.prompt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPracticeQuestion(q)}
                    className="px-3.5 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-xs font-medium text-[var(--ink)] whitespace-nowrap shrink-0"
                  >
                    Latih
                  </button>
                </div>
              );
            })}
            {filteredQuestions.length === 0 && (
              <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
                Tidak ada soal yang cocok dengan filter tersebut.
              </div>
            )}
          </div>
          {filteredQuestions.length > 40 && (
            <p className="text-xs text-[var(--ink-muted)]">
              Menampilkan 40 dari {filteredQuestions.length} soal tervalidasi. Gunakan filter domain atau tipe untuk mempersempit hasil.
            </p>
          )}
        </section>
      )}
    </motion.div>
  );
}
