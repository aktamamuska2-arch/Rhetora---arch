'use client';

import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import { STAGE_1_CHAPTERS, EXERCISE_TYPE_LABELS, SKILL_LABELS } from '@/lib/rhetora/curriculum';
import { ERROR_CATEGORY_LABELS, estimateInternalProficiency } from '@/lib/rhetora/adaptive';

export function AnalyticsView() {
  const { attempts, skills, lessonProgress, summary, testSessions } = useRhetora();

  const metrics = useMemo(() => {
    const total = attempts.length;
    const correct = attempts.filter((a) => a.correct).length;
    const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;

    const masteryCounts = {
      MASTERED: skills.filter((s) => s.state === 'MASTERED').length,
      DEVELOPING: skills.filter((s) => s.state === 'DEVELOPING').length,
      STRUGGLING: skills.filter((s) => s.state === 'STRUGGLING').length,
      FORGOTTEN: skills.filter((s) => s.state === 'FORGOTTEN').length,
    };

    const errorTallies = new Map<string, number>();
    for (const a of attempts) {
      if (!a.correct && a.errorCategory) {
        errorTallies.set(a.errorCategory, (errorTallies.get(a.errorCategory) ?? 0) + 1);
      }
    }
    const topErrors = [...errorTallies.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { total, correct, accuracy, masteryCounts, topErrors };
  }, [attempts, skills]);

  const proficiency =
    metrics.total > 0 ? estimateInternalProficiency(metrics.accuracy) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-7"
    >
      <header className="border-b border-[var(--border)] pb-6">
        <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
          Diagnostik Pembelajaran
        </p>
        <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
          Analitik Kemahiran
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl">
          Ringkasan progres Stage I, penguasaan per keterampilan, dan pola kesalahan.
          Indikator level adalah estimasi internal untuk memandu belajar—bukan skor resmi IELTS atau sertifikasi CEFR.
        </p>
      </header>

      {/* Top KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Latihan', value: String(metrics.total), sub: `${summary.sessionsCompleted} sesi selesai` },
          { label: 'Akurasi', value: metrics.total > 0 ? `${metrics.accuracy}%` : '—', sub: `${metrics.correct} tepat` },
          { label: 'Reading XP', value: `${summary.totalXp}`, sub: `${lessonProgress.length}/32 pelajaran` },
          {
            label: 'Indikator Internal',
            value: proficiency ? proficiency.bandIndicator : '—',
            sub: proficiency ? proficiency.cefrIndicator : 'Belum cukup data',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5"
          >
            <p className="text-xs text-[var(--ink-muted)]">{item.label}</p>
            <p className="font-mono-num text-2xl font-semibold text-[var(--ink)] mt-1">
              {item.value}
            </p>
            <p className="text-xs text-[var(--ink-secondary)] mt-1">{item.sub}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chapter Completion */}
        <section className="lg:col-span-6 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
          <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
            Penyelesaian Chapter Stage I
          </h2>
          <div className="flex flex-col gap-3.5">
            {STAGE_1_CHAPTERS.map((ch) => {
              const done = lessonProgress.filter((lp) => lp.chapterId === ch.id).length;
              const pct = Math.round((done / 4) * 100);
              return (
                <div key={ch.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-[var(--ink)] truncate">
                      {String(ch.number).padStart(2, '0')}. {ch.title}
                    </span>
                    <span className="font-mono-num text-[var(--ink-muted)] shrink-0">
                      {done}/4 ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mastery & Errors */}
        <section className="lg:col-span-6 flex flex-col gap-6">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Distribusi Penguasaan Skill
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {(
                [
                  ['MASTERED', 'Dikuasai', metrics.masteryCounts.MASTERED],
                  ['DEVELOPING', 'Berkembang', metrics.masteryCounts.DEVELOPING],
                  ['STRUGGLING', 'Perlu Fokus', metrics.masteryCounts.STRUGGLING],
                  ['FORGOTTEN', 'Tinjau Ulang', metrics.masteryCounts.FORGOTTEN],
                ] as const
              ).map(([code, label, count]) => (
                <div
                  key={code}
                  className="rounded-lg bg-[var(--surface-muted)] px-3 py-3"
                >
                  <p className="font-mono-num text-xl font-semibold text-[var(--ink)]">
                    {count}
                  </p>
                  <p className="text-[11px] text-[var(--ink-secondary)] mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Pola Kesalahan Teratas
            </h2>
            {metrics.topErrors.length === 0 ? (
              <p className="text-sm text-[var(--ink-secondary)]">
                Belum ada pola kesalahan yang tercatat.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)] text-sm">
                {metrics.topErrors.map(([cat, count]) => (
                  <li key={cat} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[var(--ink)]">
                      {ERROR_CATEGORY_LABELS[cat as keyof typeof ERROR_CATEGORY_LABELS] ?? cat}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-rose-700 dark:text-rose-400">
                      {count}×
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Recent Attempts Table */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
            Riwayat Latihan Terbaru
          </h2>
          <span className="text-xs text-[var(--ink-muted)] font-mono-num">
            {testSessions.length} simulasi tes
          </span>
        </div>
        {attempts.length === 0 ? (
          <p className="text-sm text-[var(--ink-secondary)]">
            Riwayat percobaan Anda akan muncul di sini setelah menyelesaikan latihan pertama.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--ink-muted)]">
                  <th className="py-2 pr-4 font-medium">Waktu</th>
                  <th className="py-2 pr-4 font-medium">Tipe</th>
                  <th className="py-2 pr-4 font-medium">Skill</th>
                  <th className="py-2 font-medium text-right">Hasil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {[...attempts].reverse().slice(0, 12).map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-4 font-mono-num text-xs text-[var(--ink-muted)] whitespace-nowrap">
                      {new Date(a.timestamp).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                      {EXERCISE_TYPE_LABELS[a.questionType]}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[var(--ink)]">
                      {SKILL_LABELS[a.skillId] ?? a.skillId}
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          a.correct
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }
                      >
                        {a.correct ? 'Tepat' : 'Salah'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </motion.div>
  );
}
