'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Flag,
  Highlighter,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  classifySkillDisplayState,
  filterBankItems,
  formatCountdown,
  type PrototypeTheme,
  type PrototypeViewport,
  type TestCenterPhase,
} from '@/lib/design-reference/helpers';
import {
  BANK_ITEMS,
  SAMPLE_PASSAGE_VENT,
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
/* PAGE 05 — READING STUDIO                                                   */
/* -------------------------------------------------------------------------- */
export function Page05ReadingStudioProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [pureFocus, setPureFocus] = useState(false);
  const [showHighlight, setShowHighlight] = useState(true);
  const [activeAnchor, setActiveAnchor] = useState('B');
  const [studioTab, setStudioTab] = useState<'roles' | 'reconstruct' | 'transfer'>('reconstruct');
  const [draftSummary, setDraftSummary] = useState(
    'Deep-sea vent communities survive without sunlight because specialised bacteria convert dissolved hydrogen sulphide into organic sugars via chemosynthesis, supporting symbiotic tube worms.'
  );
  const [evaluated, setEvaluated] = useState(true);
  const [globalChoice, setGlobalChoice] = useState('Chemosynthetic bacteria');

  const isMobile = viewport === 'mobile';

  return (
    <div className="flex flex-col gap-5">
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div>
          <MetaLine
            items={['Page 05', 'Reading Studio', 'Extensive Reading & Reconstruction']}
            tokens={tokens}
            accentFirst
          />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Reading Studio
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHighlight((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap"
            style={
              showHighlight
                ? {
                    borderColor: tokens.accent,
                    backgroundColor: tokens.accentSoft,
                    color: tokens.accent,
                  }
                : { borderColor: tokens.border, color: tokens.inkSecondary }
            }
          >
            <Highlighter className="w-3.5 h-3.5" />
            <span>{showHighlight ? 'Highlight On' : 'Highlight Off'}</span>
          </button>

          {!isMobile && (
            <button
              type="button"
              onClick={() => setPureFocus((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap"
              style={{ borderColor: tokens.border, color: tokens.inkSecondary }}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{pureFocus ? 'Show Studio Panel' : 'Pure Reading Focus'}</span>
            </button>
          )}
        </div>
      </div>

      <div className={`grid gap-6 items-start ${isMobile || pureFocus ? 'grid-cols-1' : 'grid-cols-12'}`}>
        {/* Primary Calm Editorial Passage */}
        <div className={isMobile || pureFocus ? 'max-w-3xl' : 'col-span-7'}>
          <ReadingPassageSurface
            tokens={tokens}
            fontSize={fontSize}
            onFontSizeChange={setFontSize}
            activeAnchor={activeAnchor}
            onSelectAnchor={setActiveAnchor}
            showParagraphRoles={studioTab === 'roles'}
            highlightedSnippet={
              showHighlight
                ? 'specialised bacteria oxidise the sulphide compounds to convert dissolved carbon dioxide into organic sugars'
                : null
            }
          />
        </div>

        {/* Non-Intrusive Thinking & Reconstruction Studio */}
        {!pureFocus && (
          <div
            className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 flex flex-col gap-4`}
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <div
              className="grid grid-cols-3 p-0.5 rounded-lg border"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
              role="tablist"
              aria-label="Reading Studio tools"
            >
              {(
                [
                  ['roles', 'Paragraphs'],
                  ['reconstruct', 'Reconstruct'],
                  ['transfer', 'Reflect & Check'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={studioTab === id}
                  onClick={() => setStudioTab(id)}
                  className="py-1.5 px-2 rounded-md text-xs font-medium whitespace-nowrap"
                  style={
                    studioTab === id
                      ? { backgroundColor: tokens.surface, color: tokens.ink }
                      : { color: tokens.inkMuted }
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {studioTab === 'roles' && (
              <div className="flex flex-col gap-3">
                <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
                  Inspect how each paragraph advances the passage’s overarching scientific
                  explanation.
                </p>
                <div className="divide-y" style={{ borderColor: tokens.border }}>
                  {SAMPLE_PASSAGE_VENT.paragraphs.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setActiveAnchor(p.label)}
                      className="w-full py-3 text-left flex flex-col gap-1"
                    >
                      <MetaLine
                        items={[`Paragraph ${p.label}`, `Signal: "${p.signal}"`]}
                        tokens={tokens}
                        accentFirst={activeAnchor === p.label}
                      />
                      <p className="text-sm font-medium" style={{ color: tokens.ink }}>
                        {p.role}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {studioTab === 'reconstruct' && (
              <div className="flex flex-col gap-3.5">
                <div>
                  <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
                    Main Argument Reconstruction
                  </h3>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                    Explain in your own words how deep-sea vent ecosystems sustain life without
                    sunlight and why colonies remain unstable.
                  </p>
                </div>

                <label htmlFor="proto-recon-input" className="sr-only">
                  Main argument reconstruction
                </label>
                <textarea
                  id="proto-recon-input"
                  rows={4}
                  value={draftSummary}
                  onChange={(e) => {
                    setDraftSummary(e.target.value);
                    setEvaluated(false);
                  }}
                  className="w-full rounded-lg border p-3 text-xs leading-relaxed"
                  style={{
                    backgroundColor: tokens.canvas,
                    borderColor: tokens.border,
                    color: tokens.ink,
                  }}
                />

                <button
                  type="button"
                  onClick={() => setEvaluated(true)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold self-start whitespace-nowrap"
                  style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
                >
                  Evaluate 4-Criterion Rubric
                </button>

                {evaluated && (
                  <div
                    className="rounded-lg border p-3.5 flex flex-col gap-2.5 text-xs"
                    style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusIndicator tone="success" label="Rubric Score · 82%" tokens={tokens} />
                      <span className="font-mono-num" style={{ color: tokens.inkMuted }}>
                        4-Criterion Check
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono-num text-[11px]">
                      <div
                        className="rounded border px-2.5 py-1.5"
                        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                      >
                        Main Point: 90%
                      </div>
                      <div
                        className="rounded border px-2.5 py-1.5"
                        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                      >
                        Evidence: 85%
                      </div>
                      <div
                        className="rounded border px-2.5 py-1.5"
                        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                      >
                        Relations: 80%
                      </div>
                      <div
                        className="rounded border px-2.5 py-1.5"
                        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
                      >
                        Completeness: 72%
                      </div>
                    </div>
                    <p style={{ color: tokens.inkSecondary }}>
                      Gap noted: mention ephemeral vent lifespans &amp; larval dispersal from
                      Paragraph D for full completeness.
                    </p>
                  </div>
                )}
              </div>
            )}

            {studioTab === 'transfer' && (
              <div className="flex flex-col gap-4">
                <div>
                  <p className="text-xs font-semibold" style={{ color: tokens.accent }}>
                    Comprehension Reflection
                  </p>
                  <p className="text-xs mt-1 leading-relaxed" style={{ color: tokens.inkSecondary }}>
                    Why did the 1977 expedition challenge prior marine biology assumptions?
                  </p>
                </div>

                <div
                  className="pt-3 border-t flex flex-col gap-2"
                  style={{ borderColor: tokens.border }}
                >
                  <p className="text-xs font-semibold" style={{ color: tokens.ink }}>
                    Global Comprehension Check
                  </p>
                  <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                    Primary producers in vent ecosystems are:
                  </p>
                  {['Chemosynthetic bacteria', 'Drifting surface algae', 'Giant tube worms'].map(
                    (opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setGlobalChoice(opt)}
                        className="px-3 py-2 rounded-lg border text-xs text-left font-medium"
                        style={
                          globalChoice === opt
                            ? {
                                borderColor: tokens.accent,
                                backgroundColor: tokens.accentSoft,
                                color: tokens.ink,
                              }
                            : { borderColor: tokens.border, color: tokens.inkSecondary }
                        }
                      >
                        {opt}
                      </button>
                    )
                  )}
                </div>

                <div
                  className="rounded-lg border p-3.5 flex flex-col gap-2"
                  style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
                >
                  <MetaLine items={['Transfer Assessment', 'Unseen Passage Ready']} tokens={tokens} accentFirst />
                  <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                    Ready to test paragraph-function tracking on an unseen Neuroscience passage?
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('page-03')}
                    className="self-start text-xs font-semibold hover:underline"
                    style={{ color: tokens.accent }}
                  >
                    Launch Transfer Check →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 06 — QUESTION BANK                                                    */
/* -------------------------------------------------------------------------- */
export function Page06QuestionBankProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [query, setQuery] = useState('');
  const [searchMode, setSearchMode] = useState<'hybrid' | 'semantic' | 'keyword'>('hybrid');
  const [domainFilter, setDomainFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [expandedStems, setExpandedStems] = useState<Record<string, boolean>>({});
  const [unindexedNotice, setUnindexedNotice] = useState(false);

  const isMobile = viewport === 'mobile';
  const filtered = useMemo(
    () => filterBankItems(BANK_ITEMS, query, domainFilter, typeFilter),
    [query, domainFilter, typeFilter]
  );

  const toggleStem = (id: string) => {
    setExpandedStems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col gap-5">
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div>
          <MetaLine
            items={['Page 06', 'Question Bank', 'Validated Library & Search']}
            tokens={tokens}
            accentFirst
          />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Question Bank
          </h2>
          <p className="text-xs mt-1" style={{ color: tokens.inkSecondary }}>
            Filter by academic domain, exercise type, or concept—every item displays its Question
            Group and full stem.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUnindexedNotice((v) => !v)}
          className="px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap"
          style={{ borderColor: tokens.border, color: tokens.inkSecondary }}
        >
          {unindexedNotice ? 'Hide Fallback Notice' : 'Preview Semantic Fallback'}
        </button>
      </div>

      {/* Search & Filters */}
      <div
        className="rounded-xl border p-4 flex flex-col gap-3"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className={`flex gap-2.5 ${isMobile ? 'flex-col' : 'flex-row'}`}>
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: tokens.inkMuted }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search concept or keyword (e.g. chemosynthesis, tacit coordination)..."
              aria-label="Search Question Bank"
              className="w-full rounded-lg border pl-9 pr-3 py-2 text-xs"
              style={{
                backgroundColor: tokens.canvas,
                borderColor: tokens.border,
                color: tokens.ink,
              }}
            />
          </div>

          <select
            value={searchMode}
            onChange={(e) => setSearchMode(e.target.value as 'hybrid' | 'semantic' | 'keyword')}
            aria-label="Search mode"
            className="rounded-lg border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              color: tokens.ink,
            }}
          >
            <option value="hybrid">Hybrid (RRF)</option>
            <option value="semantic">Semantic Search</option>
            <option value="keyword">Keyword Match</option>
          </select>
        </div>

        <div className={`grid gap-2.5 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            aria-label="Filter by academic domain"
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              color: tokens.ink,
            }}
          >
            <option value="all">All Academic Domains (8)</option>
            <option value="natural_sciences">01 · Natural Sciences &amp; Research</option>
            <option value="technology_digital">02 · Technology &amp; Digital Society</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by exercise type"
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: tokens.surface,
              borderColor: tokens.border,
              color: tokens.ink,
            }}
          >
            <option value="all">All Exercise Types (8)</option>
            <option value="true_false_not_given">True / False / Not Given</option>
            <option value="multiple_choice">Multiple Choice</option>
            <option value="evidence_identification">Evidence Identification</option>
            <option value="summary_completion">Summary Completion</option>
          </select>
        </div>

        {unindexedNotice && (
          <p className="text-xs" style={{ color: tokens.warning }}>
            Semantic search index is unavailable offline — automatically showing local keyword
            matches without losing group context.
          </p>
        )}
      </div>

      {/* Results List */}
      {filtered.length === 0 ? (
        <EmptyStatePanel
          title="No validated questions match those filters"
          description="Try clearing your domain or exercise-type filter, or switch to Hybrid Search."
          actionLabel="Reset Bank Filters"
          onAction={() => {
            setQuery('');
            setDomainFilter('all');
            setTypeFilter('all');
          }}
          tokens={tokens}
        />
      ) : (
        <div
          className="rounded-xl border divide-y"
          style={{
            backgroundColor: tokens.surface,
            borderColor: tokens.border,
          }}
        >
          {filtered.map((item) => {
            const expanded = Boolean(expandedStems[item.id]);
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col gap-3"
                style={{ borderColor: tokens.border }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <MetaLine
                      items={[
                        item.exerciseTypeLabel,
                        item.domainLabel,
                        item.cefr,
                        `Difficulty ${item.difficulty}/4`,
                      ]}
                      tokens={tokens}
                      accentFirst
                    />
                    <p className="text-xs font-medium mt-1" style={{ color: tokens.inkMuted }}>
                      {item.groupContext}
                    </p>
                    <h3 className="text-sm font-semibold mt-1" style={{ color: tokens.ink }}>
                      {item.title}
                    </h3>
                    <p
                      className={`text-xs mt-1.5 leading-relaxed ${expanded ? '' : 'line-clamp-1'}`}
                      style={{ color: tokens.inkSecondary }}
                    >
                      {item.stem}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleStem(item.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold mt-1 hover:underline"
                      style={{ color: tokens.accent }}
                    >
                      <span>{expanded ? 'Collapse full stem' : 'Expand full stem'}</span>
                      {expanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('page-03')}
                    className="px-3.5 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0"
                    style={{ borderColor: tokens.accent, color: tokens.accent }}
                  >
                    {item.actionLabel} →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 07 — TEST CENTER                                                      */
/* -------------------------------------------------------------------------- */
export function Page07TestCenterProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [phase, setPhase] = useState<TestCenterPhase>('preparation');
  const [activeQ, setActiveQ] = useState(1);
  const [flagged, setFlagged] = useState<number[]>([2]);
  const [answered, setAnswered] = useState<Record<number, string>>({
    1: 'TRUE',
    3: 'chemosynthesis',
  });

  const isMobile = viewport === 'mobile';
  const totalQ = 6;
  const answeredCount = Object.keys(answered).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Phase Explorer Strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <MetaLine items={['Page 07', 'Test Center', '4 Exam States']} tokens={tokens} accentFirst />
        <div
          className="inline-flex flex-wrap items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
        >
          {(
            [
              ['preparation', '1. Preparation'],
              ['active', '2. Active Exam'],
              ['confirm', '3. Confirmation'],
              ['results', '4. Results'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPhase(id)}
              className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
              style={
                phase === id
                  ? { backgroundColor: tokens.surface, color: tokens.ink }
                  : { color: tokens.inkMuted }
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* STATE 1: PREPARATION */}
      {phase === 'preparation' && (
        <div className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          <div
            className={`${isMobile ? '' : 'col-span-7'} rounded-xl border p-5 sm:p-6 flex flex-col gap-4`}
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <MetaLine
              items={['Simulation Package A', '3 Passages', '40 Questions Model', '60 Minutes']}
              tokens={tokens}
              accentFirst
            />
            <h3 className="font-display text-2xl font-semibold" style={{ color: tokens.ink }}>
              Academic Reading Timed Simulation
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
              Passages appear in deterministic Question Group sequence. Sidebar navigation hides
              during the active exam to minimize distractions.
            </p>

            <div className="divide-y text-xs" style={{ borderColor: tokens.border }}>
              {[
                'Passage 1 · Deep-Sea Vent Ecosystems (TFNG + Summary Completion · B2+)',
                'Passage 2 · Sleep Consolidation & Memory (Matching Headings + MCQ · C1)',
                'Passage 3 · Algorithmic Pricing Transparency (Evidence ID + Short Answer · C1)',
              ].map((line) => (
                <p key={line} className="py-2.5 font-medium" style={{ color: tokens.ink }}>
                  {line}
                </p>
              ))}
            </div>

            <div
              className="rounded-lg border p-3 text-xs"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              <strong style={{ color: tokens.ink }}>Internal Indicator Notice:</strong>{' '}
              <span style={{ color: tokens.inkSecondary }}>
                Estimated practice band indicators guide study only and are not official IELTS or
                CEFR scores.
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPhase('active')}
              className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
            >
              <span>Begin Timed Simulation (60:00)</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 flex flex-col gap-3`}
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <h4 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
              Preparation Checklist
            </h4>
            <ul className="text-xs space-y-2 list-disc list-inside" style={{ color: tokens.inkSecondary }}>
              <li>Timer runs continuously for 60 minutes once started.</li>
              <li>Flag uncertain items to review before final submission.</li>
              <li>Results unlock full paragraph evidence citations afterwards.</li>
            </ul>
          </div>
        </div>
      )}

      {/* STATE 2: ACTIVE EXAM (Distraction-Minimal) */}
      {phase === 'active' && (
        <div className="flex flex-col gap-4">
          <div
            className="rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <MetaLine
              items={['Active Exam Mode', 'Passage 1 of 3', `Question ${activeQ} of ${totalQ}`]}
              tokens={tokens}
              accentFirst
            />
            <div className="flex items-center gap-3">
              <span
                className="inline-flex items-center gap-1.5 font-mono-num text-sm font-semibold"
                style={{ color: tokens.warning }}
              >
                <Clock className="w-4 h-4" />
                <span>{formatCountdown(2685)}</span>
              </span>
              <button
                type="button"
                onClick={() => setPhase('confirm')}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
                style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
              >
                Review &amp; Submit
              </button>
            </div>
          </div>

          <div className={`grid gap-5 items-start ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            <div className={isMobile ? '' : 'col-span-7'}>
              <ReadingPassageSurface tokens={tokens} fontSize="sm" />
            </div>

            <div className={`${isMobile ? '' : 'col-span-5'} flex flex-col gap-4`}>
              <div
                className="rounded-xl border p-5 flex flex-col gap-4"
                style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <MetaLine items={[`Question ${activeQ}`, 'Group 01 · TFNG']} tokens={tokens} accentFirst />
                  <button
                    type="button"
                    onClick={() =>
                      setFlagged((prev) =>
                        prev.includes(activeQ)
                          ? prev.filter((n) => n !== activeQ)
                          : [...prev, activeQ]
                      )
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium"
                    style={{
                      color: flagged.includes(activeQ) ? tokens.warning : tokens.inkMuted,
                    }}
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{flagged.includes(activeQ) ? 'Flagged' : 'Flag'}</span>
                  </button>
                </div>

                <p className="text-sm font-semibold leading-relaxed" style={{ color: tokens.ink }}>
                  The 1977 Galapagos Rift expedition discovered ecosystems thriving over two
                  kilometres below the ocean surface.
                </p>

                <div className="flex flex-col gap-2">
                  {(['TRUE', 'FALSE', 'NOT GIVEN'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setAnswered((prev) => ({ ...prev, [activeQ]: opt }))}
                      className="px-3.5 py-2.5 rounded-lg border text-xs font-medium text-left"
                      style={
                        answered[activeQ] === opt
                          ? {
                              borderColor: tokens.accent,
                              backgroundColor: tokens.accentSoft,
                              color: tokens.ink,
                            }
                          : { borderColor: tokens.border, color: tokens.inkSecondary }
                      }
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Question Navigator */}
              <div
                className="rounded-xl border p-4 flex flex-col gap-2.5"
                style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              >
                <p className="text-xs font-semibold" style={{ color: tokens.ink }}>
                  Question Navigator ({answeredCount}/{totalQ} answered)
                </p>
                <div className="grid grid-cols-6 gap-2">
                  {Array.from({ length: totalQ }, (_, i) => i + 1).map((num) => {
                    const isCurrent = activeQ === num;
                    const isAnswered = Boolean(answered[num]);
                    const isFlagged = flagged.includes(num);
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setActiveQ(num)}
                        className="h-9 rounded-lg border font-mono-num text-xs font-semibold relative"
                        style={{
                          borderColor: isCurrent
                            ? tokens.accent
                            : isFlagged
                              ? tokens.warning
                              : tokens.border,
                          backgroundColor: isAnswered ? tokens.accentSoft : tokens.canvas,
                          color: isCurrent ? tokens.accent : tokens.ink,
                        }}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STATE 3: SUBMISSION CONFIRMATION */}
      {phase === 'confirm' && (
        <div
          className="rounded-xl border p-6 max-w-xl flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <StatusIndicator
            tone="warning"
            label="Confirm Simulation Submission"
            tokens={tokens}
          />
          <h3 className="font-display text-2xl font-semibold" style={{ color: tokens.ink }}>
            Ready to grade your simulation?
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: tokens.inkSecondary }}>
            You have answered <strong style={{ color: tokens.ink }}>{answeredCount}</strong> of{' '}
            <strong style={{ color: tokens.ink }}>{totalQ}</strong> questions. Unanswered items will
            receive 0 credit. Flagged items: {flagged.length}.
          </p>

          <div className="grid grid-cols-3 gap-3 font-mono-num text-xs">
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              <span style={{ color: tokens.inkMuted }}>Answered</span>
              <p className="text-lg font-semibold mt-0.5">{answeredCount}</p>
            </div>
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              <span style={{ color: tokens.inkMuted }}>Unanswered</span>
              <p className="text-lg font-semibold mt-0.5">{totalQ - answeredCount}</p>
            </div>
            <div
              className="rounded-lg border p-3"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              <span style={{ color: tokens.inkMuted }}>Flagged</span>
              <p className="text-lg font-semibold mt-0.5">{flagged.length}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => setPhase('active')}
              className="px-4 py-2 rounded-lg border text-xs font-medium whitespace-nowrap"
              style={{ borderColor: tokens.border, color: tokens.ink }}
            >
              Return to Exam
            </button>
            <button
              type="button"
              onClick={() => setPhase('results')}
              className="px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap"
              style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
            >
              Submit &amp; View Results
            </button>
          </div>
        </div>
      )}

      {/* STATE 4: RESULTS SUMMARY */}
      {phase === 'results' && (
        <div
          className="rounded-xl border p-6 flex flex-col gap-5"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <MetaLine
                items={['Simulation Completed', '44m 45s used']}
                tokens={tokens}
                accentFirst
              />
              <h3 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
                Simulation Results Summary
              </h3>
            </div>
            <StatusIndicator
              tone="accent"
              label="Internal Practice Indicator · Est. ~6.5 (Not Official IELTS)"
              tokens={tokens}
            />
          </div>

          <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-3'}`}>
            {[
              { label: 'Raw Accuracy', val: '75%', sub: '30 / 40 items correct' },
              { label: 'Strongest Group', val: 'Matching Headings', sub: '90% accuracy' },
              { label: 'Focus Opportunity', val: 'TFNG Verification', sub: '2 scope shifts' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border p-4"
                style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
              >
                <p className="text-xs" style={{ color: tokens.inkMuted }}>
                  {stat.label}
                </p>
                <p className="font-mono-num text-xl font-semibold mt-1" style={{ color: tokens.ink }}>
                  {stat.val}
                </p>
                <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
                  {stat.sub}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('page-08')}
              className="px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap"
              style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
            >
              Inspect Diagnostic Analytics →
            </button>
            <button
              type="button"
              onClick={() => setPhase('preparation')}
              className="px-4 py-2 rounded-lg border text-xs font-medium whitespace-nowrap"
              style={{ borderColor: tokens.border, color: tokens.ink }}
            >
              Back to Test Packages
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 08 — ANALYTICS & PROGRESS                                             */
/* -------------------------------------------------------------------------- */
export function Page08AnalyticsProto({
  theme,
  viewport,
  onNavigate,
}: {
  theme: PrototypeTheme;
  viewport: PrototypeViewport;
  onNavigate: (pageId: PageId) => void;
}) {
  const tokens = useThemeVars(theme);
  const [insufficientDataMode, setInsufficientDataMode] = useState(false);
  const isMobile = viewport === 'mobile';

  const skillRows = useMemo(
    () => [
      {
        name: 'Paragraph Structural Anatomy',
        state: classifySkillDisplayState({
          attemptsCount: 14,
          accuracyPercent: 91,
          completedLessons: 4,
          totalLessons: 4,
        }),
      },
      {
        name: 'Central Idea Extraction',
        state: classifySkillDisplayState({
          attemptsCount: 9,
          accuracyPercent: 78,
          completedLessons: 4,
          totalLessons: 4,
        }),
      },
      {
        name: 'Fact vs Claim (TFNG)',
        state: classifySkillDisplayState({
          attemptsCount: 8,
          accuracyPercent: 63,
          completedLessons: 2,
          totalLessons: 4,
        }),
      },
      {
        name: 'Complex Sentence Decoding',
        state: classifySkillDisplayState({
          attemptsCount: 2,
          accuracyPercent: 50,
          completedLessons: 0,
          totalLessons: 4,
        }),
      },
      {
        name: 'Paraphrasing Intelligence',
        state: classifySkillDisplayState({
          attemptsCount: 0,
          accuracyPercent: null,
          completedLessons: 0,
          totalLessons: 4,
        }),
      },
    ],
    []
  );

  return (
    <div className="flex flex-col gap-6">
      <div
        className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div>
          <MetaLine
            items={['Page 08', 'Analytics & Progress', 'Decision-Focused Diagnostics']}
            tokens={tokens}
            accentFirst
          />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Learning Analytics
          </h2>
          <p className="text-xs mt-1" style={{ color: tokens.inkSecondary }}>
            Every metric answers a learning decision—missing data is explicitly separated from 0%.
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-lg border"
          style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
        >
          <button
            type="button"
            onClick={() => setInsufficientDataMode(false)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              !insufficientDataMode
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            Active Data
          </button>
          <button
            type="button"
            onClick={() => setInsufficientDataMode(true)}
            className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap"
            style={
              insufficientDataMode
                ? { backgroundColor: tokens.surface, color: tokens.ink }
                : { color: tokens.inkMuted }
            }
          >
            Insufficient Data State
          </button>
        </div>
      </div>

      {insufficientDataMode ? (
        <div className="flex flex-col gap-5">
          <EmptyStatePanel
            title="Insufficient data for proficiency trends (2 / 10 items completed)"
            description="Rhetora requires at least 10 answered questions across 2 chapters before rendering accuracy trajectories or internal level estimates—ensuring early attempts are never misrepresented as 0%."
            actionLabel="Continue Guided Practice"
            onAction={() => onNavigate('page-03')}
            tokens={tokens}
          />
        </div>
      ) : (
        <>
          {/* 4 Decision Metrics */}
          <div className={`grid gap-4 ${isMobile ? 'grid-cols-2' : 'grid-cols-4'}`}>
            {[
              { label: 'Recent Accuracy', val: '78%', note: '+6% over last 14 days' },
              { label: 'Stage I Lessons', val: '10 / 32', note: '31% completed' },
              { label: 'Retention Health', val: '2 due', note: '4 skills in 1–30d schedule' },
              { label: 'Practice Indicator', val: 'B2+ / ~6.5', note: 'Internal estimate only' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border p-4"
                style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              >
                <p className="text-xs" style={{ color: tokens.inkMuted }}>
                  {kpi.label}
                </p>
                <p className="font-mono-num text-xl font-semibold mt-1" style={{ color: tokens.ink }}>
                  {kpi.val}
                </p>
                <p className="text-[11px] mt-0.5" style={{ color: tokens.inkSecondary }}>
                  {kpi.note}
                </p>
              </div>
            ))}
          </div>

          <div className={`grid gap-5 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
            {/* Meaningful SVG Accuracy Trend Chart */}
            <div
              className={`${isMobile ? '' : 'col-span-7'} rounded-xl border p-5 flex flex-col gap-4`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <div>
                <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
                  Accuracy Trend Across Last 6 Sessions
                </h3>
                <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
                  Answers: &ldquo;Is my comprehension stabilizing across harder chapters?&rdquo;
                </p>
              </div>

              <svg
                viewBox="0 0 420 140"
                className="w-full h-36"
                role="img"
                aria-label="Accuracy trend line chart from 64% to 82% over 6 sessions"
              >
                {[30, 70, 110].map((y) => (
                  <line
                    key={y}
                    x1="28"
                    y1={y}
                    x2="404"
                    y2={y}
                    stroke={tokens.border}
                    strokeDasharray="3 3"
                  />
                ))}
                <polyline
                  fill="none"
                  stroke={tokens.accent}
                  strokeWidth="2.5"
                  points="40,98 110,88 180,92 250,68 320,54 390,42"
                />
                {[
                  { x: 40, y: 98, lbl: '64%' },
                  { x: 110, y: 88, lbl: '69%' },
                  { x: 180, y: 92, lbl: '67%' },
                  { x: 250, y: 68, lbl: '76%' },
                  { x: 320, y: 54, lbl: '80%' },
                  { x: 390, y: 42, lbl: '82%' },
                ].map((pt) => (
                  <g key={pt.x}>
                    <circle cx={pt.x} cy={pt.y} r="4" fill={tokens.accent} />
                    <text
                      x={pt.x}
                      y={pt.y - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fill={tokens.inkSecondary}
                    >
                      {pt.lbl}
                    </text>
                  </g>
                ))}
              </svg>

              <div className="flex items-center justify-between text-xs pt-2 border-t" style={{ borderColor: tokens.border }}>
                <span style={{ color: tokens.inkSecondary }}>
                  Next decision: advance Ch. 02 to Mixed Drills
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('page-03')}
                  className="font-semibold hover:underline"
                  style={{ color: tokens.accent }}
                >
                  Open Mixed Drills →
                </button>
              </div>
            </div>

            {/* 5-State Honest Skill Mastery Matrix */}
            <div
              className={`${isMobile ? '' : 'col-span-5'} rounded-xl border p-5 flex flex-col gap-3`}
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
            >
              <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
                5-State Skill Mastery
              </h3>
              <div className="divide-y" style={{ borderColor: tokens.border }}>
                {skillRows.map((row) => {
                  const tone =
                    row.state.status === 'mastered'
                      ? 'success'
                      : row.state.status === 'completed'
                        ? 'accent'
                        : row.state.status === 'in_progress'
                          ? 'warning'
                          : 'muted';
                  return (
                    <div
                      key={row.name}
                      className="py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium truncate" style={{ color: tokens.ink }}>
                          {row.name}
                        </p>
                        <p className="font-mono-num text-[11px]" style={{ color: tokens.inkMuted }}>
                          {row.state.displayMetric}
                        </p>
                      </div>
                      <StatusIndicator tone={tone} label={row.state.label} tokens={tokens} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Error Patterns -> Direct Next Action */}
          <section
            className="rounded-xl border p-5 flex flex-col gap-3"
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <h3 className="font-display text-lg font-semibold" style={{ color: tokens.ink }}>
              Frequent Error Patterns &amp; Next Actions
            </h3>
            <div className="divide-y text-xs" style={{ borderColor: tokens.border }}>
              {[
                {
                  err: 'Confusing NOT GIVEN with FALSE (Ch. 08)',
                  count: '4×',
                  action: 'Practice Ch. 08 Guided TFNG',
                  dest: 'page-03' as PageId,
                },
                {
                  err: 'Selecting narrow sentence detail over central claim (Ch. 02)',
                  count: '3×',
                  action: 'Inspect Paragraph Roles in Studio',
                  dest: 'page-05' as PageId,
                },
              ].map((row) => (
                <div
                  key={row.err}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium text-sm" style={{ color: tokens.ink }}>
                      {row.err}
                    </p>
                    <p className="font-mono-num mt-0.5" style={{ color: tokens.error }}>
                      Observed {row.count} in recent sessions
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(row.dest)}
                    className="font-semibold hover:underline whitespace-nowrap"
                    style={{ color: tokens.accent }}
                  >
                    {row.action} →
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* PAGE 09 — PREFERENCES (SECONDARY LEARNER UTILITY)                          */
/* -------------------------------------------------------------------------- */
export function Page09PreferencesProto({
  theme,
  onSetTheme,
  streakEnabled,
  onToggleStreak,
}: {
  theme: PrototypeTheme;
  onSetTheme: (t: PrototypeTheme) => void;
  streakEnabled: boolean;
  onToggleStreak: () => void;
}) {
  const tokens = useThemeVars(theme);
  const [fontScale, setFontScale] = useState<'compact' | 'editorial' | 'large'>('editorial');
  const [lineSpacing, setLineSpacing] = useState<'standard' | 'relaxed'>('relaxed');
  const [reducedMotion, setReducedMotion] = useState(false);

  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div className="pb-3 border-b" style={{ borderColor: tokens.border }}>
        <MetaLine
          items={['Page 09', 'Secondary Utility', 'Learner Preferences Only']}
          tokens={tokens}
          accentFirst
        />
        <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
          Learner Preferences
        </h2>
        <p className="text-xs mt-1" style={{ color: tokens.inkSecondary }}>
          Personalize reading legibility, visual theme, and optional study cues. Technical API and
          model configuration live outside learner settings.
        </p>
      </div>

      {/* Theme */}
      <section
        className="rounded-xl border p-5 flex flex-col gap-3"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
              Appearance Theme
            </h3>
            <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
              Deliberately tuned warm paper (Light) and deep slate (Dark) surfaces.
            </p>
          </div>
          <div
            className="inline-flex p-0.5 rounded-lg border shrink-0"
            style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
          >
            <button
              type="button"
              onClick={() => onSetTheme('light')}
              className="px-3 py-1.5 rounded-md text-xs font-medium"
              style={
                theme === 'light'
                  ? { backgroundColor: tokens.surface, color: tokens.ink }
                  : { color: tokens.inkMuted }
              }
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => onSetTheme('dark')}
              className="px-3 py-1.5 rounded-md text-xs font-medium"
              style={
                theme === 'dark'
                  ? { backgroundColor: tokens.surface, color: tokens.ink }
                  : { color: tokens.inkMuted }
              }
            >
              Dark
            </button>
          </div>
        </div>
      </section>

      {/* Reading Typography & Live Preview */}
      <section
        className="rounded-xl border p-5 flex flex-col gap-4"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
              Reading Passage Typography
            </h3>
            <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
              Applies to Lesson Workspace, Reading Studio, and Test Center.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex p-0.5 rounded-lg border"
              style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            >
              {(['compact', 'editorial', 'large'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setFontScale(sz)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium capitalize"
                  style={
                    fontScale === sz
                      ? { backgroundColor: tokens.surface, color: tokens.ink }
                      : { color: tokens.inkMuted }
                  }
                >
                  {sz}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setLineSpacing((s) => (s === 'standard' ? 'relaxed' : 'standard'))
              }
              className="px-2.5 py-1.5 rounded-lg border text-xs font-medium"
              style={{ borderColor: tokens.border, color: tokens.inkSecondary }}
            >
              Line height: {lineSpacing === 'relaxed' ? '1.80' : '1.65'}
            </button>
          </div>
        </div>

        <div
          className="rounded-lg border p-4 passage-prose"
          style={{
            backgroundColor: tokens.canvas,
            borderColor: tokens.border,
            color: tokens.ink,
            fontSize: fontScale === 'compact' ? '14.5px' : fontScale === 'large' ? '18px' : '16px',
            lineHeight: lineSpacing === 'relaxed' ? 1.8 : 1.65,
          }}
        >
          Instead of photosynthesis, deep-sea vent ecosystems rely on chemosynthesis to convert
          dissolved carbon dioxide into organic sugars.
        </div>
      </section>

      {/* Accessibility & Optional Streak */}
      <section
        className="rounded-xl border p-5 divide-y"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="pb-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
              Reduced Motion
            </h3>
            <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
              Minimizes UI transitions and respects system reduced-motion settings.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reducedMotion}
            onClick={() => setReducedMotion((v) => !v)}
            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold min-w-[72px]"
            style={
              reducedMotion
                ? { backgroundColor: tokens.accentSoft, borderColor: tokens.accent, color: tokens.accent }
                : { borderColor: tokens.border, color: tokens.inkMuted }
            }
          >
            {reducedMotion ? 'On' : 'Off'}
          </button>
        </div>

        <div className="pt-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
              Optional Study Streak Indicator
            </h3>
            <p className="text-xs mt-0.5" style={{ color: tokens.inkSecondary }}>
              Show or hide your daily streak in the sidebar—no hearts or missed-day penalties.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={streakEnabled}
            onClick={onToggleStreak}
            className="px-3.5 py-1.5 rounded-lg border text-xs font-semibold min-w-[72px]"
            style={
              streakEnabled
                ? { backgroundColor: tokens.accentSoft, borderColor: tokens.accent, color: tokens.accent }
                : { borderColor: tokens.border, color: tokens.inkMuted }
            }
          >
            {streakEnabled ? 'Visible' : 'Hidden'}
          </button>
        </div>
      </section>

      <div
        className="rounded-xl border p-4 flex items-start gap-3 text-xs"
        style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
      >
        <SlidersHorizontal className="w-4 h-4 shrink-0 mt-0.5" style={{ color: tokens.inkMuted }} />
        <p style={{ color: tokens.inkSecondary }}>
          <strong style={{ color: tokens.ink }}>Boundary Note:</strong> AI Question Generator, AI
          Gateway / Failover model routing, Embedding 2 configuration, and Intelligence Lab tools
          are intentionally excluded from Learner Preferences and kept in the internal administrator
          workspace.
        </p>
      </div>
    </div>
  );
}
