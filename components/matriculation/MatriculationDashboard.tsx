'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  COMPETENCY_META,
  CORE_COMPETENCIES,
  DEFAULT_MATRICULATION_CONFIG,
  DIFFICULTY_META,
} from '@/lib/matriculation/config';
import {
  createAllInitialCompetencies,
  createDiagnosticSession,
  createInitialCycle,
  createRetentionOrProbeSession,
  detectLowWatermarkBlueprints,
  getDeliveredQuestionIdsForUser,
  getUnusedApprovedQuestions,
  selectAdaptiveSession,
} from '@/lib/matriculation/engine';
import {
  loadMatriculationSnapshot,
  persistMatActiveSession,
  persistMatGeneratedBatch,
  startNextMatCycleStorage,
} from '@/lib/matriculation/storage';
import { formatApiKeyHeader } from '@/lib/ai/tiers';
import { CycleReportView } from './CycleReportView';
import type {
  CompetencyId,
  MatGenerationRecord,
  MatMasteryStatus,
  MatQuestionItem,
  MatriculationSnapshot,
  QuestionGenerationBlueprint,
} from '@/lib/matriculation/types';

const STATUS_STYLE: Record<MatMasteryStatus, string> = {
  Learning: 'text-[var(--ink-muted)] bg-[var(--surface-muted)] border-[var(--border)]',
  Developing: 'text-[var(--warning)] bg-amber-500/10 border-amber-500/25',
  'Provisional Mastery': 'text-[var(--accent)] bg-[var(--accent-soft)] border-[var(--border-accent)]',
  'Confirmed Mastery': 'text-[var(--success)] bg-emerald-500/10 border-emerald-500/30',
  'Retention Review': 'text-sky-400 bg-sky-500/10 border-sky-500/30',
  'Insufficient Item Coverage': 'text-rose-400 bg-rose-500/10 border-rose-500/30',
};

function formatSec(ms: number | null): string {
  if (!ms || ms <= 0) return '—';
  return `${(ms / 1000).toFixed(1)} dtk`;
}

