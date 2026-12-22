'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, History, Layers, RefreshCw, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import { buildTimedMockPack } from '@/lib/rhetora/lesson-builder';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { estimateInternalProficiency } from '@/lib/rhetora/adaptive';
import { EXERCISE_TYPE_LABELS } from '@/lib/rhetora/curriculum';
import { PassagePane } from '@/components/PassagePane';
import { ExerciseRenderer, isResponseReady } from '@/components/exercises/ExerciseRenderer';
import type { EvaluationResult, TestSessionRecord, UserResponse } from '@/lib/rhetora/types';

function formatTimer(totalSec: number): string {
  const s = Math.max(0, totalSec);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimedTestView() {
  const { passages, questions, testSessions, preferences, updatePreferences, saveTestSession } =
    useRhetora();

  const [packSeed, setPackSeed] = useState(0);
  const [stage, setStage] = useState<'intro' | 'running' | 'review'>('intro');
  const [activeIndex, setActiveIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, UserResponse>>({});
  const [remainingSec, setRemainingSec] = useState(0);
  const [evaluations, setEvaluations] = useState<Record<string, EvaluationResult>>({});
  const [lastRecord, setLastRecord] = useState<TestSessionRecord | null>(null);

  const pack = useMemo(
    () => buildTimedMockPack(passages, questions, packSeed),
    [passages, questions, packSeed]
  );

  const startTest = () => {
    setAnswers({});
    setEvaluations({});
    setActiveIndex(0);
    setRemainingSec(pack.timeLimitSeconds);
    setStage('running');
  };

  const finishTest = async () => {
    const evalMap: Record<string, EvaluationResult> = {};
    let score = 0;
    for (const q of pack.questions) {
      const resp = answers[q.id] ?? '';
      const res = evaluateAnswer(q, resp);
      evalMap[q.id] = res;
      score += res.score;
    }

    const total = pack.questions.length;
    const accuracyPercent = total > 0 ? Math.round((score / total) * 100) : 0;
    const indicator = estimateInternalProficiency(accuracyPercent);

    const record: TestSessionRecord = {
      id: `test-${Date.now()}`,
      title: pack.title,
      passageIds: pack.passages.map((p) => p.id),
      questionIds: pack.questions.map((q) => q.id),
      answers,
      score: Math.round(score * 10) / 10,
      total,
      accuracyPercent,
      durationSeconds: Math.max(1, pack.timeLimitSeconds - remainingSec),
      timeLimitSeconds: pack.timeLimitSeconds,
      completedAt: new Date().toISOString(),
      internalBandEstimate: indicator.bandIndicator,
    };

    setEvaluations(evalMap);
    setLastRecord(record);
    setStage('review');
    await saveTestSession(record);
  };

  const finishRef = React.useRef(finishTest);
  useEffect(() => {
    finishRef.current = finishTest;
  });

  useEffect(() => {
    if (stage !== 'running') return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          window.setTimeout(() => {
            void finishRef.current();
          }, 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage]);

  const currentQuestion = pack.questions[activeIndex];
  const currentPassage = currentQuestion
    ? pack.passages.find((p) => p.id === currentQuestion.passageId)
    : pack.passages[0];

  const currentGroup = currentQuestion
    ? pack.questionGroups.find((g) => g.questions.some((q) => q.id === currentQuestion.id))
    : undefined;

  const answeredCount = pack.questions.filter((q) => isResponseReady(q, answers[q.id])).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-6"
    >
      {stage === 'intro' && (
        <>
          <header className="border-b border-[var(--border)] pb-5">
            <p className="text-xs font-semibold text-[var(--accent)] mb-1">
              Simulasi Latihan Berwaktu
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
              Reading Test Mode
            </h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-2xl leading-relaxed">
              Simulasi bergaya IELTS Academic Reading menggunakan 3 passage lintas topik.
            </p>
          </header>

          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-[var(--surface)] border rhetora-card-glow rounded-3xl p-6 flex flex-col justify-between gap-5">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                    {pack.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setPackSeed((s) => s + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ganti Paket</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num text-[var(--ink-muted)]">
                  <span className="text-[var(--ink-secondary)]">{pack.passages.length} passage</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--ink-secondary)]">{pack.questions.length} soal</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--ink-secondary)]">
                    {Math.round(pack.timeLimitSeconds / 60)} menit
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--accent)]">
                    +{Math.max(60, pack.questions.length * 4)} XP maks
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {pack.passages.map((p, idx) => {
                    const secs = pack.questionGroups.filter((g) => g.passageId === p.id);
                    return (
                      <div
                        key={p.id}
                        className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-num font-bold text-[var(--accent)] bg-[var(--accent-soft)] w-6 h-6 rounded-md flex items-center justify-center shrink-0">
                              0{idx + 1}
                            </span>
                            <span className="text-[var(--ink-muted)] font-mono-num">
                              {p.cefrTarget}
                            </span>
                          </div>
                          <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                            {p.wordCount} kata
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[var(--ink)] leading-snug">
                          {p.title}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {secs.map((s) => `${s.exerciseTypeLabel} (${s.questions.length})`).join(' · ')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[var(--ink-muted)]">
                  Mencakup 8 tipe soal akademik tervalidasi.
                </p>
                <button
                  type="button"
                  onClick={startTest}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl rhetora-btn-gradient text-white text-sm font-bold transition-transform active:scale-[0.98]"
                >
                  <span>Mulai Simulasi Sekarang</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 flex flex-col gap-4">
              <h2 className="font-display text-lg font-bold text-[var(--ink)] flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
                <span>Riwayat Simulasi</span>
              </h2>
              {testSessions.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 gap-3">
                  <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] border border-[var(--border-accent)] flex items-center justify-center">
                    <Clock className="w-7 h-7 text-[var(--accent)]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-display text-lg font-bold text-[var(--ink)]">
                      Belum Ada Rekor Tes
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 max-w-xs leading-relaxed">
                      Selesaikan simulasi pertamamu untuk membuka estimasi skor &amp; kecepatan bacamu.
                    </p>
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Skor estimasi internal, bukan band resmi IELTS.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)] text-sm">
                  {testSessions.slice(0, 6).map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--ink)] truncate">{s.title}</p>
                        <p className="text-xs text-[var(--ink-muted)] font-mono-num">
                          {new Date(s.completedAt).toLocaleDateString('id-ID')} ·{' '}
                          {Math.round(s.durationSeconds / 60)} mnt
                        </p>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <p className="font-bold text-[var(--ink)]">
                          {s.score}/{s.total}
                        </p>
                        <p className="text-xs text-[var(--accent)]">{s.accuracyPercent}%</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {stage === 'running' && currentQuestion && currentPassage && (
        <div className="flex flex-col gap-5">
          <div className="sticky top-0 z-20 bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-sm">
              <span className="font-display font-bold text-[var(--ink)]">{pack.title}</span>
              <span className="text-xs text-[var(--ink-muted)] font-mono-num">
                Terjawab {answeredCount}/{pack.questions.length}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <span
                className={`inline-flex items-center gap-1.5 font-mono-num text-sm font-bold ${
                  remainingSec <= 300 ? 'text-rose-400' : 'text-[var(--ink)]'
                }`}
              >
                <Clock className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                {formatTimer(remainingSec)}
              </span>
              <button
                type="button"
                onClick={() => void finishTest()}
                className="px-4 py-2 rounded-xl rhetora-btn-gradient text-white text-xs font-bold"
              >
                Selesai &amp; Nilai
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <PassagePane
                passage={currentPassage}
                fontSize={preferences.passageFontSize}
                onFontSizeChange={(next) => void updatePreferences({ passageFontSize: next })}
                selectableParagraphs={currentQuestion.type === 'evidence_identification'}
                selectedParagraph={
                  currentQuestion.type === 'evidence_identification' &&
                  typeof answers[currentQuestion.id] === 'string'
                    ? (answers[currentQuestion.id] as string)
                    : null
                }
                onSelectParagraph={(label) =>
                  setAnswers((prev) => ({ ...prev, [currentQuestion.id]: label }))
                }
              />
            </div>

            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col gap-4">
                {currentGroup && (
                  <div className="border-b border-[var(--border)] pb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent)]">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      {currentGroup.sectionLabel} · {currentGroup.exerciseTypeLabel}
                    </span>
                    <span className="font-mono-num text-[var(--ink-muted)]">
                      Soal {activeIndex + 1}/{pack.questions.length}
                    </span>
                  </div>
                )}
                <h2 className="text-base font-semibold text-[var(--ink)] leading-relaxed">
                  {currentQuestion.prompt}
                </h2>
                <ExerciseRenderer
                  question={currentQuestion}
                  passage={currentPassage}
                  value={answers[currentQuestion.id]}
                  onChange={(val) =>
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }))
                  }
                />
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
                  <button
                    type="button"
                    disabled={activeIndex === 0}
                    onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                    className="px-3.5 py-2 rounded-xl border border-[var(--border)] text-xs font-medium disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={activeIndex === pack.questions.length - 1}
                    onClick={() =>
                      setActiveIndex((i) => Math.min(pack.questions.length - 1, i + 1))
                    }
                    className="px-4 py-2 rounded-xl bg-[var(--ink)] text-[var(--surface)] text-xs font-bold disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 flex flex-col gap-3">
                <p className="text-xs text-[var(--ink-muted)]">Navigasi Per Question Group</p>
                <div className="flex flex-col gap-3">
                  {pack.questionGroups.map((grp) => (
                    <div key={grp.id} className="flex flex-col gap-1.5">
                      <p className="text-[11px] font-medium text-[var(--ink-secondary)]">
                        {grp.sectionLabel} · {grp.exerciseTypeLabel}
                      </p>
                      <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                        {grp.questions.map((q) => {
                          const idx = pack.questions.findIndex((item) => item.id === q.id);
                          const done = isResponseReady(q, answers[q.id]);
                          const active = idx === activeIndex;
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => setActiveIndex(idx)}
                              className={`h-8 rounded-lg text-xs font-mono-num font-bold transition-colors ${
                                active
                                  ? 'rhetora-btn-gradient text-white'
                                  : done
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                    : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)] hover:bg-[var(--border)]'
                              }`}
                            >
                              {idx + 1}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === 'review' && lastRecord && (
        <section className="flex flex-col gap-6">
          <div className="bg-[var(--surface)] border rhetora-card-glow rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-[var(--accent)] mb-1">
                Hasil Simulasi Latihan (Non-Resmi)
              </p>
              <h2 className="font-display text-3xl font-bold text-[var(--ink)]">
                {lastRecord.score}/{lastRecord.total} benar ({lastRecord.accuracyPercent}%)
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-2">
                Estimasi indikator internal: <strong>{lastRecord.internalBandEstimate}</strong> ·
                Durasi {Math.round(lastRecord.durationSeconds / 60)} menit. Ini bukan skor IELTS
                resmi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStage('intro')}
              className="px-5 py-2.5 rounded-xl rhetora-btn-gradient text-white text-sm font-bold shrink-0"
            >
              Simulasi Baru
            </button>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl divide-y divide-[var(--border)]">
            {pack.questions.map((q, idx) => {
              const res = evaluations[q.id];
              return (
                <div key={q.id} className="p-5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
                      {res?.correct ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      )}
                      Soal {idx + 1} · {EXERCISE_TYPE_LABELS[q.type]}
                    </span>
                    <span className="text-[var(--ink-muted)] font-mono-num">
                      Paragraf {q.evidenceParagraph}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--ink)]">{q.prompt}</p>
                  {res && !res.correct && (
                    <p className="text-xs text-[var(--ink-secondary)]">
                      <strong>Kunci:</strong> {res.expectedDisplay} — {res.feedbackDetailId}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </motion.div>
  );
}
