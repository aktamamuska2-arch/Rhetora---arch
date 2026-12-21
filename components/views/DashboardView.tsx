'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Clock, Compass, Layers, Repeat, Sparkles, Target } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import { STAGE_1_CHAPTERS, LESSON_META } from '@/lib/rhetora/curriculum';
import { ProgressRing } from '@/components/ProgressRing';
import { buildAdaptiveRecommendations, estimateInternalProficiency } from '@/lib/rhetora/adaptive';
import type { LessonType } from '@/lib/rhetora/types';

const LESSON_ORDER: LessonType[] = [
  'discover',
  'guided_practice',
  'mixed_drills',
  'mastery_challenge',
];

function findNextAction(lessonProgress: { key: string }[]) {
  for (const ch of STAGE_1_CHAPTERS) {
    for (const lt of LESSON_ORDER) {
      if (!lessonProgress.some((lp) => lp.key === `${ch.id}:${lt}`)) {
        return { chapter: ch, lessonType: lt };
      }
    }
  }
  return { chapter: STAGE_1_CHAPTERS[0], lessonType: 'mastery_challenge' as LessonType };
}

export function DashboardView() {
  const {
    passages,
    questions,
    attempts,
    skills,
    lessonProgress,
    summary,
    hybridOverview,
    reconstructions,
  } = useRhetora();

  const stats = useMemo(() => {
    const approvedPassages = passages.filter((p) => p.validationStatus === 'approved').length;
    const approvedQuestions = questions.filter((q) => q.validationStatus === 'approved').length;
    const completedLessons = lessonProgress.length;
    const totalStage1Lessons = STAGE_1_CHAPTERS.length * 4;
    const accuracy =
      attempts.length > 0
        ? Math.round((attempts.filter((a) => a.correct).length / attempts.length) * 100)
        : null;
    const strugglingCount = skills.filter((s) => s.state === 'STRUGGLING').length;
    const masteredCount = skills.filter((s) => s.state === 'MASTERED').length;

    return {
      approvedPassages,
      approvedQuestions,
      completedLessons,
      totalStage1Lessons,
      stagePercent: Math.round((completedLessons / totalStage1Lessons) * 100),
      accuracy,
      strugglingCount,
      masteredCount,
    };
  }, [passages, questions, attempts, skills, lessonProgress]);

  const nextAction = findNextAction(lessonProgress);

  const recommendations = useMemo(
    () => buildAdaptiveRecommendations(skills, questions, attempts, 2),
    [skills, questions, attempts]
  );

  const proficiency =
    stats.accuracy !== null ? estimateInternalProficiency(stats.accuracy) : null;

  const focusTop = hybridOverview.focusGroups[0];
  const consolidationTop = hybridOverview.consolidationGroups[0];
  const dueRetentionTop = hybridOverview.retentionDueItems[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-8"
    >
      {/* Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-medium text-[var(--accent)] mb-2">
              Hybrid Learning · Stage I · Precision & Comprehension
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--ink)] tracking-tight leading-tight text-balance">
              Read sharply. Write with purpose.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
              Gabungan ruang membaca akademik utuh dan pembelajaran adaptif berjenjang:
              Question Group terurut tanpa acak, tiga fase belajar nyata, rekonstruksi makna,
              dan pengulangan berjarak jangka panjang.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
            <div className="min-w-0">
              <p className="text-xs text-[var(--ink-muted)]">Langkah yang disarankan</p>
              <p className="text-sm font-semibold text-[var(--ink)] leading-snug">
                Ch. {String(nextAction.chapter.number).padStart(2, '0')} · {nextAction.chapter.title} ({LESSON_META[nextAction.lessonType].title})
              </p>
            </div>
            <Link
              href={`/lesson/${nextAction.chapter.id}/${nextAction.lessonType}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white dark:text-slate-950 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              <span>{stats.completedLessons === 0 ? 'Mulai Belajar' : 'Lanjutkan'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-[var(--ink-muted)]">Progres Stage I</p>
              <p className="font-mono-num text-2xl font-semibold text-[var(--ink)] mt-0.5">
                {stats.completedLessons}/{stats.totalStage1Lessons}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">pelajaran selesai</p>
            </div>
            <ProgressRing percent={stats.stagePercent} size={64} strokeWidth={5} />
          </div>

          <div className="border-t border-[var(--border)] pt-4 flex flex-col gap-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-secondary)]">Total Reading XP</span>
              <span className="font-mono-num font-semibold text-[var(--ink)]">
                {summary.totalXp} XP
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-secondary)]">Akurasi Keseluruhan</span>
              <span className="font-mono-num font-semibold text-[var(--ink)]">
                {stats.accuracy !== null ? `${stats.accuracy}%` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-secondary)]">Rekonstruksi Tersimpan</span>
              <span className="font-mono-num font-semibold text-[var(--ink)]">
                {reconstructions.length} sesi
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Three Clear Entry Intentions */}
      <section aria-label="Pilih mode belajar" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {hybridOverview.recommendedIntentActions.map((act) => {
          const Icon =
            act.intent === 'read_explore'
              ? Compass
              : act.intent === 'build_skill'
                ? Layers
                : Clock;
          return (
            <Link
              key={act.intent}
              href={act.href}
              className="group bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
                <span className="text-xs font-medium text-[var(--ink-muted)] group-hover:text-[var(--accent)] transition-colors">
                  {act.intent === 'read_explore'
                    ? 'Baca Ekstensif'
                    : act.intent === 'build_skill'
                      ? 'Question Group'
                      : 'Latihan & Retensi'}
                </span>
              </div>
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                  {act.title}
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                  {act.subtitle}
                </p>
              </div>
              <p className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1">
                <span>{act.targetLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </p>
            </Link>
          );
        })}
      </section>

      {/* Three Visible Learning States: Focus, Consolidation, Long-Term Retention */}
      <section
        aria-label="Ringkasan tiga fase belajar"
        className="grid grid-cols-1 md:grid-cols-3 gap-5"
      >
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--accent)]">01 · Current Focus</span>
            <span className="font-mono-num text-xs text-[var(--ink-muted)]">
              {hybridOverview.focusGroups.length} grup
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--ink)]">
            {focusTop ? focusTop.definition.title : 'Semua grup fokus telah berkembang'}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            {focusTop
              ? focusTop.stateReason
              : 'Lanjutkan penguatan lintas bacaan pada fase Consolidation atau Retention.'}
          </p>
          <Link
            href={
              focusTop
                ? `/lesson/${focusTop.definition.chapterId}/guided_practice?groupId=${focusTop.definition.id}`
                : '/path'
            }
            className="text-xs font-semibold text-[var(--accent)] hover:underline self-start"
          >
            Latih Focus sekarang →
          </Link>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink)]">02 · Consolidation</span>
            <span className="font-mono-num text-xs text-[var(--ink-muted)]">
              {hybridOverview.consolidationGroups.length} grup
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--ink)]">
            {consolidationTop
              ? consolidationTop.definition.title
              : 'Belum ada grup di fase Consolidation'}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            {consolidationTop
              ? consolidationTop.stateReason
              : 'Selesaikan minimal 2 soal dengan akurasi cukup untuk menstabilkan kompetensi tanpa petunjuk.'}
          </p>
          <Link
            href={
              consolidationTop
                ? `/lesson/${consolidationTop.definition.chapterId}/mixed_drills?groupId=${consolidationTop.definition.id}`
                : '/practice?mode=extensive'
            }
            className="text-xs font-semibold text-[var(--accent)] hover:underline self-start"
          >
            {consolidationTop ? 'Perkuat Consolidation →' : 'Uji Rekonstruksi Teks →'}
          </Link>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1.5 whitespace-nowrap">
              <Repeat className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              03 · Long-Term Retention
            </span>
            <span className="font-mono-num text-xs text-[var(--ink-muted)] whitespace-nowrap shrink-0">
              {hybridOverview.retentionDueItems.length} siap · {hybridOverview.retentionUpcomingItems.length} jadwal
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--ink)]">
            {dueRetentionTop
              ? `Siap ditinjau: ${dueRetentionTop.skillLabel}`
              : 'Jadwal ingatan jangka panjang terjaga'}
          </p>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            {dueRetentionTop
              ? dueRetentionTop.dueReason
              : 'Interval pengulangan (1, 3, 7, 14, 30 hari) otomatis melacak kompetensi yang telah Anda latih.'}
          </p>
          <Link
            href="/practice?mode=retention"
            className="text-xs font-semibold text-[var(--accent)] hover:underline self-start"
          >
            Buka antrean Retensi →
          </Link>
        </div>
      </section>

      {/* Secondary Workspace Shortcuts */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Link
          href="/practice"
          className="group bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <Target className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                Practice Hub, Retensi & Rekonstruksi
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                Antrean retensi berjarak, pembacaan utuh tanpa gangguan, evaluasi rekonstruksi, &amp; {stats.approvedQuestions} soal bank tervalidasi.
              </p>
            </div>
          </div>
          <span className="font-mono-num text-xs text-[var(--ink-muted)] shrink-0">
            {stats.strugglingCount > 0
              ? `${stats.strugglingCount} perlu fokus`
              : `${stats.masteredCount} dikuasai`}
          </span>
        </Link>

        <Link
          href="/generator"
          className="group bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <Sparkles className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                Generator Soal AI &amp; Quality Gate
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                Buat passage baru sesuai chapter &amp; domain untuk menguji transfer pemahaman di konteks teks yang belum pernah dilihat.
              </p>
            </div>
          </div>
          <span className="font-mono-num text-xs text-[var(--ink-muted)] shrink-0">
            {stats.approvedPassages} teks
          </span>
        </Link>
      </section>

      {/* Stage I Path Snapshot + Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
              Peta Stage I
            </h2>
            <Link
              href="/path"
              className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              Lihat jalur &amp; Question Groups →
            </Link>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {STAGE_1_CHAPTERS.slice(0, 5).map((ch) => {
              const doneCount = lessonProgress.filter((lp) => lp.chapterId === ch.id).length;
              const pct = Math.round((doneCount / 4) * 100);
              return (
                <Link
                  key={ch.id}
                  href={`/lesson/${ch.id}/discover`}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-muted)]/60 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
                      <span className="font-mono-num">
                        Ch. {String(ch.number).padStart(2, '0')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ch.targetCefr}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{doneCount}/4 pelajaran</span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--ink)] truncate mt-0.5">
                      {ch.title}
                    </p>
                  </div>
                  <ProgressRing percent={pct} size={38} strokeWidth={3} />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--ink)] mb-4">
              Fokus Adaptif
            </h2>
            {recommendations.length === 0 ? (
              <div className="py-6 flex flex-col items-start gap-3">
                <BookOpen className="w-5 h-5 text-[var(--ink-muted)]" aria-hidden="true" />
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                  Selesaikan beberapa latihan pertama agar Rhetora dapat memetakan keterampilan
                  terkuat, jadwal retensi berjarak, dan pola kesalahan Anda.
                </p>
                <Link
                  href="/lesson/ch01/guided_practice"
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  Coba Guided Practice Ch. 01 →
                </Link>
              </div>
            ) : (
              <div className="flex flex-col divide-y divide-[var(--border)]">
                {recommendations.map((rec) => (
                  <div key={rec.skillId} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-[var(--ink)]">{rec.label}</span>
                      <span className="text-[var(--ink-muted)] font-mono-num">{rec.state}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed mb-2">
                      {rec.reasonId}
                    </p>
                    <Link
                      href={`/lesson/${rec.chapterId}/mixed_drills`}
                      className="text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      Latih keterampilan ini →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border)] pt-4 text-xs text-[var(--ink-muted)] leading-relaxed">
            {proficiency ? (
              <span>
                Indikator belajar internal: <strong className="text-[var(--ink)]">{proficiency.cefrIndicator}</strong> · estimasi latihan <strong className="font-mono-num text-[var(--ink)]">{proficiency.bandIndicator}</strong> (bukan sertifikasi resmi).
              </span>
            ) : (
              <span>
                Tanpa sistem nyawa atau penalti jawaban salah. Setiap kesalahan ditampilkan beserta bukti teks eksak.
              </span>
            )}
          </div>
        </div>
      </section>
    </motion.div>
  );
}
