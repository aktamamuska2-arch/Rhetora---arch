'use client';

import React, { useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, Compass, Loader2, Sparkles, XCircle } from 'lucide-react';
import { useRhetora } from '@/components/AppContext';
import {
  buildExtensiveReadingPack,
  buildIntensiveAnnotationGuide,
  buildTransferCheckPack,
  type ReconstructionAspect,
  type ReconstructionSubmission,
} from '@/lib/learning';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { getDomainById } from '@/lib/rhetora/curriculum';
import { PassagePane } from '@/components/PassagePane';
import {
  ExerciseRenderer,
  isMultipleChoiceQuestion,
  isResponseReady,
} from '@/components/exercises/ExerciseRenderer';
import type { EvaluationResult, Question, UserResponse } from '@/lib/rhetora/types';

const RECONSTRUCTION_ASPECT_OPTIONS: Array<{ value: ReconstructionAspect; label: string }> = [
  { value: 'main_argument', label: 'Argumen Utama Penulis' },
  { value: 'paragraph_functions', label: 'Fungsi Tiap Paragraf' },
  { value: 'evidence_relationships', label: 'Hubungan Bukti & Kesimpulan' },
  { value: 'concept_relationships', label: 'Relasi Konsep (Sebab–Akibat / Kontras)' },
  { value: 'author_conclusions', label: 'Kesimpulan & Batasan Penulis' },
];

