'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  HelpCircle,
  Layers,
  Lightbulb,
  Lock,
  PenLine,
  Repeat,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  computeProgressSync,
  getModeScaffoldingConfig,
  type LessonWorkspaceMode,
  type PrototypeTheme,
  type PrototypeViewport,
} from '@/lib/design-reference/helpers';
import {
  RETENTION_ITEMS,
  SAMPLE_CHAPTERS_TREE,
  type PageId,
} from '@/lib/design-reference/spec-data';
import {
  EmptyStatePanel,
  MetaLine,
  ProgressTrack,
  ReadingPassageSurface,
  StatusIndicator,
  useThemeVars,
} from './PrototypePrimitives';

/* -------------------------------------------------------------------------- */
/* PAGE 01 — HOME / LEARNING DASHBOARD                                        */
/* -------------------------------------------------------------------------- */
export function Page01DashboardProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [isNewLearner, setIsNewLearner] = useState(false);
  const isMobile = viewport === 'mobile';

  return (
    <div className="flex flex-col gap-6">
      {/* State Switcher Strip for Design Exploration */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <MetaLine items={['Page 01', 'Home / Learning Dashboard']} tokens={tokens} accentFirst />
        <div
          className="inline-flex items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
        >
          <button
            type="button"
            onClick={() => setIsNewLearner(false)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              !isNewLearner
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            Active Learner
          </button>
          <button
            type="button"
            onClick={() => setIsNewLearner(true)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              isNewLearner
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            New Learner Empty State
          </button>
        </div>
      </div>

      {isNewLearner ? (
        <div className="flex flex-col gap-6">
          <section
            className="rounded-xl border p-6 sm:p-8 flex flex-col gap-5"
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <MetaLine
              items={['Welcome to Rhetora', 'Stage I · Precision & Comprehension']}
              tokens={tokens}
              accentFirst
            />
            <h2
              className="font-display text-2xl sm:text-3xl font-semibold leading-tight text-balance"
              style={{ color: tokens.ink }}
            >
              Read sharply. Write with purpose.
            </h2>
            <p className="text-sm leading-relaxed max-w-xl" style={{ color: tokens.inkSecondary }}>
              Rhetora builds academic reading precision step by step—pairing structured chapters
              with uninterrupted reading practice and spaced long-term retention.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('page-03')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap"
                style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
              >
                <span>Start Ch. 01 · Discover</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('page-02')}
                className="px-4 py-2.5 rounded-lg border text-sm font-medium whitespace-nowrap"
                style={{ borderColor: tokens.border, color: tokens.ink }}
              >
                Explore Learning Path
              </button>
            </div>
          </section>

          <EmptyStatePanel
            title="No completed exercises yet"
            description="Your retention queue, skill mastery map, and reading diagnostics will populate automatically after your first guided exercise—never showing misleading 0% scores."
            actionLabel="Preview Reading Studio"
            onAction={() => onNavigate('page-05')}
            tokens={tokens}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Top Focus Hero + Compact Progress */}
          <section className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div
              className={`${isMobile ? '' : 'col-span-8'} rounded-xl border p-5 sm:p-6 flex flex-col justify-between gap-5`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div>
                <MetaLine
                  items={['Welcome back, Alya', 'Stage I · Current Focus']}
                  tokens={tokens}
                  accentFirst
                />
                <h2
                  className="font-display text-2xl sm:text-3xl font-semibold mt-2 leading-tight text-balance"
                  style={{ color: tokens.ink }}
                >
                  Ch. 02 · Main Ideas &amp; Supporting Details
                </h2>
                <p className="text-sm mt-2 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  Next up: <strong style={{ color: tokens.ink }}>Guided Practice · Group 01</strong>{' '}
                  — Distinguish central thesis claims from narrow statistical illustrations.
                </p>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t"
                style={{ borderColor: tokens.border }}
              >
                <MetaLine
                  items={['4 ordered items', 'Strategy guidance on', '~8 min']}
                  tokens={tokens}
                />
                <button
                  type="button"
                  onClick={() => onNavigate('page-03')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap"
                  style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
                >
                  <span>Continue Guided Practice</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className={`${isMobile ? '' : 'col-span-4'} rounded-xl border p-5 sm:p-6 flex flex-col justify-between gap-4`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div>
                <p className="text-xs font-medium" style={{ color: tokens.inkMuted }}>
                  Overall Stage I Progress
                </p>
                <p
                  className="font-mono-num text-2xl font-semibold mt-1"
                  style={{ color: tokens.ink }}
                >
                  31%
                </p>
              </div>

              <ProgressTrack
                label="Lessons completed"
                percent={31}
                counterText="10 / 32"
                tokens={tokens}
              />

              <div
                className="pt-3 border-t flex items-center justify-between text-xs"
                style={{ borderColor: tokens.border }}
              >
                <span style={{ color: tokens.inkSecondary }}>Skills mastered</span>
                <span className="font-mono-num font-semibold" style={{ color: tokens.ink }}>
                  4 / 16
                </span>
              </div>
            </div>
          </section>

          {/* Distinct Learning Objectives: Focused Practice vs Long-Term Retention vs Reading Studio */}
          <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            <div
              className="rounded-xl border p-5 flex flex-col justify-between gap-3"
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div className="flex items-center justify-between">
                <MetaLine items={['01 · Focused Practice']} tokens={tokens} accentFirst />
                <Layers className="w-4 h-4" style={{ color: tokens.accent }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
                  Build Competency Precision
                </h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  2 skills currently developing: Central Idea Extraction &amp; TFNG Verification.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('page-02')}
                className="self-start text-xs font-semibold hover:underline"
                style={{ color: tokens.accent }}
              >
                Open Learning Path →
              </button>
            </div>

            <div
              className="rounded-xl border p-5 flex flex-col justify-between gap-3"
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div className="flex items-center justify-between">
                <MetaLine items={['02 · Long-Term Retention']} tokens={tokens} accentFirst />
                <Repeat className="w-4 h-4" style={{ color: tokens.warning }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
                  2 Reviews Due Today
                </h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  7-day check on Ch. 01 Anatomy &amp; 3-day check on Ch. 06 Paraphrasing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('page-04')}
                className="self-start text-xs font-semibold hover:underline"
                style={{ color: tokens.accent }}
              >
                Review Retention Queue →
              </button>
            </div>

            <div
              className="rounded-xl border p-5 flex flex-col justify-between gap-3"
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div className="flex items-center justify-between">
                <MetaLine items={['03 · Reading Studio']} tokens={tokens} accentFirst />
                <BookOpen className="w-4 h-4" style={{ color: tokens.accent }} />
              </div>
              <div>
                <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
                  Extensive Academic Reading
                </h3>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  Read full passages calmly, map paragraph roles, and reconstruct main arguments.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('page-05')}
                className="self-start text-xs font-semibold hover:underline"
                style={{ color: tokens.accent }}
              >
                Enter Reading Studio →
              </button>
            </div>
          </section>

          {/* Recent Activity & Attention Item */}
          <section className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div
              className={`${isMobile ? '' : 'col-span-7'} rounded-xl border p-5 flex flex-col gap-3`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
                  Recent Learning Activity
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('page-08')}
                  className="text-xs font-medium hover:underline"
                  style={{ color: tokens.accent }}
                >
                  View Analytics →
                </button>
              </div>
              <div className="divide-y" style={{ borderColor: tokens.border }}>
                {[
                  {
                    title: 'Ch. 01 · Mixed Drills completed',
                    meta: 'Yesterday · 88% accuracy · +40 XP',
                  },
                  {
                    title: 'Reading Studio: Deep-Sea Vent Ecosystems',
                    meta: '2 days ago · Reconstruction 82%',
                  },
                  {
                    title: 'Ch. 08 · Guided Practice (TFNG Group 01)',
                    meta: '3 days ago · 2 items need attention',
                  },
                ].map((act) => (
                  <div key={act.title} className="py-2.5 flex flex-col gap-0.5">
                    <p className="text-sm font-medium" style={{ color: tokens.ink }}>
                      {act.title}
                    </p>
                    <p className="text-xs font-mono-num" style={{ color: tokens.inkMuted }}>
                      {act.meta}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div
              className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 flex flex-col justify-between gap-4`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div className="flex flex-col gap-2">
                <StatusIndicator tone="warning" label="Needs Attention" tokens={tokens} />
                <h3 className="font-display text-lg font-semibold mt-1" style={{ color: tokens.ink }}>
                  FALSE vs NOT GIVEN Distinction
                </h3>
                <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  Two recent items in Ch. 08 were marked FALSE when the passage omitted the claim
                  entirely. Targeted verification review is ready.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('page-06')}
                className="self-start px-4 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap"
                style={{ borderColor: tokens.border, color: tokens.ink }}
              >
                Practice TFNG in Bank →
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 02 — LEARNING PATH                                                    */
/* -------------------------------------------------------------------------- */
export function Page02LearningPathProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [selectedStage, setSelectedStage] = useState<'stage1' | 'future' | 'writing'>('stage1');
  const [expandedChapter, setExpandedChapter] = useState<string>('ch02');
  const isMobile = viewport === 'mobile';

  return (
    <div className="flex flex-col gap-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div>
          <MetaLine items={['Page 02', 'Deterministic Curriculum']} tokens={tokens} accentFirst />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Learning Path
          </h2>
          <p className="text-xs mt-1" style={{ color: tokens.inkSecondary }}>
            Stage → Chapter → Competency → Question Group → Ordered Questions (never shuffled).
          </p>
        </div>

        {/* Stage Navigation */}
        <div
          className="inline-flex flex-wrap items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
        >
          {[
            { id: 'stage1' as const, label: 'Stage I · Active' },
            { id: 'future' as const, label: 'Stages II–IV · Planned' },
            { id: 'writing' as const, label: 'Writing Path · Planned' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedStage(st.id)}
              className="px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap"
              style={
                selectedStage === st.id
                  ? { backgroundColor: tokens.surface, color: tokens.ink }
                  : { color: tokens.inkMuted }
              }
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {selectedStage === 'stage1' && (
        <div className="flex flex-col gap-3">
          {SAMPLE_CHAPTERS_TREE.map((ch, idx) => {
            const isOpen = expandedChapter === ch.id;
            const tone =
              ch.status === 'mastered'
                ? 'success'
                : ch.status === 'in_progress'
                  ? 'accent'
                  : 'muted';
            const statusText =
              ch.status === 'mastered'
                ? 'Completed'
                : ch.status === 'in_progress'
                  ? 'In Progress'
                  : 'Not Started';

            return (
              <div key={ch.id} className="flex gap-3">
                {/* Connected Progression Spine (Desktop/Tablet) */}
                {!isMobile && (
                  <div className="flex flex-col items-center pt-5 w-6 shrink-0">
                    <div
                      className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono-num font-semibold border"
                      style={
                        ch.status === 'mastered'
                          ? {
                              backgroundColor: tokens.accent,
                              borderColor: tokens.accent,
                              color: tokens.accentInk,
                            }
                          : ch.status === 'in_progress'
                            ? {
                                backgroundColor: tokens.accentSoft,
                                borderColor: tokens.accent,
                                color: tokens.accent,
                              }
                            : {
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                                color: tokens.inkMuted,
                              }
                      }
                    >
                      {ch.status === 'mastered' ? <Check className="w-3.5 h-3.5" /> : ch.number}
                    </div>
                    {idx < SAMPLE_CHAPTERS_TREE.length - 1 && (
                      <div
                        className="w-px flex-1 my-1"
                        style={{ backgroundColor: tokens.border }}
                      />
                    )}
                  </div>
                )}

                <article
                  className="flex-1 rounded-xl border overflow-hidden"
                  style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedChapter(isOpen ? '' : ch.id)}
                    className="w-full p-4 sm:p-5 flex items-center justify-between gap-4 text-left"
                  >
                    <div className="min-w-0">
                      <MetaLine
                        items={[
                          `Chapter ${ch.number}`,
                          ch.cefr,
                          `Difficulty ${ch.difficulty}`,
                          ch.prerequisite,
                        ]}
                        tokens={tokens}
                      />
                      <h3
                        className="font-display text-lg font-semibold mt-1"
                        style={{ color: tokens.ink }}
                      >
                        {ch.title}
                      </h3>
                      <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
                        {ch.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {!isMobile && (
                        <StatusIndicator tone={tone} label={statusText} tokens={tokens} />
                      )}
                      <span
                        className="font-mono-num text-xs font-semibold"
                        style={{ color: tokens.ink }}
                      >
                        {ch.progress}%
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4" style={{ color: tokens.inkMuted }} />
                      ) : (
                        <ChevronDown className="w-4 h-4" style={{ color: tokens.inkMuted }} />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div
                      className="border-t p-4 sm:p-5 flex flex-col gap-5"
                      style={{ backgroundColor: tokens.canvas, borderColor: tokens.border }}
                    >
                      <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
                        <div className={`${isMobile ? '' : 'col-span-7'} flex flex-col gap-2`}>
                          <p className="text-xs font-semibold" style={{ color: tokens.ink }}>
                            Learning Objectives
                          </p>
                          <ul
                            className="list-disc list-inside text-xs space-y-1"
                            style={{ color: tokens.inkSecondary }}
                          >
                            {ch.objectives.map((o) => (
                              <li key={o}>{o}</li>
                            ))}
                          </ul>
                        </div>
                        <div className={`${isMobile ? '' : 'col-span-5'} flex flex-col gap-2 text-xs`}>
                          <p style={{ color: tokens.inkSecondary }}>
                            <strong style={{ color: tokens.ink }}>Completion Criteria:</strong>{' '}
                            {ch.criteria}
                          </p>
                          <p style={{ color: tokens.inkSecondary }}>
                            <strong style={{ color: tokens.ink }}>Prerequisite:</strong>{' '}
                            {ch.prerequisite}
                          </p>
                        </div>
                      </div>

                      {/* Hierarchy: Competency -> Question Group -> Ordered Questions */}
                      <div className="flex flex-col gap-3">
                        <p className="text-xs font-semibold" style={{ color: tokens.ink }}>
                          Competency → Question Group → Ordered Questions
                        </p>
                        {ch.competencies.map((comp) => (
                          <div
                            key={comp.code}
                            className="rounded-lg border p-4 flex flex-col gap-3"
                            style={{
                              backgroundColor: tokens.surface,
                              borderColor: tokens.border,
                            }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold" style={{ color: tokens.ink }}>
                                {comp.label}
                              </span>
                              <span
                                className="font-mono-num text-[11px]"
                                style={{ color: tokens.inkMuted }}
                              >
                                {comp.code}
                              </span>
                            </div>

                            {comp.groups.map((grp) => (
                              <div
                                key={grp.id}
                                className="rounded-lg border p-3.5 flex flex-col gap-2.5"
                                style={{
                                  backgroundColor: tokens.surfaceMuted,
                                  borderColor: tokens.border,
                                }}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <MetaLine
                                    items={[grp.sequence, grp.type, `Phase: ${grp.phase}`]}
                                    tokens={tokens}
                                    accentFirst
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('page-03')}
                                    className="text-xs font-semibold hover:underline"
                                    style={{ color: tokens.accent }}
                                  >
                                    Open Group in Workspace →
                                  </button>
                                </div>
                                <p className="text-sm font-medium" style={{ color: tokens.ink }}>
                                  {grp.title}
                                </p>
                                <ol
                                  className="text-xs space-y-1 pl-4 list-decimal font-mono-num"
                                  style={{ color: tokens.inkSecondary }}
                                >
                                  {grp.questions.map((qText) => (
                                    <li key={qText}>{qText}</li>
                                  ))}
                                </ol>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>

                      {/* 4 Lesson Phases Entry */}
                      <div
                        className={`grid gap-2.5 ${isMobile ? 'grid-cols-2' : 'grid-cols-4'}`}
                      >
                        {(['Discover', 'Guided Practice', 'Mixed Drills', 'Mastery Challenge'] as const).map(
                          (phase, pIdx) => (
                            <button
                              key={phase}
                              type="button"
                              onClick={() => onNavigate('page-03')}
                              className="rounded-lg border p-3 text-left transition-colors"
                              style={{
                                backgroundColor: tokens.surface,
                                borderColor: tokens.border,
                              }}
                            >
                              <span
                                className="font-mono-num text-[11px]"
                                style={{ color: tokens.inkMuted }}
                              >
                                0{pIdx + 1}
                              </span>
                              <p
                                className="text-xs font-semibold mt-0.5"
                                style={{ color: tokens.ink }}
                              >
                                {phase}
                              </p>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  )}
                </article>
              </div>
            );
          })}
        </div>
      )}

      {selectedStage === 'future' && (
        <div className="flex flex-col gap-4">
          <StatusIndicator
            tone="muted"
            label="Planned Curriculum · Stages II–IV (Not Yet Active)"
            tokens={tokens}
          />
          <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {[
              {
                stage: 'Stage II · Interpretation & Argument',
                cefr: 'B2+ → C1',
                chapters: ['Ch. 09 Inference', 'Ch. 11 Tone & Stance', 'Ch. 15 Information Verification'],
              },
              {
                stage: 'Stage III · Critical Academic Literacy',
                cefr: 'C1',
                chapters: ['Ch. 17 Evaluating Evidence', 'Ch. 22 Research Literacy', 'Ch. 24 Statistical Reasoning'],
              },
              {
                stage: 'Stage IV · Synthesis & Mastery',
                cefr: 'C1 / C2 Challenge',
                chapters: ['Ch. 25 Synthesising Perspectives', 'Ch. 26 Comparative Reading', 'Ch. 32 Mastery Assessment'],
              },
            ].map((s) => (
              <div
                key={s.stage}
                className="rounded-xl border p-5 flex flex-col gap-3"
                style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              >
                <div className="flex items-center justify-between">
                  <MetaLine items={[s.cefr, 'Planned']} tokens={tokens} />
                  <Lock className="w-3.5 h-3.5" style={{ color: tokens.inkMuted }} />
                </div>
                <h3 className="font-display text-base font-semibold" style={{ color: tokens.ink }}>
                  {s.stage}
                </h3>
                <ul className="text-xs space-y-1.5" style={{ color: tokens.inkSecondary }}>
                  {s.chapters.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedStage === 'writing' && (
        <div
          className="rounded-xl border p-6 flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <PenLine className="w-4 h-4" style={{ color: tokens.inkMuted }} />
              <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
                Writing Path (W01–W16) · Future Product Direction
              </h3>
            </div>
            <StatusIndicator tone="muted" label="Unavailable · Scheduled Phase 5" tokens={tokens} />
          </div>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: tokens.inkSecondary }}>
            Rhetora’s Writing curriculum (Task 1 Visual Data &amp; Task 2 Academic Essay) is part
            of the canonical roadmap, intentionally kept non-playable until evidence-based rubric
            evaluation launches.
          </p>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 03 — LESSON WORKSPACE (4 DISTINGUISHABLE MODES)                       */
/* -------------------------------------------------------------------------- */
export function Page03LessonWorkspaceProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [mode, setMode] = useState<LessonWorkspaceMode>('guided_practice');
  const [mobilePane, setMobilePane] = useState<'passage' | 'question'>('question');
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [questionIdx, setQuestionIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [showHint, setShowHint] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const isMobile = viewport === 'mobile';
  const scaffolding = getModeScaffoldingConfig(mode);
  const totalQuestions = 4;
  const progress = computeProgressSync(questionIdx, totalQuestions, submitted ? questionIdx + 1 : questionIdx);

  const handleModeChange = (next: LessonWorkspaceMode) => {
    setMode(next);
    setSelectedOption('');
    setShowHint(false);
    setSubmitted(false);
  };

  const correctAnswer = 'FALSE';
  const isCorrect = selectedOption === correctAnswer;

  return (
    <div className="flex flex-col gap-5">
      {/* Mode Explorer Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <MetaLine
          items={['Page 03', 'Lesson Workspace', '4 Pedagogical Modes']}
          tokens={tokens}
          accentFirst
        />
        <div
          className="inline-flex flex-wrap items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
          role="tablist"
          aria-label="Lesson pedagogical modes"
        >
          {(
            [
              ['discover', 'A. Discover'],
              ['guided_practice', 'B. Guided Practice'],
              ['mixed_drills', 'C. Mixed Drills'],
              ['mastery_challenge', 'D. Mastery Challenge'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              onClick={() => handleModeChange(id)}
              className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
              style={
                mode === id
                  ? { backgroundColor: tokens.surface, color: tokens.ink }
                  : { color: tokens.inkMuted }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Workspace Header Bar */}
      <header
        className="rounded-xl border p-4 flex flex-col gap-3"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('page-02')}
              className="text-xs font-medium hover:underline whitespace-nowrap"
              style={{ color: tokens.accent }}
            >
              ← Learning Path
            </button>
            <span aria-hidden="true" style={{ color: tokens.border }}>
              |
            </span>
            <MetaLine
              items={[
                'Ch. 08 · Facts, Claims & Evidence',
                mode === 'mastery_challenge' ? 'Unseen Context Assessment' : 'Group 01 · TFNG',
              ]}
              tokens={tokens}
            />
          </div>

          <StatusIndicator
            tone={
              mode === 'discover'
                ? 'accent'
                : mode === 'guided_practice'
                  ? 'success'
                  : mode === 'mixed_drills'
                    ? 'warning'
                    : 'error'
            }
            label={scaffolding.title}
            tokens={tokens}
          />
        </div>

        <ProgressTrack
          label={scaffolding.pedagogicalRole}
          percent={mode === 'discover' ? 50 : progress.percent}
          counterText={mode === 'discover' ? 'Concept 1 / 2' : `Question ${progress.counterLabel}`}
          tokens={tokens}
        />
      </header>

      {/* MODE A: DISCOVER (Annotated Concept Layout) */}
      {mode === 'discover' ? (
        <div
          className="rounded-xl border p-6 sm:p-8 flex flex-col gap-5 max-w-3xl"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <MetaLine items={['Concept Introduction', 'Ch. 08 · Discover']} tokens={tokens} accentFirst />
          <h3 className="font-display text-2xl font-semibold" style={{ color: tokens.ink }}>
            The Golden Rule: FALSE vs NOT GIVEN
          </h3>
          <p className="text-sm leading-relaxed" style={{ color: tokens.inkSecondary }}>
            <strong style={{ color: tokens.ink }}>TRUE</strong> means the passage explicitly confirms
            the claim. <strong style={{ color: tokens.ink }}>FALSE</strong> means the passage
            explicitly states the opposite. <strong style={{ color: tokens.ink }}>NOT GIVEN</strong>{' '}
            means the passage neither confirms nor contradicts the claim.
          </p>

          <div
            className="rounded-xl border p-4 sm:p-5 flex flex-col gap-3"
            style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
          >
            <p className="text-xs font-semibold" style={{ color: tokens.accent }}>
              Annotated Text Example
            </p>
            <p className="passage-prose text-sm" style={{ color: tokens.ink }}>
              &ldquo;The survey included 420 urban households across two districts.&rdquo;
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t" style={{ borderColor: tokens.border }}>
              <div>
                <p className="font-semibold" style={{ color: tokens.success }}>
                  Claim A: Fewer than 500 households participated → TRUE
                </p>
                <p className="mt-0.5" style={{ color: tokens.inkSecondary }}>
                  420 is directly verifiable as fewer than 500.
                </p>
              </div>
              <div>
                <p className="font-semibold" style={{ color: tokens.warning }}>
                  Claim B: Most participants were homeowners → NOT GIVEN
                </p>
                <p className="mt-0.5" style={{ color: tokens.inkSecondary }}>
                  Homeownership is never mentioned—do not mark FALSE.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs" style={{ color: tokens.inkMuted }}>
              Tip: To prove FALSE, write the exact contradicting sentence from the passage.
            </span>
            <button
              type="button"
              onClick={() => handleModeChange('guided_practice')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
            >
              <span>{scaffolding.primaryActionLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* MODES B, C, D: Split-view on Desktop, Single-column Segmented Switch on Mobile */
        <div className="flex flex-col gap-4">
          {isMobile && (
            <div
              className="grid grid-cols-2 p-1 rounded-lg border sticky top-0 z-10"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              <button
                type="button"
                onClick={() => setMobilePane('passage')}
                className="py-2 rounded-md text-xs font-semibold"
                style={
                  mobilePane === 'passage'
                    ? { backgroundColor: tokens.surface, color: tokens.ink }
                    : { color: tokens.inkMuted }
                }
              >
                Reading Passage
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('question')}
                className="py-2 rounded-md text-xs font-semibold"
                style={
                  mobilePane === 'question'
                    ? { backgroundColor: tokens.surface, color: tokens.ink }
                    : { color: tokens.inkMuted }
                }
              >
                Question {progress.counterLabel}
              </button>
            </div>
          )}

          <div className={`grid gap-6 items-start ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            {/* Reading Passage Pane */}
            {(!isMobile || mobilePane === 'passage') && (
              <div className={isMobile ? '' : 'col-span-7'}>
                <ReadingPassageSurface
                  tokens={tokens}
                  fontSize={fontSize}
                  onFontSizeChange={setFontSize}
                  highlightParagraph={submitted && scaffolding.instantFeedback ? 'C' : null}
                  highlightedSnippet={
                    submitted && scaffolding.instantFeedback
                      ? 'Most vent animals lack functional digestive tracts as adults'
                      : null
                  }
                />
              </div>
            )}

            {/* Question & Pedagogical Scaffolding Pane */}
            {(!isMobile || mobilePane === 'question') && (
              <div
                className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 sm:p-6 flex flex-col gap-4`}
                style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <MetaLine
                    items={[
                      `Item ${progress.counterLabel}`,
                      mode === 'mixed_drills'
                        ? 'Skill: Fact vs Claim + Paraphrase'
                        : 'Fact vs Claim (TFNG)',
                    ]}
                    tokens={tokens}
                    accentFirst
                  />
                </div>

                {/* Mode-specific Scaffolding Cue */}
                {mode === 'guided_practice' && (
                  <div
                    className="rounded-lg border p-3.5 text-xs flex items-start gap-2.5"
                    style={{ backgroundColor: tokens.accentSoft, borderColor: tokens.border }}
                  >
                    <Compass className="w-4 h-4 shrink-0 mt-0.5" style={{ color: tokens.accent }} />
                    <p style={{ color: tokens.inkSecondary }}>
                      <strong style={{ color: tokens.ink }}>Strategy Guidance:</strong> Locate{' '}
                      <em>Riftia pachyptila</em> or adult vent animals in Paragraph C and check
                      whether their digestive tract is active or absent.
                    </p>
                  </div>
                )}

                {mode === 'mixed_drills' && (
                  <div
                    className="rounded-lg border p-3 text-xs"
                    style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
                  >
                    <span style={{ color: tokens.inkSecondary }}>
                      Independent Drill · Step-by-step guidance disabled to test flexible transfer.
                    </span>
                  </div>
                )}

                {mode === 'mastery_challenge' && (
                  <div
                    className="rounded-lg border p-3.5 text-xs flex items-start gap-2.5"
                    style={{ backgroundColor: tokens.warningSoft, borderColor: tokens.border }}
                  >
                    <ShieldAlert
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: tokens.warning }}
                    />
                    <p style={{ color: tokens.ink }}>
                      <strong>Mastery Expectation (≥ 75%):</strong> Hints are locked. Answers are
                      evaluated after completing all items in the challenge.
                    </p>
                  </div>
                )}

                <p className="text-base font-semibold leading-relaxed" style={{ color: tokens.ink }}>
                  Adult deep-sea tube worms depend on functional digestive tracts to absorb
                  surface-drifting organic debris.
                </p>

                {/* Answer Options */}
                <div className="flex flex-col gap-2" role="radiogroup" aria-label="TFNG choices">
                  {(['TRUE', 'FALSE', 'NOT GIVEN'] as const).map((opt) => {
                    const chosen = selectedOption === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={submitted}
                        onClick={() => setSelectedOption(opt)}
                        className="w-full px-4 py-3 rounded-lg border text-left text-sm font-medium flex items-center justify-between transition-colors min-h-[44px]"
                        style={
                          chosen
                            ? {
                                borderColor: tokens.accent,
                                backgroundColor: tokens.accentSoft,
                                color: tokens.ink,
                              }
                            : {
                                borderColor: tokens.border,
                                backgroundColor: tokens.surface,
                                color: tokens.inkSecondary,
                              }
                        }
                      >
                        <span>{opt}</span>
                        {chosen && <Check className="w-4 h-4" style={{ color: tokens.accent }} />}
                      </button>
                    );
                  })}
                </div>

                {/* Optional Hint (Only in Guided Practice) */}
                {scaffolding.hintsAllowed && !submitted && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium hover:underline"
                      style={{ color: tokens.accent }}
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      <span>{showHint ? 'Hide Strategy Hint' : 'Show Optional Hint'}</span>
                    </button>
                    {showHint && (
                      <p
                        className="mt-2 rounded-lg border p-3 text-xs leading-relaxed"
                        style={{
                          backgroundColor: tokens.surfaceMuted,
                          borderColor: tokens.border,
                          color: tokens.inkSecondary,
                        }}
                      >
                        Check the first sentence of Paragraph C: &ldquo;lack functional digestive
                        tracts as adults&rdquo; directly contradicts the statement.
                      </p>
                    )}
                  </div>
                )}

                {!scaffolding.hintsAllowed && (
                  <p className="text-xs flex items-center gap-1.5" style={{ color: tokens.inkMuted }}>
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>Hints unavailable in {scaffolding.title}</span>
                  </p>
                )}

                {/* Feedback Panel */}
                {submitted && (
                  <div
                    className="rounded-lg border p-4 flex flex-col gap-2 text-xs"
                    style={
                      mode === 'mastery_challenge'
                        ? { backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }
                        : isCorrect
                          ? { backgroundColor: tokens.successSoft, borderColor: tokens.success }
                          : { backgroundColor: tokens.errorSoft, borderColor: tokens.error }
                    }
                  >
                    <p
                      className="font-semibold text-sm"
                      style={{
                        color:
                          mode === 'mastery_challenge'
                            ? tokens.ink
                            : isCorrect
                              ? tokens.success
                              : tokens.error,
                      }}
                    >
                      {mode === 'mastery_challenge'
                        ? 'Response recorded for end-of-challenge grading'
                        : isCorrect
                          ? 'Correct — Explicit Contradiction (FALSE)'
                          : 'Incorrect — Contradiction found in Paragraph C'}
                    </p>
                    {mode !== 'mastery_challenge' && (
                      <p style={{ color: tokens.inkSecondary }}>
                        Paragraph C states: &ldquo;Most vent animals lack functional digestive
                        tracts as adults and instead harbour symbiotic bacteria.&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Footer Action Controls */}
                <div
                  className="flex items-center justify-between gap-3 pt-3 border-t"
                  style={{ borderColor: tokens.border }}
                >
                  <button
                    type="button"
                    disabled={questionIdx === 0}
                    onClick={() => {
                      setQuestionIdx((i) => Math.max(0, i - 1));
                      setSubmitted(false);
                      setSelectedOption('');
                    }}
                    className="px-3.5 py-2 rounded-lg border text-xs font-medium disabled:opacity-40 whitespace-nowrap"
                    style={{ borderColor: tokens.border, color: tokens.inkSecondary }}
                  >
                    Previous Item
                  </button>

                  {!submitted ? (
                    <button
                      type="button"
                      disabled={!selectedOption}
                      onClick={() => setSubmitted(true)}
                      className="px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                      style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
                    >
                      {scaffolding.primaryActionLabel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQuestionIdx((i) => (i + 1) % totalQuestions);
                        setSubmitted(false);
                        setSelectedOption('');
                      }}
                      className="px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap"
                      style={{ backgroundColor: tokens.ink, color: tokens.surface }}
                    >
                      Next Question ({((questionIdx + 1) % totalQuestions) + 1}/{totalQuestions}) →
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 04 — PRACTICE HUB                                                     */
/* -------------------------------------------------------------------------- */
export function Page04PracticeHubProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [emptyQueue, setEmptyQueue] = useState(false);
  const isMobile = viewport === 'mobile';

  const intervals = [1, 3, 7, 14, 30];

  return (
    <div className="flex flex-col gap-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div>
          <MetaLine
            items={['Page 04', 'Practice Hub', 'Focused Practice & Spaced Retention']}
            tokens={tokens}
            accentFirst
          />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Practice &amp; Retention Hub
          </h2>
          <p className="text-xs mt-1" style={{ color: tokens.inkSecondary }}>
            Separates active skill building from 1 · 3 · 7 · 14 · 30-day spaced retention reviews.
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
        >
          <button
            type="button"
            onClick={() => setEmptyQueue(false)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              !emptyQueue
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            Reviews Due
          </button>
          <button
            type="button"
            onClick={() => setEmptyQueue(true)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              emptyQueue
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            Caught-Up Empty State
          </button>
        </div>
      </div>

      {/* Section 1: Focused Practice vs Section 2: Long-Term Retention */}
      <section
        className="rounded-xl border p-5 flex flex-col gap-4"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
              Long-Term Retention Schedule
            </h3>
            <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
              Independent recall extends intervals forward; mistakes gently reset to shorter checks.
            </p>
          </div>
          <div className="flex items-center gap-1.5 font-mono-num text-xs">
            {intervals.map((d) => (
              <span
                key={d}
                className="px-2 py-1 rounded border"
                style={{
                  backgroundColor: d === 7 ? tokens.accentSoft : tokens.surfaceMuted,
                  borderColor: d === 7 ? tokens.accent : tokens.border,
                  color: d === 7 ? tokens.accent : tokens.inkSecondary,
                }}
              >
                {d}d
              </span>
            ))}
          </div>
        </div>

        {emptyQueue ? (
          <EmptyStatePanel
            title="All spaced reviews are caught up for today"
            description="Your next scheduled check (Anaphoric Reference Tracking · 14d interval) opens in 5 days. Use Focused Practice or Reading Studio in the meantime."
            actionLabel="Start Focused Practice"
            onAction={() => onNavigate('page-03')}
            tokens={tokens}
          />
        ) : (
          <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {RETENTION_ITEMS.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border p-4 flex flex-col justify-between gap-3"
                style={{ backgroundColor: tokens.canvas, borderColor: tokens.border }}
              >
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <MetaLine items={[item.chapter, `Interval ${item.intervalDays}d → ${item.nextIntervalDays}d`]} tokens={tokens} />
                    <StatusIndicator
                      tone={
                        item.status === 'due'
                          ? 'warning'
                          : item.status === 'strengthened'
                            ? 'success'
                            : 'muted'
                      }
                      label={item.dueLabel}
                      tokens={tokens}
                    />
                  </div>
                  <p className="text-sm font-semibold mt-1" style={{ color: tokens.ink }}>
                    {item.skill}
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
                    <strong style={{ color: tokens.ink }}>Why recommended:</strong> {item.reason}
                  </p>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-2.5 border-t text-xs"
                  style={{ borderColor: tokens.border }}
                >
                  <span className="font-mono-num" style={{ color: tokens.inkMuted }}>
                    Last: {item.lastPracticed}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('page-03')}
                    className="font-semibold hover:underline"
                    style={{ color: tokens.accent }}
                  >
                    {item.status === 'due' ? 'Start Retention Check →' : 'Preview Skill →'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sections 3, 4, 5: Remediation, Recent Mistakes, Focused Practice & Upcoming */}
      <div className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
        <section
          className={`${isMobile ? '' : 'col-span-7'} rounded-xl border p-5 flex flex-col gap-4`}
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
              Recommended Skill Remediation
            </h3>
            <Sparkles className="w-4 h-4" style={{ color: tokens.accent }} />
          </div>

          <div
            className="rounded-lg border p-4 flex flex-col gap-2"
            style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
          >
            <MetaLine items={['Struggling · Ch. 08', 'Prerequisite Link: Ch. 06']} tokens={tokens} accentFirst />
            <p className="text-sm font-semibold" style={{ color: tokens.ink }}>
              Fact vs Claim Verification (TFNG)
            </p>
            <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
              <strong>Diagnosis rationale:</strong> Recent errors occurred on quantifier shifts
              (&ldquo;most&rdquo; vs &ldquo;all&rdquo;). Reviewing Ch. 06 Paraphrasing Equivalence
              before retrying Ch. 08 prevents recurring false positives.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('page-03')}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
                style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
              >
                Practice Prerequisite Ch. 06 →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('page-06')}
                className="px-3.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap"
                style={{ borderColor: tokens.border, color: tokens.ink }}
              >
                Browse TFNG Items
              </button>
            </div>
          </div>

          <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: tokens.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: tokens.ink }}>
                Focused Practice Session
              </p>
              <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                Pick up deterministic Question Groups in Ch. 02 without timer pressure.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('page-02')}
              className="text-xs font-semibold whitespace-nowrap hover:underline"
              style={{ color: tokens.accent }}
            >
              Choose Group →
            </button>
          </div>
        </section>

        <section
          className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 flex flex-col gap-4`}
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
              Recent Mistakes &amp; Upcoming
            </h3>
            <CalendarClock className="w-4 h-4" style={{ color: tokens.inkMuted }} />
          </div>

          <div className="divide-y" style={{ borderColor: tokens.border }}>
            <div className="py-2.5 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: tokens.error }}>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Scope Distortion · Ch. 08</span>
              </div>
              <p className="text-xs" style={{ color: tokens.ink }}>
                &ldquo;Do larval vent species require thermal thresholds above 40°C?&rdquo;
              </p>
              <button
                type="button"
                onClick={() => onNavigate('page-03')}
                className="self-start text-xs font-semibold hover:underline"
                style={{ color: tokens.accent }}
              >
                Retry with Evidence View →
              </button>
            </div>

            <div className="py-2.5 flex flex-col gap-1">
              <MetaLine items={['Upcoming · In 5 Days', '14d Interval']} tokens={tokens} />
              <p className="text-xs font-medium" style={{ color: tokens.ink }}>
                Ch. 04 · Anaphoric Reference Tracking (Unseen Passage)
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
