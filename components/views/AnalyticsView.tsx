'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  GraduationCap,
  Share2,
  ShieldCheck,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import { STAGE_1_CHAPTERS, EXERCISE_TYPE_LABELS, SKILL_LABELS } from '@/lib/rhetora/curriculum';
import { ERROR_CATEGORY_LABELS, estimateInternalProficiency } from '@/lib/rhetora/adaptive';

export function AnalyticsView() {
  const { attempts, skills, lessonProgress, summary, testSessions } = useRhetora();
  const [wrappedOpen, setWrappedOpen] = useState(false);
  const [copied, setCopied] = useState(false);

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

    const chaptersDone = STAGE_1_CHAPTERS.filter(
      (ch) => lessonProgress.filter((lp) => lp.chapterId === ch.id).length >= 3
    ).length;

    return { total, correct, accuracy, masteryCounts, topErrors, chaptersDone };
  }, [attempts, lessonProgress, skills]);

  const proficiency =
    metrics.total > 0 ? estimateInternalProficiency(metrics.accuracy) : null;

  const totalSkillsTracked =
    metrics.masteryCounts.MASTERED +
    metrics.masteryCounts.DEVELOPING +
    metrics.masteryCounts.STRUGGLING +
    metrics.masteryCounts.FORGOTTEN;

  const handleCopyWrapped = async () => {
    const text = `Rhetora Progress Wrapped\n• Total latihan: ${metrics.total} soal\n• Akurasi: ${metrics.total > 0 ? `${metrics.accuracy}%` : '—'}\n• Reading XP: ${summary.totalXp} XP\n• Streak: ${summary.streakDays} hari\n• Indikator internal: ${proficiency ? `${proficiency.bandIndicator} (${proficiency.cefrIndicator})` : 'Belum cukup data'}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-6"
    >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-xs font-semibold text-[var(--accent)] mb-1">Statistik Belajar</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            Analitik Kemahiran
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-2xl">
            Pantau progres Stage I, penguasaan skill, dan pola kesalahanmu.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setWrappedOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl rhetora-btn-gradient text-white text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Share Wrapped Card</span>
        </button>
      </header>

      {/* Top KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Total Latihan</span>
            <BookOpen className="w-4 h-4 text-[var(--ink-muted)]" aria-hidden="true" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[var(--ink)]">{metrics.total}</p>
          <p className="text-xs text-[var(--ink-secondary)]">{summary.sessionsCompleted} sesi selesai</p>
        </div>

        <div className="bg-[var(--surface)] border border-emerald-500/25 rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Akurasi</span>
            <Target className="w-4 h-4 text-[var(--success)]" aria-hidden="true" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[var(--ink)]">
            {metrics.total > 0 ? `${metrics.accuracy}%` : '—'}
          </p>
          <p className="text-xs font-semibold text-[var(--success)]">{metrics.correct} tepat</p>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border-accent)] rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Reading XP</span>
            <Trophy className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[var(--accent)]">
            {summary.totalXp} XP
          </p>
          <p className="text-xs text-[var(--ink-secondary)] font-mono-num">
            {lessonProgress.length}/32 sesi
          </p>
        </div>

        <div className="bg-[var(--surface)] border border-violet-500/25 rounded-2xl p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>Indikator Internal</span>
            <GraduationCap className="w-4 h-4 text-[var(--writing)]" aria-hidden="true" />
          </div>
          <p className="font-mono-num text-3xl font-bold text-[var(--ink)]">
            {proficiency ? proficiency.bandIndicator : '—'}
          </p>
          <p className="text-xs font-semibold text-[var(--writing)]">
            {proficiency ? `${proficiency.cefrIndicator} Estimasi` : 'Belum cukup data'}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chapter Completion */}
        <section className="lg:col-span-6 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Penyelesaian Chapter Stage I
            </h2>
            <span className="font-mono-num text-xs text-[var(--ink-muted)]">
              {metrics.chaptersDone}/8 selesai
            </span>
          </div>
          <div className="flex flex-col gap-3.5">
            {STAGE_1_CHAPTERS.map((ch) => {
              const done = lessonProgress.filter((lp) => lp.chapterId === ch.id).length;
              const pct = Math.round((done / 4) * 100);
              return (
                <div key={ch.id} className="flex items-center gap-3">
                  <span className="text-xs text-[var(--ink)] font-medium truncate flex-1">
                    {String(ch.number).padStart(2, '0')}. {ch.title}
                  </span>
                  <div className="w-28 sm:w-36 h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden shrink-0">
                    <div
                      className="h-full rhetora-btn-gradient transition-[width] duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="font-mono-num text-xs text-[var(--ink-muted)] w-16 text-right shrink-0">
                    {done}/4 · {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Mastery & Top Errors */}
        <section className="lg:col-span-6 flex flex-col gap-5">
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Distribusi Penguasaan Skill
            </h2>

            {/* Segmented Multicolor Bar */}
            <div className="h-2.5 rounded-full bg-[var(--surface-muted)] overflow-hidden flex gap-0.5">
              {totalSkillsTracked > 0 ? (
                <>
                  <div
                    className="h-full bg-[var(--success)]"
                    style={{ width: `${(metrics.masteryCounts.MASTERED / totalSkillsTracked) * 100}%` }}
                  />
                  <div
                    className="h-full bg-[var(--warning)]"
                    style={{ width: `${(metrics.masteryCounts.DEVELOPING / totalSkillsTracked) * 100}%` }}
                  />
                  <div
                    className="h-full bg-[var(--accent)]"
                    style={{ width: `${(metrics.masteryCounts.STRUGGLING / totalSkillsTracked) * 100}%` }}
                  />
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${(metrics.masteryCounts.FORGOTTEN / totalSkillsTracked) * 100}%` }}
                  />
                </>
              ) : (
                <div className="h-full w-full bg-[var(--border)]/70" />
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              {(
                [
                  ['MASTERED', 'Dikuasai', metrics.masteryCounts.MASTERED, 'text-[var(--success)]'],
                  ['DEVELOPING', 'Berkembang', metrics.masteryCounts.DEVELOPING, 'text-[var(--warning)]'],
                  ['STRUGGLING', 'Perlu Fokus', metrics.masteryCounts.STRUGGLING, 'text-[var(--accent)]'],
                  ['FORGOTTEN', 'Tinjau Ulang', metrics.masteryCounts.FORGOTTEN, 'text-sky-400'],
                ] as const
              ).map(([code, label, count, color]) => (
                <div
                  key={code}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-3"
                >
                  <p className={`font-mono-num text-xl font-bold ${color}`}>{count}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-3">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Pola Kesalahan Teratas
            </h2>
            {metrics.topErrors.length === 0 ? (
              <div className="flex items-center gap-3.5 py-2">
                <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border-accent)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[var(--ink)]">Akurasi Terjaga!</p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 leading-relaxed">
                    Belum ada pola kesalahan berulang yang tercatat. Pertahankan konsistensi belajarmu!
                  </p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)] text-sm">
                {metrics.topErrors.map(([cat, count]) => (
                  <li key={cat} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[var(--ink)]">
                      {ERROR_CATEGORY_LABELS[cat as keyof typeof ERROR_CATEGORY_LABELS] ?? cat}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-rose-400">{count}×</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Recent Attempts Table */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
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
                    <td className="py-3 pr-4 font-mono-num text-xs text-[var(--ink-muted)] whitespace-nowrap">
                      {new Date(a.timestamp).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                      {EXERCISE_TYPE_LABELS[a.questionType]}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--ink)]">
                      {SKILL_LABELS[a.skillId] ?? a.skillId}
                    </td>
                    <td className="py-3 text-right font-mono-num text-xs font-bold whitespace-nowrap">
                      <span className={a.correct ? 'text-[var(--success)]' : 'text-rose-400'}>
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

      {/* Shareable Rhetora Wrapped Modal */}
      {wrappedOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Rhetora Progress Wrapped"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-md flex flex-col gap-3">
            <div className="relative overflow-hidden rhetora-hero-gradient rounded-3xl p-7 text-white flex flex-col gap-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-14 -right-12 w-48 h-48 rounded-full border border-white/25 bg-white/10"
              />
              <div className="relative z-10 flex items-center justify-between">
                <span className="font-display text-xl font-bold tracking-tight">Rhetora Wrapped</span>
                <button
                  type="button"
                  onClick={() => setWrappedOpen(false)}
                  aria-label="Tutup kartu wrapped"
                  className="p-1.5 rounded-full bg-black/20 hover:bg-black/35 text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative z-10 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-white/80">Total Latihan</p>
                  <p className="font-mono-num text-3xl font-bold">{metrics.total}</p>
                </div>
                <div>
                  <p className="text-xs text-white/80">Akurasi</p>
                  <p className="font-mono-num text-3xl font-bold">
                    {metrics.total > 0 ? `${metrics.accuracy}%` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-white/80">Reading XP</p>
                  <p className="font-mono-num text-3xl font-bold">{summary.totalXp}</p>
                </div>
                <div>
                  <p className="text-xs text-white/80">Indikator Internal</p>
                  <p className="font-mono-num text-2xl font-bold">
                    {proficiency ? proficiency.bandIndicator : '—'}
                  </p>
                </div>
              </div>
              <p className="relative z-10 text-xs text-white/85">
                Streak {summary.streakDays} hari · Stage I Precision &amp; Comprehension
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyWrapped()}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-sm font-bold text-[var(--ink)] transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[var(--success)]" />
                  <span>Ringkasan Disalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[var(--accent)]" />
                  <span>Salin Ringkasan Progres</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