export function ExtensiveReconstructionPanel({
  initialPassageId,
  onOpenQuestion,
}: {
  initialPassageId?: string;
  onOpenQuestion: (q: Question) => void;
}) {
  const {
    passages,
    questions,
    attempts,
    reconstructions,
    activeLearnerId,
    preferences,
    updatePreferences,
    recordAttempt,
    submitReconstruction,
  } = useRhetora();

  const approvedPassages = useMemo(
    () => passages.filter((p) => p.validationStatus === 'approved'),
    [passages]
  );

  const [selectedPassageId, setSelectedPassageId] = useState<string>(() => {
    if (initialPassageId && approvedPassages.some((p) => p.id === initialPassageId)) {
      return initialPassageId;
    }
    return approvedPassages[0]?.id ?? '';
  });

  const activePassage =
    approvedPassages.find((p) => p.id === selectedPassageId) ?? approvedPassages[0];

  const [aspect, setAspect] = useState<ReconstructionAspect>('main_argument');
  const [showIntensiveOverlay, setShowIntensiveOverlay] = useState(false);
  const [globalOpen, setGlobalOpen] = useState(false);
  const [globalIdx, setGlobalIdx] = useState(0);
  const [globalDraft, setGlobalDraft] = useState<UserResponse | undefined>(undefined);
  const [globalFeedback, setGlobalFeedback] = useState<EvaluationResult | null>(null);
  const [reconstructionText, setReconstructionText] = useState('');
  const [submittingRecon, setSubmittingRecon] = useState(false);
  const [latestResult, setLatestResult] = useState<ReconstructionSubmission | null>(null);

  const extensivePack = useMemo(() => {
    if (!activePassage) return null;
    return buildExtensiveReadingPack(activePassage, questions, 'ch02', aspect);
  }, [activePassage, aspect, questions]);

  const intensiveGuide = useMemo(() => {
    if (!activePassage || !showIntensiveOverlay) return null;
    return buildIntensiveAnnotationGuide(activePassage);
  }, [activePassage, showIntensiveOverlay]);

  const transferPack = useMemo(() => {
    if (!extensivePack) return null;
    const primarySkill =
      extensivePack.globalCheckQuestions[0]?.skillId ?? 'comprehension.main_idea';
    return buildTransferCheckPack(
      primarySkill,
      passages,
      questions,
      attempts,
      activeLearnerId,
      3
    );
  }, [activeLearnerId, attempts, extensivePack, passages, questions]);

  const pastForPassage = useMemo(
    () =>
      reconstructions.filter(
        (r) => r.learnerId === activeLearnerId && r.passageId === activePassage?.id
      ),
    [activeLearnerId, activePassage?.id, reconstructions]
  );

  const displayedResult = latestResult?.passageId === activePassage?.id
    ? latestResult
    : pastForPassage[0] ?? null;

  if (!activePassage || !extensivePack) {
    return null;
  }

  const activeGlobalQ = extensivePack.globalCheckQuestions[globalIdx];
  const isInstantGlobalMcq = activeGlobalQ ? isMultipleChoiceQuestion(activeGlobalQ) : false;

  const handleGlobalSubmit = async (answerOverride?: UserResponse) => {
    const responseToSubmit = answerOverride ?? globalDraft;
    if (!activeGlobalQ || globalFeedback || !isResponseReady(activeGlobalQ, responseToSubmit)) return;
    const evalRes = evaluateAnswer(activeGlobalQ, responseToSubmit!);
    setGlobalFeedback(evalRes);
    await recordAttempt({
      question: activeGlobalQ,
      lessonType: 'practice_review',
      userAnswer: responseToSubmit!,
      correct: evalRes.correct,
      score: evalRes.score,
      usedHint: false,
      responseTimeMs: 9000,
      errorCategory: evalRes.errorCategory,
    });
  };

  const handleGlobalDraftChange = (next: UserResponse) => {
    if (globalFeedback) return;
    setGlobalDraft(next);
    if (isInstantGlobalMcq) {
      void handleGlobalSubmit(next);
    }
  };

  const handleReconstructionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reconstructionText.trim().length < 15 || submittingRecon) return;
    setSubmittingRecon(true);
    try {
      const sub = await submitReconstruction({
        passage: activePassage,
        aspect,
        responseText: reconstructionText,
      });
      setLatestResult(sub);
    } finally {
      setSubmittingRecon(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Passage Selector & Mode Header */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--accent)] flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Extensive Reading &amp; Comprehension Reconstruction</span>
          </p>
          <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
            {extensivePack.readingPurpose}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <label htmlFor="extensive-passage-select" className="sr-only">
            Pilih Teks Bacaan
          </label>
          <select
            id="extensive-passage-select"
            value={activePassage.id}
            onChange={(e) => {
              setSelectedPassageId(e.target.value);
              setGlobalOpen(false);
              setGlobalIdx(0);
              setGlobalDraft(undefined);
              setGlobalFeedback(null);
              setLatestResult(null);
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)] max-w-xs"
          >
            {approvedPassages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({getDomainById(p.domainId).code} · {p.cefrTarget})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowIntensiveOverlay((v) => !v)}
            className="px-3 py-2 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap"
          >
            {showIntensiveOverlay ? 'Tutup Anotasi Intensif' : 'Lihat Fungsi Paragraf'}
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Continuous Uninterrupted Academic Reader */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <PassagePane
            passage={activePassage}
            fontSize={preferences.passageFontSize}
            onFontSizeChange={(next) => void updatePreferences({ passageFontSize: next })}
          />

          {showIntensiveOverlay && intensiveGuide && (
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-3">
              <p className="text-xs font-semibold text-[var(--accent)]">
                Intensive Structural Guide · {activePassage.title}
              </p>
              <div className="divide-y divide-[var(--border)] text-xs">
                {intensiveGuide.paragraphRoles.map((r) => (
                  <div key={r.label} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="font-semibold text-[var(--ink)]">
                      Paragraf {r.label}{' '}
                      {r.discourseSignals.length > 0 && (
                        <span className="text-[var(--accent)] font-normal">
                          · penanda: {r.discourseSignals.join(', ')}
                        </span>
                      )}
                    </p>
                    <p className="text-[var(--ink-secondary)] mt-0.5">{r.roleSummary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Post-Reading Reflection, Global Check, Reconstruction & Transfer */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* 1. Comprehension Reconstruction Card */}
          <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
                Comprehension Reconstruction
              </h2>
              <span className="text-[11px] font-mono-num text-[var(--ink-muted)] whitespace-nowrap shrink-0">
                {pastForPassage.length} tersimpan
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="recon-aspect" className="text-xs text-[var(--ink-muted)]">
                Fokus Rekonstruksi
              </label>
              <select
                id="recon-aspect"
                value={aspect}
                onChange={(e) => setAspect(e.target.value as ReconstructionAspect)}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)]"
              >
                {RECONSTRUCTION_ASPECT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              {extensivePack.reconstructionPrompt.instruction}
            </p>

            <form onSubmit={(e) => void handleReconstructionSubmit(e)} className="flex flex-col gap-3">
              <label htmlFor="reconstruction-textarea" className="sr-only">
                Penjelasan pemahaman Anda dengan kata-kata sendiri
              </label>
              <textarea
                id="reconstruction-textarea"
                rows={4}
                value={reconstructionText}
                onChange={(e) => setReconstructionText(e.target.value)}
                placeholder="Jelaskan argumen utama, bukti pendukung, dan hubungan antarbagian bacaan dengan kata-kata Anda sendiri..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={reconstructionText.trim().length < 15 || submittingRecon}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-bold disabled:opacity-40"
              >
                {submittingRecon ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Evaluasi Pemahaman (Rubrik 4 Kriteria)</span>
              </button>
            </form>

            {displayedResult && (
              <div
                role="status"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 flex flex-col gap-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink)] inline-flex items-center gap-1.5">
                    {displayedResult.rubric.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    )}
                    Skor Rekonstruksi: {Math.round(displayedResult.rubric.overallScore * 100)}%
                  </span>
                  <span className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                    {displayedResult.rubric.mode === 'ai_semantic'
                      ? 'Evaluasi Semantik AI'
                      : 'Evaluasi Tergrounding Lokal'}
                  </span>
                </div>

                <p className="text-[var(--ink-secondary)] leading-relaxed">
                  {displayedResult.rubric.feedbackSummary}
                </p>

                <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px]">
                  <div className="rounded border border-[var(--border)] px-2.5 py-1.5">
                    Inti Gagasan: {Math.round(displayedResult.rubric.mainPointAccuracy * 100)}%
                  </div>
                  <div className="rounded border border-[var(--border)] px-2.5 py-1.5">
                    Keselarasan Bukti: {Math.round(displayedResult.rubric.evidenceAlignment * 100)}%
                  </div>
                  <div className="rounded border border-[var(--border)] px-2.5 py-1.5">
                    Relasi Konsep: {Math.round(displayedResult.rubric.relationshipClarity * 100)}%
                  </div>
                  <div className="rounded border border-[var(--border)] px-2.5 py-1.5">
                    Kelengkapan: {Math.round(displayedResult.rubric.completeness * 100)}%
                  </div>
                </div>

                {displayedResult.rubric.gaps.length > 0 && (
                  <ul className="list-disc list-inside text-[var(--ink-secondary)] space-y-0.5">
                    {displayedResult.rubric.gaps.map((g, i) => (
                      <li key={i}>{g}</li>
                    ))}
                  </ul>
                )}

                {displayedResult.rubric.suggestedCitations.length > 0 && (
                  <p className="text-[11px] text-[var(--ink-muted)] border-t border-[var(--border)] pt-2">
                    Rujukan teks untuk dicek ulang:{' '}
                    {displayedResult.rubric.suggestedCitations[0]}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 2. Post-Reading Reflection & Optional Global Check */}
          <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <span>Refleksi &amp; Cek Global Pasca-Baca</span>
              </h3>
              <button
                type="button"
                onClick={() => setGlobalOpen((v) => !v)}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                {globalOpen
                  ? 'Tutup Cek Global'
                  : `Uji Global (${extensivePack.globalCheckQuestions.length} soal)`}
              </button>
            </div>

            {!globalOpen ? (
              <ul className="list-disc list-inside text-xs text-[var(--ink-secondary)] space-y-1.5">
                {extensivePack.reflectionPrompts.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            ) : activeGlobalQ ? (
              <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-mono-num text-[var(--ink-muted)]">
                  Cek Global {globalIdx + 1}/{extensivePack.globalCheckQuestions.length} ·{' '}
                  {activeGlobalQ.skillLabel}
                </p>
                <p className="text-sm font-semibold text-[var(--ink)]">{activeGlobalQ.prompt}</p>
                <ExerciseRenderer
                  question={activeGlobalQ}
                  passage={activePassage}
                  value={globalDraft}
                  onChange={handleGlobalDraftChange}
                  disabled={Boolean(globalFeedback)}
                  revealCorrect={Boolean(globalFeedback)}
                />
                {globalFeedback && (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    <strong>{globalFeedback.feedbackTitleId}</strong> {globalFeedback.feedbackDetailId}
                  </p>
                )}
                {(!isInstantGlobalMcq || globalFeedback) && (
                  <div className="flex items-center justify-end gap-2">
                    {!globalFeedback ? (
                      <button
                        type="button"
                        onClick={() => void handleGlobalSubmit()}
                        disabled={!isResponseReady(activeGlobalQ, globalDraft)}
                        className="px-4 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-bold disabled:opacity-40"
                      >
                        Periksa
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setGlobalIdx(
                            (i) => (i + 1) % extensivePack.globalCheckQuestions.length
                          );
                          setGlobalDraft(undefined);
                          setGlobalFeedback(null);
                        }}
                        className="px-4 py-2 rounded-lg bg-[var(--ink)] text-[var(--surface)] text-xs font-semibold"
                      >
                        Soal Global Berikutnya →
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </section>

          {/* 3. Unseen Passage Transfer Assessment */}
          {transferPack && (
            <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Transfer Assessment · {transferPack.skillLabel}
                </h3>
                <span className="text-[11px] font-mono-num text-[var(--accent)]">
                  {transferPack.isGenuineUnseenTransfer ? 'Teks Baru' : 'Ulasan Jarak'}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                {transferPack.explanation}
              </p>
              {transferPack.transferQuestions[0] && (
                <button
                  type="button"
                  onClick={() => onOpenQuestion(transferPack.transferQuestions[0])}
                  className="self-start text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Mulai Transfer Check ({transferPack.transferQuestions.length} soal) →
                </button>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
