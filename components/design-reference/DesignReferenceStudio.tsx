'use client';

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Monitor,
  Moon,
  Smartphone,
  Sun,
} from 'lucide-react';
import type {
  PrototypeTheme,
  PrototypeViewport,
} from '@/lib/design-reference/helpers';
import {
  PAGE_SPECS,
  type PageId,
} from '@/lib/design-reference/spec-data';
import {
  MetaLine,
  PrototypeAppFrame,
  useThemeVars,
} from './PrototypePrimitives';
import {
  Page01DashboardProto,
  Page02LearningPathProto,
  Page03LessonWorkspaceProto,
  Page04PracticeHubProto,
} from './PagePrototypesA';
import {
  Page05ReadingStudioProto,
  Page06QuestionBankProto,
  Page07TestCenterProto,
  Page08AnalyticsProto,
  Page09PreferencesProto,
} from './PagePrototypesB';
import { DesignSystemSection } from './DesignSystemSection';

export function DesignReferenceStudio() {
  const [section, setSection] = useState<'pages' | 'system'>('pages');
  const [activePageId, setActivePageId] = useState<PageId>('page-01');
  const [theme, setTheme] = useState<PrototypeTheme>('light');
  const [viewport, setViewport] = useState<PrototypeViewport>('desktop');
  const [streakEnabled, setStreakEnabled] = useState(true);

  const tokens = useThemeVars(theme);
  const activeSpec = PAGE_SPECS.find((p) => p.id === activePageId) ?? PAGE_SPECS[0];

  const renderActivePage = () => {
    switch (activePageId) {
      case 'page-01':
        return (
          <Page01DashboardProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-02':
        return (
          <Page02LearningPathProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-03':
        return (
          <Page03LessonWorkspaceProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-04':
        return (
          <Page04PracticeHubProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-05':
        return (
          <Page05ReadingStudioProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-06':
        return (
          <Page06QuestionBankProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-07':
        return (
          <Page07TestCenterProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-08':
        return (
          <Page08AnalyticsProto
            theme={theme}
            viewport={viewport}
            onNavigate={setActivePageId}
          />
        );
      case 'page-09':
        return (
          <Page09PreferencesProto
            theme={theme}
            onSetTheme={setTheme}
            streakEnabled={streakEnabled}
            onToggleStreak={() => setStreakEnabled((v) => !v)}
          />
        );
    }
  };

  return (
    <div
      className="min-h-screen transition-colors"
      style={{ backgroundColor: tokens.canvas, color: tokens.ink }}
    >
      {/* Top Bar Contract: Brand wordmark — Concise View Switcher — Primary Action */}
      <header
        className="border-b"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3 sm:py-0 sm:h-16 flex flex-wrap items-center justify-between gap-3 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              setSection('pages');
              setActivePageId('page-01');
            }}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight whitespace-nowrap shrink-0"
            style={{ color: tokens.ink }}
          >
            Rhetora Design Reference
          </button>

          <nav
            aria-label="Design exploration sections"
            className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium order-3 sm:order-2 w-full sm:w-auto border-t sm:border-t-0 pt-2 sm:pt-0"
            style={{ borderColor: tokens.border }}
          >
            <button
              type="button"
              onClick={() => setSection('pages')}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors"
              style={{
                borderColor: section === 'pages' ? tokens.accent : 'transparent',
                color: section === 'pages' ? tokens.ink : tokens.inkMuted,
              }}
            >
              01–09 Page Prototypes
            </button>
            <button
              type="button"
              onClick={() => setSection('system')}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors"
              style={{
                borderColor: section === 'system' ? tokens.accent : 'transparent',
                color: section === 'system' ? tokens.ink : tokens.inkMuted,
              }}
            >
              Design System &amp; IA
            </button>
          </nav>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 order-2 sm:order-3"
            style={{ borderColor: tokens.border, color: tokens.inkSecondary }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Existing App</span>
            <span className="sm:hidden">App</span>
          </Link>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-8 py-5 sm:py-8 flex flex-col gap-6">
        {/* Studio Toolbar: Theme + Viewport Switcher + Page Selector */}
        <section
          className="rounded-xl border p-4 sm:p-5 flex flex-col gap-4"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <MetaLine
                items={[
                  'Design Exploration Stage',
                  'Editorial Academic × Modern Learning Tech',
                  'Existing Rhetora Data Unchanged',
                ]}
                tokens={tokens}
                accentFirst
              />
              <h1
                className="font-display text-2xl sm:text-3xl font-semibold mt-1 text-balance"
                style={{ color: tokens.ink }}
              >
                {section === 'pages'
                  ? `${activeSpec.number}. ${activeSpec.title}`
                  : 'Unified Design System & Information Architecture'}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2 max-w-full">
              {/* Theme Switcher */}
              <div
                className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
                role="group"
                aria-label="Preview color theme"
              >
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap"
                  style={
                    theme === 'light'
                      ? { backgroundColor: tokens.surface, color: tokens.ink }
                      : { color: tokens.inkMuted }
                  }
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap"
                  style={
                    theme === 'dark'
                      ? { backgroundColor: tokens.surface, color: tokens.ink }
                      : { color: tokens.inkMuted }
                  }
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>

              {/* Viewport Switcher (Desktop 1440px vs Mobile 390px) */}
              {section === 'pages' && (
                <div
                  className="inline-flex items-center p-0.5 rounded-lg border shrink-0"
                  style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
                  role="group"
                  aria-label="Preview responsive viewport"
                >
                  <button
                    type="button"
                    onClick={() => setViewport('desktop')}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap"
                    style={
                      viewport === 'desktop'
                        ? { backgroundColor: tokens.surface, color: tokens.ink }
                        : { color: tokens.inkMuted }
                    }
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Desktop 1440</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport('mobile')}
                    className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap"
                    style={
                      viewport === 'mobile'
                        ? { backgroundColor: tokens.surface, color: tokens.ink }
                        : { color: tokens.inkMuted }
                    }
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile 390</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 9-Page Selector Bar */}
          {section === 'pages' && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-2 border-t"
              style={{ borderColor: tokens.border }}
              role="tablist"
              aria-label="Select one of the 9 learner pages"
            >
              {PAGE_SPECS.map((spec) => {
                const isSelected = spec.id === activePageId;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActivePageId(spec.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border"
                    style={
                      isSelected
                        ? {
                            backgroundColor: tokens.accentSoft,
                            borderColor: tokens.accent,
                            color: tokens.accent,
                          }
                        : {
                            backgroundColor: 'transparent',
                            borderColor: tokens.border,
                            color: tokens.inkSecondary,
                          }
                    }
                  >
                    {spec.number}. {spec.navLabel}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {section === 'system' ? (
          <DesignSystemSection theme={theme} />
        ) : (
          <div className="flex flex-col gap-8">
            {/* Live Interactive Prototype Frame */}
            <PrototypeAppFrame
              activePageId={activePageId}
              onNavigate={setActivePageId}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              viewport={viewport}
              focusMode={activePageId === 'page-03' || activePageId === 'page-07'}
              streakEnabled={streakEnabled}
            >
              {renderActivePage()}
            </PrototypeAppFrame>

            {/* 6-Part Architectural & Design Reference Spec Sheet for Active Page */}
            <section
              className="rounded-xl border p-6 flex flex-col gap-6"
              style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
              aria-label={`Design specification for ${activeSpec.title}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b" style={{ borderColor: tokens.border }}>
                <div>
                  <MetaLine
                    items={[`Specification · Page ${activeSpec.number}`, activeSpec.routeNote]}
                    tokens={tokens}
                    accentFirst
                  />
                  <h2 className="font-display text-xl font-semibold mt-1" style={{ color: tokens.ink }}>
                    {activeSpec.title} — UX &amp; Architecture Reference
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 text-xs leading-relaxed">
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    1. Primary User Objective
                  </h3>
                  <p style={{ color: tokens.inkSecondary }}>{activeSpec.primaryObjective}</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    2. Desktop Composition (1440px)
                  </h3>
                  <p style={{ color: tokens.inkSecondary }}>{activeSpec.desktopComposition}</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    3. Mobile Composition (390px)
                  </h3>
                  <p style={{ color: tokens.inkSecondary }}>{activeSpec.mobileComposition}</p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    4. Key Interactions
                  </h3>
                  <ul className="list-disc list-inside space-y-1" style={{ color: tokens.inkSecondary }}>
                    {activeSpec.keyInteractions.map((k) => (
                      <li key={k}>{k}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    5. Shared Components
                  </h3>
                  <ul className="list-disc list-inside space-y-1" style={{ color: tokens.inkSecondary }}>
                    {activeSpec.sharedComponents.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-sm" style={{ color: tokens.ink }}>
                    6. Empty / Alternative States &amp; Proposals
                  </h3>
                  <ul className="list-disc list-inside space-y-1" style={{ color: tokens.inkSecondary }}>
                    {activeSpec.alternativeStates.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                    {activeSpec.proposalNotes.map((p) => (
                      <li key={p} style={{ color: tokens.accent }}>
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
