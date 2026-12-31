'use client';

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, ChevronUp, Layers, Lock, PenLine } from 'lucide-react';
import { motion } from 'motion/react';
import { useRhetora } from '@/components/AppContext';
import {
  FUTURE_READING_STAGES,
  FUTURE_WRITING_CHAPTERS,
  LESSON_META,
  SKILL_LABELS,
  STAGE_1_CHAPTERS,
} from '@/lib/rhetora/curriculum';
import { ProgressRing } from '@/components/ProgressRing';
import {
  buildAllStageQuestionGroups,
  hydrateOrderedQuestionGroups,
} from '@/lib/learning';
import type { LessonType } from '@/lib/rhetora/types';

const LESSON_TYPES: LessonType[] = [
  'discover',
  'guided_practice',
  'mixed_drills',
  'mastery_challenge',
];

const LEARNING_STATE_LABELS = {
  focus: 'Focus',
  consolidation: 'Consolidation',
  retention: 'Retention',
} as const;

export function PathView() {
  const {
    lessonProgress,
    skills,
    passages,
    questions,
    attempts,
    retentionSchedule,
    activeLearnerId,
  } = useRhetora();
  const [expandedId, setExpandedId] = useState<string>('ch01');
  const [showRoadmap, setShowRoadmap] = useState(false);

  const groupsByChapter = useMemo(() => {
    const defs = buildAllStageQuestionGroups(STAGE_1_CHAPTERS, questions, passages);
    const hydrated = hydrateOrderedQuestionGroups(
      defs,
      questions,
      attempts,
      retentionSchedule,
      activeLearnerId
    );
    const map = new Map<string, typeof hydrated>();
    for (const grp of hydrated) {
      const list = map.get(grp.definition.chapterId) ?? [];
      list.push(grp);
      map.set(grp.definition.chapterId, list);
    }
    return map;
  }, [activeLearnerId, attempts, passages, questions, retentionSchedule]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-6"
    >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
        <div>
          <p className="text-xs font-semibold text-[var(--accent)] mb-1">
            Stage I · Target B2+ → C1
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[var(--ink)] tracking-tight">
            Jalur Belajar
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1.5 max-w-2xl leading-relaxed">
            8 chapter terstruktur dari anatomi teks hingga pemisahan fakta &amp; klaim. Setiap sesi
            disusun bertahap tanpa soal acak.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRoadmap((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:border-[var(--accent)] whitespace-nowrap shrink-0 transition-colors"
        >
          <span>{showRoadmap ? 'Tutup Peta Lanjutan' : 'Lihat Stage II–IV & Writing'}</span>
          {showRoadmap ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </header>

      {/* Stage I Chapters */}
      <section aria-label="Stage I — Precision & Comprehension" className="flex flex-col gap-4">
        {STAGE_1_CHAPTERS.map((ch) => {
          const chapterProgress = lessonProgress.filter((lp) => lp.chapterId === ch.id);
          const doneCount = chapterProgress.length;
          const pct = Math.round((doneCount / 4) * 100);
          const isExpanded = expandedId === ch.id;
          const masteredSkills = ch.skillIds.filter((sid) =>
            skills.some((s) => s.skillId === sid && s.state === 'MASTERED')
          ).length;
          const chapterGroups = groupsByChapter.get(ch.id) ?? [];
          const nextUnfinished =
            LESSON_TYPES.find((lt) => !chapterProgress.some((p) => p.lessonType === lt)) ??
            'discover';

          return (
            <article
              key={ch.id}
              className={`bg-[var(--surface)] border rounded-2xl overflow-hidden transition-all ${
                isExpanded ? 'rhetora-card-glow' : 'border-[var(--border)]'
              }`}
            >
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setExpandedId(isExpanded ? '' : ch.id)}
                className="w-full px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-muted)]/40 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`font-mono-num text-sm font-bold w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-all ${
                      isExpanded
                        ? 'rhetora-btn-gradient text-white'
                        : 'bg-[var(--surface-muted)] text-[var(--ink-secondary)] border border-[var(--border)]'
                    }`}
                  >
                    {String(ch.number).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)] font-mono-num">
                      <span className="font-semibold text-[var(--accent)]">{ch.targetCefr}</span>
                      <span aria-hidden="true">·</span>
                      <span>Level {ch.estimatedDifficulty}/5</span>
                      <span aria-hidden="true">·</span>
                      <span>{doneCount}/4 sesi tuntas</span>
                      {masteredSkills > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--success)] font-semibold">
                            {masteredSkills}/{ch.skillIds.length} skill dikuasai
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)] mt-0.5">
                      {ch.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--ink-secondary)] mt-0.5">
                      {ch.subtitleId}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <ProgressRing percent={pct} size={46} strokeWidth={4} />
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-[var(--accent)]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="border-t border-[var(--border)] px-5 py-5 sm:px-6 bg-[var(--canvas)]/60 flex flex-col gap-6">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    <div className="md:col-span-7 flex flex-col gap-2.5">
                      <p className="text-xs font-semibold text-[var(--ink)]">Target Kompetensi</p>
                      <ul className="list-disc list-inside text-xs sm:text-sm text-[var(--ink-secondary)] space-y-1.5 leading-relaxed">
                        {ch.objectives.map((obj, idx) => (
                          <li key={idx}>{obj}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="md:col-span-5 flex flex-col gap-2.5 text-xs sm:text-sm text-[var(--ink-secondary)] bg-[var(--accent-soft)] border border-[var(--border-accent)] rounded-2xl p-4">
                      <div>
                        <span className="font-semibold text-[var(--ink)]">Skill utama: </span>
                        {ch.skillIds.map((id) => SKILL_LABELS[id] ?? id).join(' · ')}
                      </div>
                      <div>
                        <span className="font-semibold text-[var(--ink)]">Target tuntas: </span>
                        {ch.completionCriteria}
                      </div>
                      {ch.prerequisiteChapterId && (
                        <div>
                          <span className="font-semibold text-[var(--ink)]">Prasyarat: </span>
                          Chapter {ch.prerequisiteChapterId.replace('ch', '')}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4 Lesson Types Connected Row */}
                  <div className="flex flex-col gap-2.5">
                    <p className="text-xs font-semibold text-[var(--ink)]">
                      4 Tahap Latihan Chapter
                    </p>
                    <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {LESSON_TYPES.map((lt) => {
                        const meta = LESSON_META[lt];
                        const prog = chapterProgress.find((p) => p.lessonType === lt);
                        const isNext = !prog && lt === nextUnfinished;
                        return (
                          <Link
                            key={lt}
                            to={`/lesson/${ch.id}/${lt}`}
                            className={`group rounded-2xl border p-4 flex flex-col h-full transition-all ${
                              isNext
                                ? 'bg-[var(--surface-elevated)] rhetora-card-glow hover:border-[var(--accent)]'
                                : prog
                                  ? 'bg-[var(--accent-soft)] border-[var(--border-accent)] hover:border-[var(--accent)]'
                                  : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]/60'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span
                                className={`font-mono-num font-bold ${
                                  isNext || prog ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
                                }`}
                              >
                                0{meta.order}
                              </span>
                              {prog ? (
                                <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[var(--success)]">
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  {prog.bestScore}%
                                </span>
                              ) : (
                                <span className="font-mono-num text-[var(--ink-muted)]">
                                  +{meta.xpBonus} XP
                                </span>
                              )}
                            </div>
                            <div className="mt-3">
                              <p className="text-sm font-bold text-[var(--ink)]">{meta.title}</p>
                              <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-snug">
                                {meta.subtitleId}
                              </p>
                            </div>
                            {isNext && (
                              <span className="mt-auto pt-4 inline-flex items-center justify-center gap-1.5 w-full">
                                <span className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--accent-soft)] group-hover:bg-[var(--accent)] text-[var(--accent)] group-hover:text-white text-xs font-semibold transition-colors">
                                  <span>Mulai Tahap 0{meta.order}</span>
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ordered Question Groups */}
                  {chapterGroups.length > 0 && (
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                        <Layers className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>Paket Soal Terfokus ({chapterGroups.length} grup)</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {chapterGroups.map((grp) => (
                          <div
                            key={grp.definition.id}
                            className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-mono-num text-[var(--ink-muted)]">
                                Grup 0{grp.definition.groupSequence} · {grp.questions.length} soal ·{' '}
                                <span className="text-[var(--accent)] font-semibold">
                                  {LEARNING_STATE_LABELS[grp.learnerState]}
                                </span>
                              </p>
                              <p className="text-sm font-bold text-[var(--ink)] mt-1 truncate">
                                {grp.definition.title}
                              </p>
                              <p className="text-xs text-[var(--ink-secondary)] mt-0.5 line-clamp-1">
                                {grp.definition.passageIds.length} teks bacaan
                              </p>
                            </div>
                            <Link
                              to={`/lesson/${ch.id}/guided_practice?groupId=${grp.definition.id}`}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--accent)] text-[var(--ink)] hover:text-white border border-[var(--border)] hover:border-transparent text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                            >
                              <span>Latih Paket</span>
                              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {/* Future Stages & Writing Roadmap */}
      {showRoadmap && (
        <section className="flex flex-col gap-6 pt-4 border-t border-[var(--border)]">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {FUTURE_READING_STAGES.map((st) => (
              <div
                key={st.stage}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--accent)]">
                    {st.targetCefr} · Segera Hadir
                  </span>
                  <Lock className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--ink)]">{st.title}</h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {st.objective}
                </p>
                <ul className="divide-y divide-[var(--border)] text-xs mt-1">
                  {st.chapters.map((c) => (
                    <li key={c.number} className="py-1.5 font-medium text-[var(--ink)]">
                      {String(c.number).padStart(2, '0')}. {c.title}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6">
            <div className="flex items-center gap-2 text-[var(--writing)] mb-2">
              <PenLine className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-semibold">
                Writing Curriculum (16 Chapters · Task 1 &amp; Task 2)
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mb-4 max-w-3xl leading-relaxed">
              Jalur Writing dijadwalkan untuk fase berikutnya lengkap dengan evaluasi rubrik IELTS
              berbasis bukti tulisan.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {FUTURE_WRITING_CHAPTERS.map((w) => (
                <div
                  key={w.code}
                  className="border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-[var(--ink-secondary)]"
                >
                  <span className="font-mono-num font-bold text-[var(--writing)]">{w.code}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-[var(--ink)] font-semibold">{w.title}</span>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">{w.focus}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </motion.div>
  );
}
