'use client';

import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  RotateCcw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { COMPETENCY_META, DIFFICULTY_META } from '@/lib/matriculation/config';
import type { MatCycleRecord } from '@/lib/matriculation/types';

function formatSec(ms: number | null): string {
  if (ms === null || ms <= 0) return '—';
  return `${(ms / 1000).toFixed(1)} dtk`;
}

export function CycleReportView({
  cycle,
  onStartNextCycle,
}: {
  cycle: MatCycleRecord;
  onStartNextCycle?: () => void;
}) {
  const report = cycle.report;
  if (!report) return null;

  return (
    <section className="bg-[var(--surface)] border border-[var(--border-accent)] rounded-3xl p-6 sm:p-8 flex flex-col gap-6 rhetora-card-glow">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <span className="w-12 h-12 rounded-2xl rhetora-btn-gradient text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[var(--accent)]">
              Laporan Siklus #{cycle.cycleNumber} Tuntas
            </p>
            <h2 className="font-display text-2xl font-bold text-[var(--ink)] mt-0.5">
              Seluruh 8 Klaster Kompetensi Terkonfirmasi
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">{report.summaryNoteId}</p>
          </div>
        </div>
        {onStartNextCycle && (
          <button
            type="button"
            onClick={onStartNextCycle}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl rhetora-btn-gradient text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Mulai Siklus Baru</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Total Soal Dijawab</p>
          <p className="font-mono-num text-2xl font-bold text-[var(--ink)] mt-1">
            {report.totalAttempts}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Akurasi Siklus</p>
          <p className="font-mono-num text-2xl font-bold text-[var(--success)] mt-1">
            {report.overallAccuracy}%
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Lulus Cek Retensi</p>
          <p className="font-mono-num text-2xl font-bold text-[var(--accent)] mt-1">
            {report.retentionPassRate !== null ? `${report.retentionPassRate}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border)] p-4">
          <p className="text-xs text-[var(--ink-muted)]">Terkuat</p>
          <p className="text-sm font-bold text-[var(--ink)] mt-2 truncate">
            {report.strongestCompetencies.map((id) => COMPETENCY_META[id].nameId).join(' · ')}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
              <th className="py-2.5 pr-4 font-semibold">Kompetensi</th>
              <th className="py-2.5 px-3 font-semibold">Level Awal → Akhir</th>
              <th className="py-2.5 px-3 font-semibold">Akurasi</th>
              <th className="py-2.5 px-3 font-semibold">Kecepatan Median</th>
              <th className="py-2.5 pl-3 font-semibold">Retensi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {report.competencyDeltas.map((d) => (
              <tr key={d.competencyId}>
                <td className="py-3 pr-4 font-semibold text-[var(--ink)]">
                  {COMPETENCY_META[d.competencyId].nameId}
                  <span className="block text-[11px] font-normal text-[var(--ink-muted)]">
                    {d.competencyId}
                  </span>
                </td>
                <td className="py-3 px-3 font-mono-num text-[var(--ink-secondary)]">
                  Lv.{d.initialDifficulty} ({DIFFICULTY_META[d.initialDifficulty].name}) →{' '}
                  <strong className="text-[var(--ink)]">
                    Lv.{d.finalDifficulty}
                  </strong>
                </td>
                <td className="py-3 px-3 font-mono-num">
                  <span className="text-[var(--ink)]">
                    {d.finalAccuracy !== null ? `${d.finalAccuracy}%` : '—'}
                  </span>
                  {d.accuracyDelta !== null && (
                    <span
                      className={`ml-1.5 text-xs ${
                        d.accuracyDelta >= 0 ? 'text-[var(--success)]' : 'text-rose-400'
                      }`}
                    >
                      ({d.accuracyDelta >= 0 ? '+' : ''}
                      {d.accuracyDelta}%)
                    </span>
                  )}
                </td>
                <td className="py-3 px-3 font-mono-num text-[var(--ink-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                    {formatSec(d.finalMedianMs)}
                  </span>
                  {d.fluencyDeltaMs !== null && d.fluencyDeltaMs < 0 && (
                    <span className="ml-1.5 text-xs text-[var(--success)]">
                      <TrendingUp className="inline w-3 h-3 mr-0.5" aria-hidden="true" />
                      lebih cepat
                    </span>
                  )}
                </td>
                <td className="py-3 pl-3">
                  <span
                    className={`text-xs font-semibold ${
                      d.retentionStatus === 'passed'
                        ? 'text-[var(--success)]'
                        : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {d.retentionStatus === 'passed' ? 'Terkonfirmasi' : d.retentionStatus}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl bg-[var(--accent-soft)] border border-[var(--border-accent)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-[var(--ink-secondary)]">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Peluang pengembangan berikutnya:{' '}
            <strong className="text-[var(--ink)]">
              {report.developmentalOpportunities
                .map((id) => COMPETENCY_META[id].nameId)
                .join(' & ')}
            </strong>
            . Hasil siklus ini tersimpan sebagai titik awal adaptif siklus selanjutnya.
          </p>
        </div>
        {onStartNextCycle && (
          <button
            type="button"
            onClick={onStartNextCycle}
            className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Lanjut Siklus #{cycle.cycleNumber + 1}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}