export function MatriculationDashboard() {
  const navigate = useNavigate();
  const { activeLearnerId, aiSettings } = useRhetora();
  const [snapshot, setSnapshot] = useState<MatriculationSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [replenishing, setReplenishing] = useState<CompetencyId | null>(null);
  const [replenishMsg, setReplenishMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const reload = useCallback(async () => {
    const snap = await loadMatriculationSnapshot(activeLearnerId);
    setSnapshot(snap);
    setLoading(false);
  }, [activeLearnerId]);

  useEffect(() => {
    let active = true;
    loadMatriculationSnapshot(activeLearnerId).then((snap) => {
      if (!active) return;
      setSnapshot(snap);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [activeLearnerId]);

  const deliveredIds = useMemo(
    () =>
      snapshot
        ? getDeliveredQuestionIdsForUser(snapshot.attempts, activeLearnerId)
        : new Set<string>(),
    [snapshot, activeLearnerId]
  );

  const lowWatermarkBlueprints = useMemo(
    () =>
      snapshot
        ? detectLowWatermarkBlueprints({
            userId: activeLearnerId,
            questionPool: snapshot.questions,
            attempts: snapshot.attempts,
            competencies: snapshot.competencies,
            learnerMemory: snapshot.learnerMemory,
          })
        : [],
    [snapshot, activeLearnerId]
  );

  const launchSession = async (
    mode: 'diagnostic' | 'adaptive' | 'focus' | 'probe' | 'retention',
    compId?: CompetencyId
  ) => {
    if (!snapshot) return;
    let session;

    if (mode === 'diagnostic') {
      session = createDiagnosticSession({
        userId: activeLearnerId,
        cycleId: snapshot.activeCycle.cycleId,
        questionPool: snapshot.questions,
        attempts: snapshot.attempts,
      });
    } else if (mode === 'probe' && compId) {
      session = createRetentionOrProbeSession({
        userId: activeLearnerId,
        cycleId: snapshot.activeCycle.cycleId,
        competencyId: compId,
        kind: 'probe',
        profile: snapshot.competencies[compId],
        questionPool: snapshot.questions,
        attempts: snapshot.attempts,
      });
    } else if (mode === 'retention' && compId) {
      session = createRetentionOrProbeSession({
        userId: activeLearnerId,
        cycleId: snapshot.activeCycle.cycleId,
        competencyId: compId,
        kind: 'retention',
        profile: snapshot.competencies[compId],
        questionPool: snapshot.questions,
        attempts: snapshot.attempts,
      });
    } else {
      session = selectAdaptiveSession({
        userId: activeLearnerId,
        cycleId: snapshot.activeCycle.cycleId,
        questionPool: snapshot.questions,
        attempts: snapshot.attempts,
        competencies: snapshot.competencies,
        focusCompetencyId: mode === 'focus' ? compId : undefined,
      });
    }

    if (!session || session.questionIds.length === 0) {
      setReplenishMsg({
        kind: 'err',
        text: 'Belum ada soal baru yang tersedia untuk kompetensi ini. Tambah soal via AI atau pilih kompetensi lain.',
      });
      return;
    }

    await persistMatActiveSession(session);
    navigate('/matriculation/session');
  };

  const handleReplenish = async (bp: QuestionGenerationBlueprint) => {
    if (!snapshot) return;
    setReplenishing(bp.competencyId);
    setReplenishMsg(null);

    try {
      const provider = aiSettings.defaultProvider;
      const apiKeyHeader = formatApiKeyHeader(aiSettings.clientApiKeys?.[provider]);
      const res = await fetch('/api/matriculation/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKeyHeader ? { 'x-rhetora-api-key': apiKeyHeader } : {}),
        },
        body: JSON.stringify({
          provider,
          model: aiSettings.routing.question_generator.model,
          fallbackModels: aiSettings.failoverModels?.[provider],
          customBaseUrl: aiSettings.customBaseUrl,
          poolStrategy: aiSettings.poolStrategy === 'round_robin' ? 'round_robin' : 'priority',
          blueprint: bp,
          minimizedLearnerSummary: snapshot.learnerMemory.minimizedAiContextSummary,
          existingFingerprints: snapshot.questions
            .filter((q) => q.competencyId === bp.competencyId)
            .map((q) => q.semanticFingerprint),
          runAiReview: true,
        }),
      });
      const data = (await res.json()) as {
        approved?: MatQuestionItem[];
        record?: MatGenerationRecord;
        message?: string;
      };
      if (!res.ok || !data.record) {
        setReplenishMsg({
          kind: 'err',
          text:
            data.message ||
            'Generasi AI gagal; soal kurasi tetap tersedia dan progres aman.',
        });
        return;
      }

      const approved = data.approved ?? [];
      await persistMatGeneratedBatch(approved, data.record);
      setReplenishMsg({
        kind: 'ok',
        text: `Berhasil menambah ${approved.length} soal valid untuk ${COMPETENCY_META[bp.competencyId].nameId} (${data.record.rejectedCount} ditolak, ${data.record.duplicateCount} duplikat disaring).`,
      });
      await reload();
    } catch {
      setReplenishMsg({
        kind: 'err',
        text: 'Koneksi ke endpoint AI gagal. Soal kurasi tetap bisa digunakan.',
      });
    } finally {
      setReplenishing(null);
    }
  };

  const handleStartNextCycle = async () => {
    if (!snapshot) return;
    const nextNumber = snapshot.activeCycle.cycleNumber + 1;
    const newCycle = createInitialCycle(activeLearnerId, nextNumber);
    const resetComps = createAllInitialCompetencies();
    // Carry forward starting difficulty slightly for continuity while confirming fresh mastery
    for (const id of CORE_COMPETENCIES) {
      const prevDiff = snapshot.competencies[id].currentDifficulty;
      resetComps[id].currentDifficulty = Math.max(1, Math.min(5, prevDiff)) as typeof resetComps[typeof id]['currentDifficulty'];
      resetComps[id].weakConceptIds = snapshot.competencies[id].weakConceptIds.slice(0, 4);
    }
    await startNextMatCycleStorage({
      newCycle,
      resetCompetencies: resetComps,
      userId: activeLearnerId,
    });
    await reload();
  };

  if (loading || !snapshot) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-[var(--ink-muted)] text-sm gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
        <span>Memuat sistem matrikulasi adaptif...</span>
      </div>
    );
  }

  const confirmedCount = CORE_COMPETENCIES.filter(
    (id) => snapshot.competencies[id].masteryStatus === 'Confirmed Mastery'
  ).length;
  const totalUnused = getUnusedApprovedQuestions(snapshot.questions, deliveredIds).length;
  const needsDiagnostic =
    snapshot.activeCycle.cycleStatus === 'diagnostic_pending' &&
    snapshot.attempts.length === 0;
  const priorityComp = [...CORE_COMPETENCIES].sort((a, b) => {
    const pa = snapshot.competencies[a];
    const pb = snapshot.competencies[b];
    if (pa.masteryStatus === 'Confirmed Mastery') return 1;
    if (pb.masteryStatus === 'Confirmed Mastery') return -1;
    return (pa.accuracyPercent ?? -1) - (pb.accuracyPercent ?? -1);
  })[0];

  const completedCycles = snapshot.cycles.filter((c) => c.cycleStatus === 'completed');

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-6"
    >
      {/* Entry Hero Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative overflow-hidden rhetora-hero-gradient text-white rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-12 w-64 h-64 rounded-full border border-white/25 bg-white/10"
          />
          <div className="relative z-10">
            <p className="text-xs font-semibold text-white/90 mb-2 inline-flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>
                Adaptive Matriculation · Siklus #{snapshot.activeCycle.cycleNumber}
              </span>
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Build your fluency, one concept at a time.
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-white/90 max-w-xl leading-relaxed">
              Latih 8 klaster fondasi bahasa Inggris—dari kosakata, tata bahasa, parafrasa, kohesi,
              gagasan utama, pemindaian bukti, inferensi, hingga komunikasi terapan—dalam sesi
              mikro lintas disiplin ilmu.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-3">
            {snapshot.activeSession ? (
              <Link
                to="/matriculation/session"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111118] hover:bg-[#1B1B26] text-white text-sm font-bold shadow-lg shadow-black/25"
              >
                <span>Lanjutkan Sesi ({snapshot.activeSession.currentIndex + 1}/{snapshot.activeSession.questionIds.length})</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            ) : needsDiagnostic ? (
              <button
                type="button"
                onClick={() => void launchSession('diagnostic')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111118] hover:bg-[#1B1B26] text-white text-sm font-bold shadow-lg shadow-black/25"
              >
                <span>Mulai Diagnostik Awal ({DEFAULT_MATRICULATION_CONFIG.diagnosticTargetSize} Soal)</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void launchSession('adaptive')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#111118] hover:bg-[#1B1B26] text-white text-sm font-bold shadow-lg shadow-black/25"
              >
                <span>Lanjutkan Latihan Adaptif</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <span className="text-xs font-medium text-white/90">
              {totalUnused} soal unik siap pakai
            </span>
          </div>
        </div>

        {/* Cycle Status & Priority */}
        <div className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="font-display text-base font-bold text-[var(--ink)]">Status Siklus</p>
            <p className="font-mono-num text-4xl font-bold text-[var(--ink)] mt-2 leading-none">
              {confirmedCount}/{CORE_COMPETENCIES.length}
            </p>
            <p className="text-xs text-[var(--ink-muted)] mt-1.5">
              klaster kompetensi terkonfirmasi mastery
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] p-4 flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-[var(--accent)]">Prioritas Berikutnya</p>
            <p className="text-sm font-bold text-[var(--ink)]">
              {COMPETENCY_META[priorityComp].nameId} ({priorityComp})
            </p>
            <p className="text-xs text-[var(--ink-secondary)]">
              Target 5 benar beruntun untuk uji promosi Level berikutnya.
            </p>
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] border-t border-[var(--border)] pt-3">
            <span>Soal unik selesai</span>
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {deliveredIds.size} soal
            </span>
          </div>
        </div>
      </section>

      {/* Active Cycle Completed Report */}
      {snapshot.activeCycle.cycleStatus === 'completed' && snapshot.activeCycle.report && (
        <CycleReportView
          cycle={snapshot.activeCycle}
          onStartNextCycle={() => void handleStartNextCycle()}
        />
      )}

      {/* 8 Independent Competency Clusters */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">
              8 Klaster Kompetensi Inti
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Setiap klaster punya level kesulitan, penguasaan, dan kecepatan pemrosesan independen.
            </p>
          </div>
          <span className="text-xs font-mono-num text-[var(--ink-muted)]">
            Alokasi adaptif: 60% Fokus · 25% Progresi · 15% Retensi
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {CORE_COMPETENCIES.map((compId) => {
            const meta = COMPETENCY_META[compId];
            const profile = snapshot.competencies[compId];
            const unused = getUnusedApprovedQuestions(snapshot.questions, deliveredIds, compId);
            const unusedAtLvl = unused.filter((q) => q.difficultyLevel === profile.currentDifficulty);
            const hasProbe = Boolean(profile.promotionProbe?.active);
            const hasRetentionDue =
              profile.masteryStatus === 'Retention Review' || profile.retentionStatus === 'due';

            return (
              <div
                key={compId}
                className={`bg-[var(--surface)] border rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all ${
                  hasProbe || hasRetentionDue
                    ? 'rhetora-card-glow border-[var(--border-accent)]'
                    : 'border-[var(--border)] hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-[11px] font-bold text-[var(--accent)] whitespace-nowrap">
                        {meta.sectionLabel}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${STATUS_STYLE[profile.masteryStatus]}`}
                      >
                        {profile.masteryStatus}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-[var(--ink)] leading-snug">
                      {meta.nameId}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)] truncate">{meta.nameEn}</p>
                  </div>

                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {meta.objectiveId}
                  </p>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl bg-[var(--surface-muted)] px-2 py-2.5">
                      <p className="font-mono-num text-sm font-bold text-[var(--ink)]">
                        Lv.{profile.currentDifficulty}
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)] truncate">
                        {DIFFICULTY_META[profile.currentDifficulty].name}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-muted)] px-2 py-2.5">
                      <p className="font-mono-num text-sm font-bold text-[var(--ink)]">
                        {profile.accuracyPercent !== null ? `${profile.accuracyPercent}%` : '—'}
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)]">
                        {profile.validAttemptsCount}/{DEFAULT_MATRICULATION_CONFIG.provisionalMinValidSamples} soal
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--surface-muted)] px-2 py-2.5">
                      <p className="font-mono-num text-sm font-bold text-[var(--ink)] inline-flex items-center gap-0.5">
                        <Clock className="w-3 h-3 text-[var(--ink-muted)]" aria-hidden="true" />
                        {formatSec(profile.medianResponseTimeMs)}
                      </p>
                      <p className="text-[10px] text-[var(--ink-muted)] capitalize">
                        {profile.fluency.trend === 'improving'
                          ? 'makin cepat'
                          : profile.fluency.trend === 'slowing'
                            ? 'melambat'
                            : 'fluency'}
                      </p>
                    </div>
                  </div>

                  {/* Consecutive streak toward promotion probe */}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--ink-muted)] inline-flex items-center gap-1">
                      <Zap className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                      Streak promosi
                    </span>
                    <span className="font-mono-num font-semibold text-[var(--ink)]">
                      {profile.consecutiveCorrect}/{DEFAULT_MATRICULATION_CONFIG.promotionStreakRequired}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                    <div
                      className="h-full rhetora-btn-gradient transition-[width] duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          (profile.consecutiveCorrect /
                            DEFAULT_MATRICULATION_CONFIG.promotionStreakRequired) *
                            100
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Action Button */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  <span className="text-[11px] font-mono-num text-[var(--ink-muted)] whitespace-nowrap">
                    {unusedAtLvl.length} Lv.{profile.currentDifficulty} · {unused.length}
                  </span>
                  {hasProbe ? (
                    <button
                      type="button"
                      onClick={() => void launchSession('probe', compId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl rhetora-btn-gradient text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>Uji Promosi</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ) : hasRetentionDue ? (
                    <button
                      type="button"
                      onClick={() => void launchSession('retention', compId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/35 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <span>Cek Retensi</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void launchSession('focus', compId)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--accent)] hover:text-white border border-[var(--border)] hover:border-transparent text-xs font-semibold text-[var(--ink)] whitespace-nowrap shrink-0 transition-colors"
                    >
                      <span>Latih Fokus</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* AI Replenishment & Low-Watermark Monitor */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Infrastruktur Soal AI (Low-Watermark)</span>
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
              Otomatis memantau sisa soal unik (&lt; 5 per level). Jika AI belum dikonfigurasi,
              bank soal kurasi tetap berjalan normal.
            </p>
          </div>
          <Link
            to="/settings"
            className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
          >
            Atur Pool 6 API Key →
          </Link>
        </div>

        {replenishMsg && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs flex items-center gap-2 ${
              replenishMsg.kind === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
            }`}
          >
            {replenishMsg.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
            <span>{replenishMsg.text}</span>
          </div>
        )}

        {lowWatermarkBlueprints.length === 0 ? (
          <div className="rounded-xl bg-[var(--surface-muted)]/70 border border-[var(--border)] px-4 py-3 text-xs text-[var(--ink-secondary)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--success)] shrink-0" aria-hidden="true" />
            <span>
              Semua level aktif masih memiliki ≥ {DEFAULT_MATRICULATION_CONFIG.lowWatermarkThreshold}{' '}
              soal unik yang siap digunakan ({totalUnused} total soal tersisa).
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {lowWatermarkBlueprints.map((bp) => (
              <div
                key={`${bp.competencyId}-${bp.difficultyLevel}`}
                className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-accent)] p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--ink)]">
                    {COMPETENCY_META[bp.competencyId].nameId} · Lv.{bp.difficultyLevel}
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 line-clamp-2">
                    {bp.reason}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={replenishing !== null}
                  onClick={() => void handleReplenish(bp)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl rhetora-btn-gradient text-white text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {replenishing === bp.competencyId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Generate +{bp.batchSize}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Previous Completed Cycles */}
      {completedCycles.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Arsip Siklus Sebelumnya
          </h2>
          {completedCycles
            .filter((c) => c.cycleId !== snapshot.activeCycle.cycleId)
            .map((c) => (
              <CycleReportView key={c.cycleId} cycle={c} />
            ))}
        </section>
      )}
    </motion.div>
  );
}
