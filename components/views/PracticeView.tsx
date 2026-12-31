'use client';

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Layers,
  Loader2,
  Repeat,
  Search,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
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
import {
  buildAdaptiveRemediation,
  buildAllStageQuestionGroups,
  buildTransferCheckPack,
} from '@/lib/learning';
import { STAGE_1_CHAPTERS } from '@/lib/rhetora/curriculum';
import { evaluateAnswer } from '@/lib/rhetora/evaluation';
import { vectorStore } from '@/lib/intelligence/vector-store';
import type { VectorSearchResult } from '@/lib/intelligence/types';
import { getCanonicalEntityBySkillId } from '@/lib/graph';
import type { InterventionOutcome, OrchestrationCycleResult } from '@/lib/graph/types';
import { PassagePane } from '@/components/PassagePane';
import {
  ExerciseRenderer,
  isMultipleChoiceQuestion,
  isResponseReady,
} from '@/components/exercises/ExerciseRenderer';
import { ExtensiveReconstructionPanel } from '@/components/views/ExtensiveReconstructionPanel';
import type { EvaluationResult, Question, UserResponse } from '@/lib/rhetora/types';

const INTERVENTION_OUTCOME_LABELS: Record<InterventionOutcome, string> = {
  pending: 'Menunggu evaluasi ulang',
  immediate_gain: 'Peningkatan awal',
  sustained_gain: 'Peningkatan berkelanjutan',
  cross_context_consistent: 'Konsisten lintas konteks',
  transfer_verified: 'Transfer terverifikasi',
  no_gain: 'Perlu penyesuaian strategi',
};

const RETENTION_STATUS_LABELS = {
  new: 'Baru dijadwalkan',
  scheduled: 'Terjadwal',
  due: 'Jatuh tempo sekarang',
  strengthened: 'Diperkuat mandiri',
  needs_reinforcement: 'Perlu penguatan',
} as const;

