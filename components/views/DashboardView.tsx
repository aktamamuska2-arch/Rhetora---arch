'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Repeat,
  Sparkles,
  Target,
} from 'lucide-react';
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

const MODE_COPY: Record<
  'read_explore' | 'build_skill' | 'ielts_practice',
  { kicker: string; title: string; desc: string }
> = {
  read_explore: {
    kicker: 'Baca Bebas',
    title: 'Read & Explore',
    desc: 'Baca teks akademik utuh lalu uji pemahamanmu dengan ringkasan kata-kata sendiri.',
  },
  build_skill: {
    kicker: 'Latihan Terarah',
    title: 'Build a Skill',
    desc: 'Asah satu teknik baca per sesi lengkap dengan petunjuk strategi dan bukti teks.',
  },
  ielts_practice: {
    kicker: 'Simulasi Berwaktu',
    title: 'IELTS Practice',
    desc: 'Uji kecepatan dan akurasimu lewat paket 3 passage bergaya tes IELTS Academic.',
  },
};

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
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="flex flex-col gap-6"
    >
      {/* Hero Gradient Banner + Stage Progress Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 relative overflow-hidden rhetora-hero-gradient text-white rounded-3xl p-7 sm:p-8 flex flex-col justify-between gap-7">
          {/* Dynamic Geometric CSS Arc Accents */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-12 w-72 h-72 rounded-full border border-white/25 bg-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-14 w-64 h-64 rounded-full border border-white/20 bg-white/10"
          />

          <div className="relative z-10">
            <p className="text-xs font-semibold tracking-wide text-white/90 mb-2">
              {stats.completedLessons === 0
                ? `Siap mulai Bab ${nextAction.chapter.number}?`
                : `Lanjut ke Bab ${nextAction.chapter.number} · ${LESSON_META[nextAction.lessonType].title}`}
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-balance">
              Read sharply.
              <br />
              Write with purpose.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-white/90 max-w-lg leading-relaxed">
              Latihan membaca akademik &amp; persiapan IELTS interaktif dengan sorotan bukti teks
              di setiap jawaban.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-3.5">
            <Link
              href={`/lesson/${nextAction.chapter.id}/${nextAction.lessonType}`}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#111118] hover:bg-[#1B1B26] text-white text-sm font-bold whitespace-nowrap shrink-0 transition-transform active:scale-[0.98] shadow-lg shadow-black/25"
            >
              <span>{stats.completedLessons === 0 ? 'Mulai Belajar' : 'Lanjutkan Sesi'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <span className="text-xs font-medium text-white/85 truncate max-w-xs">
              Ch. {String(nextAction.chapter.number).padStart(2, '0')} · {nextAction.chapter.title}
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 flex flex-col justify-between gap-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-display text-base font-bold text-[var(--ink)]">
                Progres Stage I
              </p>
              <p className="font-mono-num text-4xl font-bold text-[var(--ink)] mt-3 leading-none">
                {stats.completedLessons}/{stats.totalStage1Lessons}
              </p>
              <p className="text-xs text-[var(--ink-muted)] mt-1.5">sesi tuntas</p>
            </div>
            <div className="pt-4">
              <ProgressRing percent={stats.stagePercent} size={76} strokeWidth={6} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] px-2 py-3">
              <p className="font-mono-num text-base font-bold text-[var(--ink)]">
                {summary.totalXp}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">XP</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-muted)] border border-[var(--border)] px-2 py-3">
              <p className="font-mono-num text-base font-bold text-[var(--ink)]">
                {stats.accuracy !== null ? `${stats.accuracy}%` : '—'}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Akurasi</p>
            </div>
            <div
              className={`rounded-2xl px-2 py-3 flex flex-col items-center justify-center ${
                summary.streakDays > 0
                  ? 'rhetora-streak-card text-white'
                  : 'bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--ink)]'
              }`}
            >
              <p className="font-mono-num text-base font-bold inline-flex items-center gap-1">
                {summary.streakDays} hr
              </p>
              <p
                className={`text-[11px] mt-0.5 inline-flex items-center gap-0.5 ${
                  summary.streakDays > 0 ? 'text-white/90' : 'text-[var(--ink-muted)]'
                }`}
              >
                <span>Streak</span>
                <Flame className="w-3 h-3" aria-hidden="true" />
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Three Clear Entry Modes */}
      <section aria-label="Pilih mode belajar" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {hybridOverview.recommendedIntentActions.map((act) => {
          const isFeatured = act.intent === 'build_skill';
          const Icon =
            act.intent === 'read_explore'
              ? Compass
              : act.intent === 'build_skill'
                ? Layers
                : Clock;
          const copy = MODE_COPY[act.intent];
          return (
            <Link
              key={act.intent}
              href={act.href}
              className={`group bg-[var(--surface)] border rounded-2xl p-6 flex flex-col justify-between gap-5 transition-all hover:border-[var(--accent)] hover:-translate-y-0.5 ${
                isFeatured ? 'rhetora-card-glow' : 'border-[var(--border)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate">
                      {copy.title}
                    </h2>
                    <p className="text-xs text-[var(--ink-muted)]">{copy.kicker}</p>
                  </div>
                </div>
                {isFeatured && (
                  <span className="text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0">
                    Fokus
                  </span>
                )}
              </div>

              <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{copy.desc}</p>

              <div className="inline-flex items-center justify-center gap-2 self-start px-4 py-2 rounded-xl bg-[var(--surface-muted)] group-hover:bg-[var(--accent)] group-hover:text-white border border-[var(--border)] group-hover:border-transparent text-xs font-semibold text-[var(--ink)] transition-colors">
                <span>{act.targetLabel}</span>
                <ArrowRight
                  className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Adaptive Matriculation Quick Entry */}
      <Link
        href="/matriculation"
        className="group bg-[var(--surface)] border border-[var(--border-accent)] hover:border-[var(--accent)] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--accent)]">
              Adaptive Matriculation · 8 Klaster
            </p>
            <p className="text-sm font-bold text-[var(--ink)] truncate">
              Latih 400 latihan mikro lintas disiplin: kosakata, tata bahasa, parafrasa, kohesi, hingga inferensi
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)] whitespace-nowrap shrink-0">
          <span>Buka Matrikulasi</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      </Link>

      {/* Compact Radar Belajar Strip */}
      <section
        aria-label="Radar belajar"
        className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border)]"
      >
        <Link
          href={
            focusTop
              ? `/lesson/${focusTop.definition.chapterId}/guided_practice?groupId=${focusTop.definition.id}`
              : '/path'
          }
          className="p-4 sm:p-5 flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]/60 transition-colors rounded-t-2xl md:rounded-l-2xl md:rounded-tr-none"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--accent)]">Fokus Saat Ini</p>
            <p className="text-sm font-semibold text-[var(--ink)] truncate mt-0.5">
              {focusTop ? focusTop.definition.title : 'Semua topik aktif siap'}
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--ink-muted)] shrink-0">
            {hybridOverview.focusGroups.length} grup →
          </span>
        </Link>

        <Link
          href={
            consolidationTop
              ? `/lesson/${consolidationTop.definition.chapterId}/mixed_drills?groupId=${consolidationTop.definition.id}`
              : '/practice?mode=extensive'
          }
          className="p-4 sm:p-5 flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]/60 transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ink-muted)]">Penguatan Mandiri</p>
            <p className="text-sm font-semibold text-[var(--ink)] truncate mt-0.5">
              {consolidationTop ? consolidationTop.definition.title : 'Uji rekonstruksi bacaan'}
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--ink-muted)] shrink-0">
            {reconstructions.length} sesi →
          </span>
        </Link>

        <Link
          href="/practice?mode=retention"
          className="p-4 sm:p-5 flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]/60 transition-colors rounded-b-2xl md:rounded-r-2xl md:rounded-bl-none"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1">
              <Repeat className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
              Antrean Ulasan
            </p>
            <p className="text-sm font-semibold text-[var(--ink)] truncate mt-0.5">
              {dueRetentionTop ? dueRetentionTop.skillLabel : 'Jadwal ingatan terpantau'}
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--accent)] shrink-0">
            {hybridOverview.retentionDueItems.length} siap →
          </span>
        </Link>
      </section>

      {/* Stage I Timeline Map + Adaptive Focus */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">Peta Stage I</h2>
            <Link
              href="/path"
              className="text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              Semua 8 chapter →
            </Link>
          </div>

          <div className="relative flex flex-col gap-1">
            {/* Subtle Vertical Connector */}
            <span
              aria-hidden="true"
              className="absolute left-[18px] top-6 bottom-6 w-px bg-[var(--border)]"
            />
            {STAGE_1_CHAPTERS.slice(0, 5).map((ch) => {
              const doneCount = lessonProgress.filter((lp) => lp.chapterId === ch.id).length;
              const pct = Math.round((doneCount / 4) * 100);
              return (
                <Link
                  key={ch.id}
                  href={`/lesson/${ch.id}/discover`}
                  className="relative py-2.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-muted)]/60 px-1.5 -mx-1.5 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`relative z-10 font-mono-num text-xs font-bold w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${
                        doneCount > 0
                          ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                          : 'bg-[var(--surface-elevated)] border-[var(--border-accent)] text-[var(--accent)]'
                      }`}
                    >
                      {String(ch.number).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--ink)] truncate">{ch.title}</p>
                      <p className="text-xs text-[var(--ink-muted)] mt-0.5 font-mono-num">
                        {ch.targetCefr} · {doneCount}/4 sesi selesai
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="hidden sm:block w-20 h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div
                        className="h-full rhetora-btn-gradient transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-[var(--ink-muted)] w-8 text-right">
                      {pct}%
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">Fokus Adaptif</h2>
                <span className="text-xs font-semibold text-[var(--warning)]">
                  {recommendations.length > 0 ? 'Warming up' : 'Siap mulai'}
                </span>
              </div>
              {recommendations.length === 0 ? (
                <div className="py-2 flex flex-col items-start gap-3">
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                    Kuasai struktur teks dulu sebelum lanjut ke variasi konteks baru. Selesaikan
                    sesi pertamamu untuk membuka peta kekuatan skill.
                  </p>
                  <Link
                    href="/lesson/ch01/guided_practice"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white text-xs font-semibold transition-colors"
                  >
                    <span>Mulai latihan cepat Ch. 01</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {recommendations.map((rec) => (
                    <div
                      key={rec.skillId}
                      className="rounded-xl bg-[var(--surface-muted)]/75 border border-[var(--border)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-[var(--ink)] text-sm">{rec.label}</span>
                        <span className="text-[var(--accent)] font-mono-num text-xs font-semibold">
                          {rec.state}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed mb-2">
                        {rec.reasonId}
                      </p>
                      <Link
                        href={`/lesson/${rec.chapterId}/mixed_drills`}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline"
                      >
                        Latih skill ini →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] pt-3.5 text-xs text-[var(--ink-muted)] leading-relaxed">
              {proficiency ? (
                <span>
                  Indikator latihan:{' '}
                  <strong className="text-[var(--ink)]">{proficiency.cefrIndicator}</strong> ·{' '}
                  <strong className="font-mono-num text-[var(--ink)]">
                    {proficiency.bandIndicator}
                  </strong>{' '}
                  (estimasi internal).
                </span>
              ) : (
                <span>Tanpa sistem nyawa. Salah jawab selalu disertai kutipan bukti bacaan.</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/practice"
              className="bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-2xl p-4 flex flex-col gap-1.5 transition-colors"
            >
              <div className="flex items-center justify-between text-[var(--accent)]">
                <Target className="w-4 h-4" aria-hidden="true" />
                <span className="font-mono-num text-xs font-semibold">
                  {stats.approvedQuestions} soal
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--ink)] mt-1">Bank Soal</p>
            </Link>

            <Link
              href="/generator"
              className="bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] rounded-2xl p-4 flex flex-col gap-1.5 transition-colors"
            >
              <div className="flex items-center justify-between text-[var(--accent)]">
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span className="font-mono-num text-xs font-semibold">
                  {stats.approvedPassages} teks
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--ink)] mt-1">Buat Soal AI</p>
            </Link>
          </div>
        </div>
      </section>
    </motion.div>
  );
}
