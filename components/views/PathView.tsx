'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, ChevronUp, Layers, Lock, PenLine } from 'lucide-react';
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
  retention: 'Long-Term Retention',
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
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="flex flex-col gap-8"
    >
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <p className="text-xs font-medium text-[var(--accent)] mb-1.5">
            Kurikulum Reading · 32 Chapter Direncanakan
          </p>
          <h1 className="font-display text-3xl font-semibold text-[var(--ink)] tracking-tight">
            Jalur Belajar Rhetora
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-2 max-w-2xl leading-relaxed">
            Stage I (Chapter 01–08) aktif sepenuhnya dengan susunan deterministik{' '}
            <span className="font-medium text-[var(--ink)]">
              Chapter → Kompetensi → Question Group → Soal Terurut
            </span>
            . Soal tidak pernah diacak tanpa konteks.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRoadmap((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap shrink-0"
        >
          <span>{showRoadmap ? 'Sembunyikan Peta Masa Depan' : 'Lihat Stage II–IV & Writing'}</span>
          {showRoadmap ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </header>

      {/* Stage I Chapters */}
      <section aria-label="Stage I — Precision & Comprehension" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-[var(--ink)]">
            Stage I — Precision & Comprehension
          </h2>
          <span className="text-xs text-[var(--ink-muted)]">Target B2+ · 8 chapter aktif</span>
        </div>

        <div className="flex flex-col gap-3">
          {STAGE_1_CHAPTERS.map((ch) => {
            const chapterProgress = lessonProgress.filter((lp) => lp.chapterId === ch.id);
            const doneCount = chapterProgress.length;
            const pct = Math.round((doneCount / 4) * 100);
            const isExpanded = expandedId === ch.id;
            const masteredSkills = ch.skillIds.filter((sid) =>
              skills.some((s) => s.skillId === sid && s.state === 'MASTERED')
            ).length;
            const chapterGroups = groupsByChapter.get(ch.id) ?? [];

            return (
              <article
                key={ch.id}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? '' : ch.id)}
                  className="w-full px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-[var(--surface-muted)]/40 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono-num text-sm font-semibold text-[var(--accent)] w-9 shrink-0">
                      {String(ch.number).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                        <span>{ch.targetCefr}</span>
                        <span aria-hidden="true">·</span>
                        <span>Kesulitan {ch.estimatedDifficulty}/5</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{chapterGroups.length} Question Groups</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{doneCount}/4 pelajaran</span>
                        {masteredSkills > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--accent)] font-medium">
                              {masteredSkills}/{ch.skillIds.length} skill dikuasai
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[var(--ink)] mt-0.5">
                        {ch.title}
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        {ch.subtitleId}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <ProgressRing percent={pct} size={42} strokeWidth={3.5} />
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4 text-[var(--ink-muted)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="border-t border-[var(--border)] px-5 py-5 sm:px-6 bg-[var(--canvas)]/60 flex flex-col gap-5">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                      <div className="md:col-span-7 flex flex-col gap-3">
                        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                          {ch.descriptionId}
                        </p>
                        <div>
                          <p className="text-xs font-semibold text-[var(--ink)] mb-1.5">
                            Tujuan Pembelajaran
                          </p>
                          <ul className="list-disc list-inside text-xs text-[var(--ink-secondary)] space-y-1">
                            {ch.objectives.map((obj, idx) => (
                              <li key={idx}>{obj}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="md:col-span-5 flex flex-col gap-2 text-xs text-[var(--ink-secondary)]">
                        <div>
                          <span className="font-semibold text-[var(--ink)]">Keterampilan utama: </span>
                          {ch.skillIds.map((id) => SKILL_LABELS[id] ?? id).join(' · ')}
                        </div>
                        <div>
                          <span className="font-semibold text-[var(--ink)]">Kriteria selesai: </span>
                          {ch.completionCriteria}
                        </div>
                        {ch.prerequisiteChapterId && (
                          <div>
                            <span className="font-semibold text-[var(--ink)]">Prasyarat disarankan: </span>
                            Chapter {ch.prerequisiteChapterId.replace('ch', '')}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Ordered Question Groups inside Chapter */}
                    {chapterGroups.length > 0 && (
                      <div className="flex flex-col gap-2.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                          <Layers className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                          <span>Urutan Question Groups (Tipe Soal Terpisah &amp; Terstruktur)</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {chapterGroups.map((grp) => (
                            <div
                              key={grp.definition.id}
                              className="bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4 flex flex-col justify-between gap-2.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono-num font-semibold text-[var(--accent)]">
                                  Group 0{grp.definition.groupSequence} · {grp.questions.length} soal
                                </span>
                                <span className="font-medium text-[var(--ink-secondary)]">
                                  Fase: {LEARNING_STATE_LABELS[grp.learnerState]}
                                </span>
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-[var(--ink)]">
                                  {grp.definition.title}
                                </p>
                                <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
                                  {grp.definition.pedagogicalPurpose}
                                </p>
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)] text-xs">
                                <span className="text-[11px] text-[var(--ink-muted)] truncate">
                                  {grp.definition.passageIds.length} teks · urutan tetap
                                </span>
                                <Link
                                  href={`/lesson/${ch.id}/guided_practice?groupId=${grp.definition.id}`}
                                  className="font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
                                >
                                  Latih Group ini →
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 4 Lesson Types Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {LESSON_TYPES.map((lt) => {
                        const meta = LESSON_META[lt];
                        const prog = chapterProgress.find((p) => p.lessonType === lt);
                        return (
                          <Link
                            key={lt}
                            href={`/lesson/${ch.id}/${lt}`}
                            className={`rounded-lg border p-4 flex flex-col justify-between gap-3 transition-colors ${
                              prog
                                ? 'bg-[var(--accent-soft)]/60 border-[var(--accent)]/40 hover:border-[var(--accent)]'
                                : 'bg-[var(--surface)] border-[var(--border)] hover:border-[var(--accent)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                                0{meta.order}
                              </span>
                              {prog ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)]">
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  {prog.bestScore}%
                                </span>
                              ) : (
                                <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                                  +{meta.xpBonus} XP
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-[var(--ink)]">
                                {meta.title}
                              </p>
                              <p className="text-[11px] text-[var(--ink-secondary)] mt-1 leading-snug">
                                {meta.subtitleId}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Future Stages & Writing Roadmap */}
      {showRoadmap && (
        <section className="flex flex-col gap-6 pt-4 border-t border-[var(--border)]">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {FUTURE_READING_STAGES.map((st) => (
              <div
                key={st.stage}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 flex flex-col gap-3 opacity-90"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--ink-muted)]">
                    {st.targetCefr} · Direncanakan
                  </span>
                  <Lock className="w-3.5 h-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg font-semibold text-[var(--ink)]">
                  {st.title}
                </h3>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  {st.objective}
                </p>
                <ul className="divide-y divide-[var(--border)] text-xs mt-1">
                  {st.chapters.map((c) => (
                    <li key={c.number} className="py-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-[var(--ink)] font-medium">
                        {String(c.number).padStart(2, '0')}. {c.title}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-6">
            <div className="flex items-center gap-2 text-[var(--writing)] mb-2">
              <PenLine className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-semibold">
                Jalur Masa Depan — Writing Curriculum (16 Chapters)
              </span>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] mb-4 max-w-3xl leading-relaxed">
              Jalur Writing (Task 1 &amp; Task 2) merupakan bagian kanonikal dari ROADMAP.md dan akan
              diimplementasikan pada fase mendatang lengkap dengan evaluator rubrik IELTS berbasis bukti tekstual.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {FUTURE_WRITING_CHAPTERS.map((w) => (
                <div
                  key={w.code}
                  className="border border-[var(--border)] rounded-lg px-3 py-2.5 text-[var(--ink-secondary)]"
                >
                  <span className="font-mono-num font-semibold text-[var(--writing)]">
                    {w.code}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="text-[var(--ink)] font-medium">{w.title}</span>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{w.focus}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </motion.div>
  );
}
