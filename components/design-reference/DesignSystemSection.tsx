'use client';

import React from 'react';
import {
  RHETORA_THEMES,
  type PrototypeTheme,
} from '@/lib/design-reference/helpers';
import {
  INTERNAL_WORKSPACES_BOUNDARY,
  REUSE_MATRIX,
  USER_JOURNEYS,
} from '@/lib/design-reference/spec-data';
import {
  MetaLine,
  ProgressTrack,
  StatusIndicator,
  useThemeVars,
} from './PrototypePrimitives';

export function DesignSystemSection({ theme }: { theme: PrototypeTheme }) {
  const tokens = useThemeVars(theme);

  const tokenPairs = [
    { name: 'Canvas', key: 'canvas' as const, role: '60% primary reading canvas' },
    { name: 'Surface', key: 'surface' as const, role: 'Elevated editorial container' },
    { name: 'Surface Muted', key: 'surfaceMuted' as const, role: 'Recessed secondary panel' },
    { name: 'Border', key: 'border' as const, role: '1px hairline separation' },
    { name: 'Ink Primary', key: 'ink' as const, role: 'Headings & reading prose' },
    { name: 'Primary Accent', key: 'accent' as const, role: '10% focus CTAs & active nav' },
    { name: 'Secondary Accent', key: 'secondaryAccent' as const, role: 'Muted moss for highlights' },
  ];

  return (
    <div className="flex flex-col gap-10">
      {/* 1. Dual-Theme Color Architecture */}
      <section className="flex flex-col gap-4">
        <div>
          <MetaLine items={['01 · Color System', '60-30-10 Budget']} tokens={tokens} accentFirst />
          <h2 className="font-display text-2xl font-semibold mt-1" style={{ color: tokens.ink }}>
            Deliberate Light &amp; Dark Themes
          </h2>
          <p className="text-sm mt-1 max-w-2xl leading-relaxed" style={{ color: tokens.inkSecondary }}>
            Light mode uses warm editorial alabaster paper with deep botanical emerald; dark mode
            uses deep charcoal slate with high-contrast seafoam teal—designed independently rather
            than mechanically inverted.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {(['light', 'dark'] as const).map((tKey) => {
            const set = RHETORA_THEMES[tKey];
            return (
              <div
                key={tKey}
                className="rounded-xl border p-5 flex flex-col gap-4"
                style={{ backgroundColor: set.surface, borderColor: set.border, color: set.ink }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold">{set.name}</h3>
                  <span className="font-mono-num text-xs" style={{ color: set.inkMuted }}>
                    WCAG 2.2 AA
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {tokenPairs.map((pair) => (
                    <div
                      key={pair.key}
                      className="rounded-lg border p-2.5 flex items-center gap-3"
                      style={{ borderColor: set.border, backgroundColor: set.canvas }}
                    >
                      <span
                        className="w-7 h-7 rounded-md border shrink-0"
                        style={{ backgroundColor: set[pair.key], borderColor: set.border }}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{pair.name}</p>
                        <p className="font-mono-num text-[11px]" style={{ color: set.inkMuted }}>
                          {set[pair.key]}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. Typography Scale & Component Specimens */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className="lg:col-span-7 rounded-xl border p-6 flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <MetaLine items={['02 · Typography Scale', '2 + 1 Font Pairing']} tokens={tokens} accentFirst />
          <div className="divide-y" style={{ borderColor: tokens.border }}>
            {[
              {
                role: 'Page Title · Fraunces 30px SemiBold',
                sample: 'Read sharply. Write with purpose.',
                cls: 'font-display text-2xl sm:text-3xl font-semibold',
              },
              {
                role: 'Section Heading · Fraunces 20px SemiBold',
                sample: 'Stage I — Precision & Comprehension',
                cls: 'font-display text-xl font-semibold',
              },
              {
                role: 'Academic Passage · Fraunces 16.5px (1.75 LH · 65ch)',
                sample:
                  'Instead of photosynthesis, deep-sea vent ecosystems run on chemosynthesis.',
                cls: 'passage-prose text-base',
              },
              {
                role: 'UI Body · Plus Jakarta Sans 14px Regular',
                sample:
                  'Question Groups preserve deterministic sequence without random shuffling.',
                cls: 'text-sm',
              },
              {
                role: 'Metrics & Intervals · IBM Plex Mono Tabular',
                sample: 'Ch. 08 · 1d · 3d · 7d · 14d · 30d · 14/16',
                cls: 'font-mono-num text-xs font-medium',
              },
            ].map((row) => (
              <div key={row.role} className="py-3 first:pt-0 last:pb-0 flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: tokens.inkMuted }}>
                  {row.role}
                </span>
                <p className={row.cls} style={{ color: tokens.ink }}>
                  {row.sample}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div
          className="lg:col-span-5 rounded-xl border p-6 flex flex-col gap-5"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <MetaLine items={['03 · Core Specimens', 'Zero-Pill Discipline']} tokens={tokens} accentFirst />

          <div className="flex flex-wrap gap-2.5">
            <span
              className="px-4 py-2 rounded-lg text-xs font-semibold"
              style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
            >
              Primary Action
            </span>
            <span
              className="px-4 py-2 rounded-lg border text-xs font-medium"
              style={{ borderColor: tokens.border, color: tokens.ink }}
            >
              Secondary Action
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <StatusIndicator tone="success" label="Mastered" tokens={tokens} />
            <StatusIndicator tone="warning" label="Due Today" tokens={tokens} />
            <StatusIndicator tone="error" label="Needs Review" tokens={tokens} />
            <StatusIndicator tone="muted" label="Not Started" tokens={tokens} />
          </div>

          <ProgressTrack
            label="Synchronized Progress Bar & Counter"
            percent={75}
            counterText="3 / 4"
            tokens={tokens}
          />

          <div className="pt-2 border-t" style={{ borderColor: tokens.border }}>
            <p className="text-xs font-medium mb-1" style={{ color: tokens.ink }}>
              Unboxed Inline Metadata
            </p>
            <MetaLine
              items={['Natural Sciences', 'B2+', 'Group 01', '7 min']}
              tokens={tokens}
              accentFirst
            />
          </div>
        </div>
      </section>

      {/* 3. Component Reuse Matrix & Cross-Page Journeys */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className="lg:col-span-7 rounded-xl border p-6 flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <MetaLine items={['04 · Component Reuse Strategy']} tokens={tokens} accentFirst />
          <h3 className="font-display text-xl font-semibold" style={{ color: tokens.ink }}>
            Shared System Primitives Across All 9 Pages
          </h3>
          <div className="divide-y text-xs" style={{ borderColor: tokens.border }}>
            {REUSE_MATRIX.map((row) => (
              <div key={row.component} className="py-3 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    {row.component}
                  </span>
                  <span className="font-mono-num" style={{ color: tokens.accent }}>
                    {row.usedIn}
                  </span>
                </div>
                <p style={{ color: tokens.inkSecondary }}>{row.role}</p>
              </div>
            ))}
          </div>
        </div>

        <div
          className="lg:col-span-5 rounded-xl border p-6 flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <MetaLine items={['05 · Key User Journeys']} tokens={tokens} accentFirst />
          <h3 className="font-display text-xl font-semibold" style={{ color: tokens.ink }}>
            End-to-End Learner Flows
          </h3>
          <div className="flex flex-col gap-4">
            {USER_JOURNEYS.map((j) => (
              <div
                key={j.title}
                className="rounded-lg border p-3.5 flex flex-col gap-2"
                style={{ backgroundColor: tokens.canvas, borderColor: tokens.border }}
              >
                <p className="text-xs font-semibold" style={{ color: tokens.ink }}>
                  {j.title}
                </p>
                <ol
                  className="list-decimal list-inside text-xs space-y-1"
                  style={{ color: tokens.inkSecondary }}
                >
                  {j.steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Internal Workspace Isolation & Future Roadmap Integrity */}
      <section
        className="rounded-xl border p-6 flex flex-col gap-4"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <MetaLine
          items={['06 · Navigation Governance', 'Cognitive Load Protection']}
          tokens={tokens}
          accentFirst
        />
        <h3 className="font-display text-xl font-semibold" style={{ color: tokens.ink }}>
          Separation of Internal Technical Tools &amp; Future Writing Path
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {INTERNAL_WORKSPACES_BOUNDARY.map((item) => (
            <div
              key={item.name}
              className="rounded-lg border p-4 flex flex-col gap-1.5"
              style={{ backgroundColor: tokens.canvas, borderColor: tokens.border }}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold" style={{ color: tokens.ink }}>
                  {item.name}
                </p>
                <span className="font-mono-num text-[11px]" style={{ color: tokens.inkMuted }}>
                  {item.currentRoute}
                </span>
              </div>
              <p className="text-xs" style={{ color: tokens.inkSecondary }}>
                {item.placement}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