export function PracticeView({
  initialTab = 'hub',
  initialPassageId,
}: {
  initialTab?: 'hub' | 'extensive' | 'bank';
  initialPassageId?: string;
}) {
  const {
    passages,
    questions,
    attempts,
    skills,
    preferences,
    updatePreferences,
    intelligenceConfig,
    recordAttempt,
    diagnosticGraph,
    lastDiagnosticTrigger,
    runAdaptiveDiagnosis,
    startTargetedIntervention,
    hybridOverview,
    activeLearnerId,
  } = useRhetora();

  const [tab, setTab] = useState<'hub' | 'extensive' | 'bank'>(initialTab);
  const [domainFilter, setDomainFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'keyword' | 'semantic' | 'hybrid'>('hybrid');
  const [searching, setSearching] = useState(false);
  const [searchNote, setSearchNote] = useState<string | null>(null);
  const [searchHits, setSearchHits] = useState<VectorSearchResult[] | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [activeSourceLabel, setActiveSourceLabel] = useState<string>('Latihan Terarah');
  const [draftAnswer, setDraftAnswer] = useState<UserResponse | undefined>(undefined);
  const [feedback, setFeedback] = useState<EvaluationResult | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);
  const [activeDiagnosis, setActiveDiagnosis] = useState<OrchestrationCycleResult | null>(null);
  const [interventionNote, setInterventionNote] = useState<string | null>(null);

  const recommendations = useMemo(
    () => buildAdaptiveRecommendations(skills, questions, attempts, 6),
    [skills, questions, attempts]
  );

  const allGroups = useMemo(
    () => buildAllStageQuestionGroups(STAGE_1_CHAPTERS, questions, passages),
    [passages, questions]
  );

  const remediationPlans = useMemo(() => {
    const struggling = recommendations.filter((r) => r.state === 'STRUGGLING');
    return struggling.map((rec) =>
      buildAdaptiveRemediation(rec.skillId, allGroups, attempts, activeLearnerId)
    );
  }, [activeLearnerId, allGroups, attempts, recommendations]);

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
    const base = questions
      .filter((q) => q.validationStatus === 'approved')
      .filter((q) => {
        if (domainFilter !== 'all') {
          const p = pMap.get(q.passageId);
          if (!p || p.domainId !== domainFilter) return false;
        }
        if (typeFilter !== 'all' && q.type !== typeFilter) return false;
        return true;
      });

    if (!searchHits) return base;

    const scoreByQuestionId = new Map<string, number>();
    const scoreByPassageId = new Map<string, number>();
    for (const hit of searchHits) {
      if (hit.record.kind === 'question') {
        const rawId = hit.record.id.replace(/^question:/, '');
        scoreByQuestionId.set(rawId, hit.combinedScore);
      } else if (hit.record.kind === 'passage') {
        const rawId = hit.record.id.replace(/^passage:/, '');
        scoreByPassageId.set(rawId, hit.combinedScore);
      }
    }

    return base
      .map((q) => {
        const direct = scoreByQuestionId.get(q.id);
        const viaPassage = scoreByPassageId.get(q.passageId);
        const best = Math.max(direct ?? -1, viaPassage !== undefined ? viaPassage * 0.92 : -1);
        return { q, best };
      })
      .filter((x) => x.best >= 0)
      .sort((a, b) => b.best - a.best)
      .map((x) => x.q);
  }, [questions, passages, domainFilter, typeFilter, searchHits]);

  const rankSignalMap = useMemo(() => {
    const map = new Map<string, { score: number; mode: 'semantic' | 'keyword' | 'hybrid' }>();
    if (!searchHits) return map;
    for (const hit of searchHits) {
      if (hit.record.kind === 'question') {
        const rawId = hit.record.id.replace(/^question:/, '');
        map.set(rawId, { score: hit.similarityScore || hit.keywordScore, mode: hit.mode });
      }
    }
    return map;
  }, [searchHits]);

  const runBankSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchHits(null);
      setSearchNote(null);
      return;
    }

    setSearching(true);
    setSearchNote(null);

    try {
      const meta = await vectorStore.getIndexMetadata();
      const useSemantic =
        intelligenceConfig.embeddingEnabled &&
        searchMode !== 'keyword' &&
        meta !== null &&
        meta.documentCount > 0;

      if (!useSemantic) {
        const qLower = q.toLowerCase();
        const pMap = new Map(passages.map((p) => [p.id, p]));
        const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
        const localHits: VectorSearchResult[] = [];
        for (const item of questions) {
          if (item.validationStatus !== 'approved') continue;
          const p = pMap.get(item.passageId);
          const hay = `${item.prompt} ${item.skillLabel} ${p?.title ?? ''} ${p?.paragraphs.map((pr) => pr.text).join(' ') ?? ''}`.toLowerCase();
          const matched = tokens.filter((t) => hay.includes(t)).length;
          if (matched > 0) {
            localHits.push({
              record: {
                id: `question:${item.id}`,
                kind: 'question',
                title: item.skillLabel,
                text: item.prompt,
                metadata: {
                  chapterId: item.chapterId,
                  passageId: item.passageId,
                  questionType: item.type,
                  cefrTarget: item.cefrTarget,
                },
                model: 'lexical',
                dimensions: 768,
                embeddingVersion: 'local',
                contentHash: '',
                indexedAt: '',
              },
              similarityScore: 0,
              keywordScore: matched / Math.max(1, tokens.length),
              combinedScore: matched / Math.max(1, tokens.length),
              rank: 0,
              mode: 'keyword',
            });
          }
        }
        setSearchHits(localHits);
        if (searchMode !== 'keyword') {
          setSearchNote(
            !intelligenceConfig.embeddingEnabled
              ? 'Embedding 2 nonaktif di Pengaturan — menampilkan hasil pencarian kata kunci lokal.'
              : 'Indeks semantik belum dibuat — buka Intelligence Lab untuk melakukan indexing agar mode semantik aktif.'
          );
        } else {
          setSearchNote(`Ditemukan ${localHits.length} kecocokan kata kunci lokal.`);
        }
        return;
      }

      const res = await fetch('/api/intelligence/embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'query',
          text: q,
          taskFormat: 'search_query',
          dimensions: meta.dimensions,
        }),
      });
      const data = (await res.json()) as { vector?: number[]; model?: string; message?: string };
      if (!res.ok || !data.vector) {
        setSearchNote(
          data.message || 'Gagal memanggil Embedding 2 — gunakan mode Keyword atau periksa status server.'
        );
        return;
      }

      const hits = await vectorStore.search(data.vector, q, {
        topK: 40,
        mode: searchMode,
        expectedModel: meta.model,
        expectedDimensions: meta.dimensions,
        filters: { kinds: ['question', 'passage'] },
        hybridWeight: intelligenceConfig.hybridWeight,
      });
      setSearchHits(hits);
      setSearchNote(
        `Mode ${searchMode === 'hybrid' ? 'Hybrid RRF' : 'Semantic'} · ${meta.model} (${meta.dimensions} dim). Skor adalah sinyal pemeringkatan, bukan probabilitas.`
      );
    } catch {
      setSearchNote('Terjadi kesalahan saat mencari indeks vektor.');
    } finally {
      setSearching(false);
    }
  };

  const clearBankSearch = () => {
    setSearchQuery('');
    setSearchHits(null);
    setSearchNote(null);
  };

  const openPracticeQuestion = (q: Question, sourceLabel = 'Latihan Terarah') => {
    setActiveQuestion(q);
    setActiveSourceLabel(sourceLabel);
    setDraftAnswer(undefined);
    setFeedback(null);
    setActiveDiagnosis(null);
    setInterventionNote(null);
  };

  const startRetentionReviewForSkill = (skillId: string, skillLabel: string) => {
    const transfer = buildTransferCheckPack(
      skillId,
      passages,
      questions,
      attempts,
      activeLearnerId,
      2
    );
    const chosen = transfer.transferQuestions[0] ?? questions.find((q) => q.skillId === skillId);
    if (chosen) {
      openPracticeQuestion(
        chosen,
        `Tinjauan Retensi Berjarak · ${skillLabel} (${transfer.isGenuineUnseenTransfer ? 'Teks Baru' : 'Penguatan'})`
      );
    }
  };

  const activePassage = activeQuestion
    ? passages.find((p) => p.id === activeQuestion.passageId)
    : undefined;

  const isInstantMcq = activeQuestion ? isMultipleChoiceQuestion(activeQuestion) : false;

  const submitReview = async (answerOverride?: UserResponse) => {
    const responseToSubmit = answerOverride ?? draftAnswer;
    if (!activeQuestion || feedback || !isResponseReady(activeQuestion, responseToSubmit)) return;
    const res = evaluateAnswer(activeQuestion, responseToSubmit!);
    setFeedback(res);
    setActiveDiagnosis(null);
    setInterventionNote(null);
    await recordAttempt({
      question: activeQuestion,
      lessonType: 'practice_review',
      userAnswer: responseToSubmit!,
      correct: res.correct,
      score: res.score,
      usedHint: false,
      responseTimeMs: 8000,
      errorCategory: res.errorCategory,
    });
  };

  const handleDraftChange = (next: UserResponse) => {
    if (feedback) return;
    setDraftAnswer(next);
    if (isInstantMcq) {
      void submitReview(next);
    }
  };

  const handleRequestDiagnosis = async () => {
    if (!activeQuestion || !feedback || diagnosing) return;
    const comp = getCanonicalEntityBySkillId(activeQuestion.skillId);
    if (!comp) return;
    setDiagnosing(true);
    setInterventionNote(null);
    try {
      const cycle = await runAdaptiveDiagnosis({
        competencyId: comp.id,
        question: activeQuestion,
        learnerAnswer:
          typeof draftAnswer === 'string'
            ? draftAnswer
            : JSON.stringify(draftAnswer ?? ''),
        deterministicCorrect: feedback.correct,
        deterministicErrorCategory: feedback.errorCategory,
        explicitRequest: true,
        useRemoteAI: true,
      });
      setActiveDiagnosis(cycle);
    } finally {
      setDiagnosing(false);
    }
  };

  const handleStartTargetedIntervention = async () => {
    if (!activeDiagnosis?.interventionPlan) return;
    const plan = activeDiagnosis.interventionPlan;
    await startTargetedIntervention({
      competencyId: plan.targetCompetencyId,
      plan,
      baselineContextDomain: activePassage?.domainId,
    });
    const nextQ = questions.find((q) => plan.recommendedQuestionIds.includes(q.id));
    if (nextQ) {
      openPracticeQuestion(nextQ, `Intervensi Terarah · ${plan.strategyLabel}`);
    } else {
      setInterventionNote(
        'Intervensi tercatat. Belum ada soal konteks segar tersisa — buka Generator AI untuk membuat latihan tervalidasi.'
      );
    }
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
            {activeSourceLabel} · {EXERCISE_TYPE_LABELS[activeQuestion.type]}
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
              onChange={handleDraftChange}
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

            {feedback && !feedback.correct && lastDiagnosticTrigger?.shouldEscalate && !activeDiagnosis && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3.5 text-xs flex flex-col gap-2">
                <p className="text-[var(--ink)] font-medium">
                  Pola kesulitan mulai terlihat pada kompetensi ini.
                </p>
                <p className="text-[var(--ink-secondary)] leading-relaxed">
                  {lastDiagnosticTrigger.summaryId}
                </p>
              </div>
            )}

            {activeDiagnosis && (
              <div className="rounded-lg border border-[var(--accent)]/40 bg-[var(--surface-muted)]/60 p-4 text-xs flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Diagnosis &amp; Rencana Latihan
                  </span>
                  {activeDiagnosis.degradedProviders.length > 0 && (
                    <span className="text-[11px] text-amber-400">
                      Mode deterministik/parsial
                    </span>
                  )}
                </div>

                {activeDiagnosis.diagnosticExplanation ? (
                  <div className="flex flex-col gap-1.5 text-[var(--ink-secondary)] leading-relaxed">
                    <p className="text-[var(--ink)]">{activeDiagnosis.diagnosticExplanation.summary}</p>
                    {activeDiagnosis.diagnosticExplanation.suspectedMisunderstanding && (
                      <p>
                        <strong>Dugaan kendala:</strong>{' '}
                        {activeDiagnosis.diagnosticExplanation.suspectedMisunderstanding}
                      </p>
                    )}
                    {activeDiagnosis.diagnosticExplanation.alternativeExplanation && (
                      <p className="text-[var(--ink-muted)]">
                        <strong>Kemungkinan lain (hipotesis):</strong>{' '}
                        {activeDiagnosis.diagnosticExplanation.alternativeExplanation}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[var(--ink-secondary)] leading-relaxed">
                    {activeDiagnosis.interventionPlan?.selectionReason ??
                      'Evaluasi selesai secara deterministik berdasarkan riwayat bukti nyata.'}
                  </p>
                )}

                {activeDiagnosis.interventionPlan && (
                  <div className="border-t border-[var(--border)] pt-2.5 flex flex-col gap-2">
                    <div>
                      <p className="text-[var(--ink)] font-medium">
                        Langkah berikutnya: {activeDiagnosis.interventionPlan.strategyLabel}
                      </p>
                      <p className="text-[var(--ink-muted)] mt-0.5">
                        {activeDiagnosis.interventionPlan.resourceAction === 'use_existing_library'
                          ? `${activeDiagnosis.interventionPlan.recommendedQuestionIds.length} soal konteks baru siap dipakai.`
                          : 'Soal konteks segar masih terbatas di pustaka.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {activeDiagnosis.interventionPlan.resourceAction === 'use_existing_library' ? (
                        <button
                          type="button"
                          onClick={() => void handleStartTargetedIntervention()}
                          className="px-3.5 py-2 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] font-semibold text-xs hover:bg-[var(--accent-hover)]"
                        >
                          Mulai Latihan Terarah →
                        </button>
                      ) : (
                        <Link
                          to="/generator"
                          className="px-3.5 py-2 rounded-xl border border-[var(--accent)] text-[var(--accent)] font-semibold text-xs hover:bg-[var(--accent-soft)]"
                        >
                          Buat Soal Tervalidasi →
                        </Link>
                      )}
                    </div>
                  </div>
                )}
                {interventionNote && (
                  <p className="text-[var(--ink-muted)]">{interventionNote}</p>
                )}
              </div>
            )}

            {(!isInstantMcq || feedback) && (
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                {!feedback ? (
                  <button
                    type="button"
                    onClick={() => void submitReview()}
                    disabled={!isResponseReady(activeQuestion, draftAnswer)}
                    className="px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-sm font-bold disabled:opacity-40"
                  >
                    Periksa Jawaban
                  </button>
                ) : (
                <>
                  {!feedback.correct && (
                    <button
                      type="button"
                      onClick={() => void handleRequestDiagnosis()}
                      disabled={diagnosing}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[var(--border)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--ink)] disabled:opacity-50"
                    >
                      {diagnosing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
                      )}
                      <span>{activeDiagnosis ? 'Perbarui Diagnosis' : 'Diagnosis Mendalam'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveQuestion(null)}
                    className="px-5 py-2.5 rounded-xl bg-[var(--ink)] text-[var(--surface)] text-sm font-bold"
                  >
                    Selesai Tinjau
                  </button>
                </>
              )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const combinedRetention = [
    ...hybridOverview.retentionDueItems,
    ...hybridOverview.retentionUpcomingItems,
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-7"
    >
      <header className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--accent)] mb-1">
            Fokus · Ulasan Berjarak · Bank Soal
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            Practice Hub
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-2xl">
            Ulas skill yang perlu diperkuat, baca teks secara utuh, atau jelajahi bank soal tervalidasi.
          </p>
        </div>

        <div className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)] self-start shrink-0">
          <button
            type="button"
            onClick={() => setTab('hub')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              tab === 'hub'
                ? 'rhetora-btn-gradient text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Fokus &amp; Retensi ({hybridOverview.retentionDueItems.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('extensive')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              tab === 'extensive'
                ? 'rhetora-btn-gradient text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Baca Utuh &amp; Ringkas
          </button>
          <button
            type="button"
            onClick={() => setTab('bank')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
              tab === 'bank'
                ? 'rhetora-btn-gradient text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            Bank Soal ({questions.filter((q) => q.validationStatus === 'approved').length})
          </button>
        </div>
      </header>

      {tab === 'hub' && (
        <div className="flex flex-col gap-6">
          {/* Spaced Long-Term Retention Queue */}
          <section className="bg-[var(--surface)] border rhetora-card-glow rounded-3xl p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-[var(--ink)] flex items-center gap-2">
                  <Repeat className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                  <span>Antrean Ulasan Berjarak</span>
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  Jadwal adaptif untuk memperpanjang interval recall mandiri: <span className="font-mono-num text-[var(--ink)]">1h → 3h → 7h → 14h → 30h</span>
                </p>
              </div>
              <span className="font-mono-num text-xs text-[var(--ink-muted)] shrink-0">
                {hybridOverview.retentionDueItems.length} jatuh tempo · {hybridOverview.retentionUpcomingItems.length} terjadwal
              </span>
            </div>

            {combinedRetention.length === 0 ? (
              <div className="py-4 text-sm text-[var(--ink-secondary)] flex flex-col gap-2">
                <p>
                  Belum ada jadwal retensi berjarak. Selesaikan latihan atau Question Group pertama agar Rhetora mulai melacak retensi jangka panjang Anda.
                </p>
                <Link
                  to="/path"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline self-start"
                >
                  Buka Jalur Belajar <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {combinedRetention.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--canvas)]/50 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--ink)]">{item.skillLabel}</span>
                        <span
                          className={`font-mono-num text-[11px] font-medium ${
                            item.retentionStatus === 'due' ||
                            item.retentionStatus === 'needs_reinforcement'
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {RETENTION_STATUS_LABELS[item.retentionStatus]}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        {item.dueReason}
                      </p>
                      <p className="text-xs text-[var(--ink)]">
                        <strong>Poin recall:</strong> {item.promptToRecall}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--ink-muted)]">
                      <span className="font-mono-num inline-flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                        Terakhir: {new Date(item.lastPracticedAt).toLocaleDateString('id-ID')} · Interval {item.currentIntervalDays} hari
                      </span>
                      <button
                        type="button"
                        onClick={() => startRetentionReviewForSkill(item.skillId, item.skillLabel)}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        Mulai Tinjauan Retensi →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                Rekomendasi Keterampilan
              </h2>
              {recommendations.length === 0 ? (
                <div className="py-6 text-sm text-[var(--ink-secondary)] flex flex-col gap-3">
                  <p>
                    Belum ada riwayat keterampilan. Selesaikan satu pelajaran di Stage I agar mesin adaptif dapat menyusun rekomendasi prioritas.
                  </p>
                  <Link
                    to="/path"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] hover:underline self-start"
                  >
                    Buka Jalur Belajar <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {recommendations.map((rec) => {
                    const rem = remediationPlans.find((r) => r.targetSkillId === rec.skillId);
                    return (
                      <div key={rec.skillId} className="py-4 first:pt-0 last:pb-0 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="text-sm font-bold text-[var(--ink)]">{rec.label}</h3>
                          <span className="font-mono-num text-xs font-semibold text-[var(--warning)]">
                            {rec.state}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-secondary)]">{rec.reasonId}</p>
                        {rem && rem.prerequisiteGroups.length > 0 && (
                          <p className="text-xs text-[var(--ink-muted)]">
                            <strong>Akar prasyarat:</strong> {rem.rationale}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-4">
                          {rec.recommendedQuestions[0] && (
                            <button
                              type="button"
                              onClick={() =>
                                openPracticeQuestion(
                                  rec.recommendedQuestions[0],
                                  `Latihan Konteks Segar · ${rec.label}`
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--accent)] text-[var(--ink)] hover:text-white border border-[var(--border)] hover:border-transparent text-xs font-semibold transition-colors"
                            >
                              Latih Konteks Baru →
                            </button>
                          )}
                          {rem?.prerequisiteGroups[0] && (
                            <Link
                              to={`/lesson/${rem.prerequisiteGroups[0].chapterId}/guided_practice?groupId=${rem.prerequisiteGroups[0].id}`}
                              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                            >
                              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                              Latih prasyarat ({rem.prerequisiteGroups[0].skillLabel})
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
              <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                Tinjauan Kesalahan Terbaru
              </h2>
              {recentMistakes.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 gap-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7 text-[var(--success)]" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-display text-lg font-bold text-[var(--ink)]">Semua Bersih!</p>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 max-w-xs leading-relaxed">
                      Belum ada kesalahan yang perlu ditinjau. Lanjutkan latihan lintas domain untuk uji pemahamanmu.
                    </p>
                  </div>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                    Tidak ada antrean tinjauan
                  </span>
                </div>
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
                        onClick={() => openPracticeQuestion(question, 'Tinjauan Kesalahan')}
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

          {diagnosticGraph.interventions.length > 0 && (
            <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-3">
              <h2 className="font-display text-lg font-semibold text-[var(--ink)]">
                Pelacakan Intervensi &amp; Evaluasi Ulang
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {diagnosticGraph.interventions.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 p-3.5 text-xs flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[var(--ink)]">{item.strategy}</span>
                      <span className="font-mono-num text-[11px] text-[var(--accent)]">
                        {INTERVENTION_OUTCOME_LABELS[item.outcome]}
                      </span>
                    </div>
                    <p className="text-[var(--ink-muted)] font-mono-num">
                      Sebelum:{' '}
                      {typeof item.beforeEstimate === 'number'
                        ? `${Math.round(item.beforeEstimate * 100)}%`
                        : '—'}{' '}
                      · Sesudah:{' '}
                      {typeof item.afterEstimate === 'number'
                        ? `${Math.round(item.afterEstimate * 100)}%`
                        : '—'}
                    </p>
                    {item.transferContextDomain && (
                      <p className="text-emerald-400">
                        Konteks baru: {item.transferContextDomain}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'extensive' && (
        <ExtensiveReconstructionPanel
          initialPassageId={initialPassageId}
          onOpenQuestion={(q) => openPracticeQuestion(q, 'Transfer Assessment · Teks Baru')}
        />
      )}

      {tab === 'bank' && (
        <section className="flex flex-col gap-5">
          <form
            onSubmit={(e) => void runBankSearch(e)}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 flex flex-col gap-3"
          >
            <div className="flex flex-col md:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari soal secara semantik atau kata kunci (mis. parafasa klaim peneliti / implied bias)..."
                  aria-label="Cari soal di Bank Soal"
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-8 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearBankSearch}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <select
                value={searchMode}
                onChange={(e) =>
                  setSearchMode(e.target.value as 'keyword' | 'semantic' | 'hybrid')
                }
                aria-label="Mode pencarian"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--ink)]"
              >
                <option value="hybrid">Hybrid (RRF)</option>
                <option value="semantic">Semantic (Embedding 2)</option>
                <option value="keyword">Keyword Lokal</option>
              </select>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-ink)] text-xs font-bold disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Cari</span>
              </button>
            </div>
            {searchNote && (
              <p className="text-[11px] text-[var(--ink-secondary)]">
                {searchNote}{' '}
                {searchNote.includes('Intelligence Lab') && (
                  <Link to="/lab" className="text-[var(--accent)] font-medium hover:underline">
                    Buka Intelligence Lab →
                  </Link>
                )}
              </p>
            )}
          </form>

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
              const signal = rankSignalMap.get(q.id);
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
                      {signal && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-[var(--ink-secondary)]">
                            {signal.mode === 'keyword' ? 'kw' : 'cos'} {signal.score.toFixed(2)}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[var(--ink)] line-clamp-1">{q.prompt}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openPracticeQuestion(q, 'Bank Soal')}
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
