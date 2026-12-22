'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FileSearch,
  Home,
  Info,
  Lock,
  Menu,
  Moon,
  Repeat,
  Settings,
  Sparkles,
  Sun,
  Target,
  X,
} from 'lucide-react';
import {
  RHETORA_THEMES,
  type PrototypeTheme,
  type PrototypeViewport,
  type ThemeTokenSet,
} from '@/lib/design-reference/helpers';
import { SAMPLE_PASSAGE_VENT, type PageId } from '@/lib/design-reference/spec-data';

export function useThemeVars(theme: PrototypeTheme): ThemeTokenSet {
  return RHETORA_THEMES[theme];
}

export function MetaLine({
  items,
  tokens,
  accentFirst = false,
}: {
  items: string[];
  tokens: ThemeTokenSet;
  accentFirst?: boolean;
}) {
  return (
    <div
      className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
      style={{ color: tokens.inkMuted }}
    >
      {items.map((item, idx) => (
        <React.Fragment key={`${item}-${idx}`}>
          {idx > 0 && <span aria-hidden="true">·</span>}
          <span
            style={
              accentFirst && idx === 0
                ? { color: tokens.accent, fontWeight: 600 }
                : undefined
            }
          >
            {item}
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

export function StatusIndicator({
  tone,
  label,
  tokens,
}: {
  tone: 'accent' | 'success' | 'warning' | 'error' | 'muted';
  label: string;
  tokens: ThemeTokenSet;
}) {
  const map = {
    accent: { color: tokens.accent, bg: tokens.accentSoft, Icon: Sparkles },
    success: { color: tokens.success, bg: tokens.successSoft, Icon: CheckCircle2 },
    warning: { color: tokens.warning, bg: tokens.warningSoft, Icon: Clock },
    error: { color: tokens.error, bg: tokens.errorSoft, Icon: AlertCircle },
    muted: { color: tokens.inkMuted, bg: tokens.surfaceMuted, Icon: Lock },
  }[tone];

  const Icon = map.Icon;

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0"
      style={{ color: map.color, backgroundColor: map.bg }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function ProgressTrack({
  label,
  percent,
  counterText,
  tokens,
}: {
  label: string;
  percent: number;
  counterText: string;
  tokens: ThemeTokenSet;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between gap-3 text-xs">
        <span style={{ color: tokens.inkSecondary }}>{label}</span>
        <span
          className="font-mono-num font-medium shrink-0"
          style={{ color: tokens.ink }}
        >
          {counterText}
        </span>
      </div>
      <div
        className="h-2 rounded-full overflow-hidden"
        style={{ backgroundColor: tokens.surfaceMuted }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{ width: `${clamped}%`, backgroundColor: tokens.accent }}
        />
      </div>
    </div>
  );
}

export function EmptyStatePanel({
  title,
  description,
  actionLabel,
  onAction,
  tokens,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tokens: ThemeTokenSet;
}) {
  return (
    <div
      className="rounded-xl border p-6 flex flex-col items-start gap-3"
      style={{
        backgroundColor: tokens.surfaceMuted,
        borderColor: tokens.border,
      }}
    >
      <div
        className="w-9 h-9 rounded-lg flex items-center justify-center border"
        style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
      >
        <Info className="w-4 h-4" style={{ color: tokens.accent }} aria-hidden="true" />
      </div>
      <div>
        <h3 className="text-sm font-semibold" style={{ color: tokens.ink }}>
          {title}
        </h3>
        <p
          className="text-xs mt-1 leading-relaxed max-w-md"
          style={{ color: tokens.inkSecondary }}
        >
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-opacity hover:opacity-90"
          style={{ backgroundColor: tokens.accent, color: tokens.accentInk }}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ReadingPassageSurface({
  tokens,
  fontSize = 'md',
  onFontSizeChange,
  highlightParagraph,
  showParagraphRoles = false,
  activeAnchor,
  onSelectAnchor,
  highlightedSnippet,
}: {
  tokens: ThemeTokenSet;
  fontSize?: 'sm' | 'md' | 'lg';
  onFontSizeChange?: (size: 'sm' | 'md' | 'lg') => void;
  highlightParagraph?: string | null;
  showParagraphRoles?: boolean;
  activeAnchor?: string;
  onSelectAnchor?: (label: string) => void;
  highlightedSnippet?: string | null;
}) {
  const fontPx = fontSize === 'sm' ? '15px' : fontSize === 'lg' ? '18px' : '16.5px';

  return (
    <article
      className="rounded-xl border p-5 sm:p-7 flex flex-col gap-5"
      style={{
        backgroundColor: tokens.surface,
        borderColor: tokens.border,
      }}
    >
      <header
        className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b"
        style={{ borderColor: tokens.border }}
      >
        <div className="min-w-0">
          <MetaLine items={['Natural Sciences · Biology', 'B2+ · 260 words']} tokens={tokens} />
          <h3
            className="font-display text-xl sm:text-2xl font-semibold mt-1.5 leading-snug text-balance"
            style={{ color: tokens.ink }}
          >
            {SAMPLE_PASSAGE_VENT.title}
          </h3>
        </div>

        {onFontSizeChange && (
          <div
            className="inline-flex items-center p-0.5 rounded-lg border shrink-0 self-start"
            style={{ backgroundColor: tokens.surfaceMuted, borderColor: tokens.border }}
            role="group"
            aria-label="Reading text size"
          >
            {(['sm', 'md', 'lg'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onFontSizeChange(sz)}
                aria-pressed={fontSize === sz}
                className="px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors"
                style={
                  fontSize === sz
                    ? { backgroundColor: tokens.surface, color: tokens.ink }
                    : { color: tokens.inkMuted }
                }
              >
                {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Paragraph Quick Jump Anchors */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs font-medium" style={{ color: tokens.inkMuted }}>
          Paragraphs:
        </span>
        {SAMPLE_PASSAGE_VENT.paragraphs.map((p) => {
          const isCurrent = activeAnchor === p.label || highlightParagraph === p.label;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectAnchor?.(p.label)}
              className="px-2.5 py-1 rounded-md border text-xs font-mono-num font-medium transition-colors"
              style={
                isCurrent
                  ? {
                      borderColor: tokens.accent,
                      backgroundColor: tokens.accentSoft,
                      color: tokens.accent,
                    }
                  : {
                      borderColor: tokens.border,
                      backgroundColor: 'transparent',
                      color: tokens.inkSecondary,
                    }
              }
            >
              [{p.label}]
            </button>
          );
        })}
      </div>

      {/* Editorial Reading Text */}
      <div className="flex flex-col gap-5 max-w-[65ch]">
        {SAMPLE_PASSAGE_VENT.paragraphs.map((p) => {
          const isHighlighted = highlightParagraph === p.label;
          return (
            <div
              key={p.label}
              className="rounded-lg transition-colors"
              style={
                isHighlighted
                  ? {
                      backgroundColor: tokens.accentSoft,
                      padding: '12px 14px',
                      border: `1px solid ${tokens.accent}`,
                    }
                  : undefined
              }
            >
              {showParagraphRoles && (
                <p
                  className="text-xs font-semibold mb-1.5"
                  style={{ color: tokens.accent }}
                >
                  Paragraph {p.label} · {p.role}
                </p>
              )}
              <p
                className="passage-prose"
                style={{
                  fontSize: fontPx,
                  color: tokens.ink,
                }}
              >
                <span
                  className="font-mono-num text-xs font-semibold mr-2.5 select-none"
                  style={{ color: tokens.accent }}
                >
                  {p.label}
                </span>
                {highlightedSnippet && p.text.includes(highlightedSnippet) ? (
                  <>
                    {p.text.split(highlightedSnippet)[0]}
                    <mark
                      className="rounded px-1 py-0.5"
                      style={{
                        backgroundColor: tokens.secondarySoft,
                        color: tokens.ink,
                      }}
                    >
                      {highlightedSnippet}
                    </mark>
                    {p.text.split(highlightedSnippet)[1]}
                  </>
                ) : (
                  p.text
                )}
              </p>
            </div>
          );
        })}
      </div>
    </article>
  );
}

interface NavDestination {
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'primary' | 'secondary';
}

const SHELL_DESTINATIONS: NavDestination[] = [
  { id: 'page-01', label: 'Home', icon: Home, group: 'primary' },
  { id: 'page-02', label: 'Learning Path', icon: Compass, group: 'primary' },
  { id: 'page-04', label: 'Practice Hub', icon: Repeat, group: 'primary' },
  { id: 'page-05', label: 'Reading Studio', icon: BookOpen, group: 'primary' },
  { id: 'page-07', label: 'Test Center', icon: Clock, group: 'primary' },
  { id: 'page-06', label: 'Question Bank', icon: FileSearch, group: 'secondary' },
  { id: 'page-08', label: 'Analytics', icon: BarChart3, group: 'secondary' },
  { id: 'page-09', label: 'Preferences', icon: Settings, group: 'secondary' },
];

export function PrototypeAppFrame({
  activePageId,
  onNavigate,
  theme,
  onToggleTheme,
  viewport,
  focusMode = false,
  streakEnabled = true,
  children,
}: {
  activePageId: PageId;
  onNavigate: (pageId: PageId) => void;
  theme: PrototypeTheme;
  onToggleTheme: () => void;
  viewport: PrototypeViewport;
  focusMode?: boolean;
  streakEnabled?: boolean;
  children: React.ReactNode;
}) {
  const tokens = useThemeVars(theme);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const primaryNav = SHELL_DESTINATIONS.filter((d) => d.group === 'primary');
  const secondaryNav = SHELL_DESTINATIONS.filter((d) => d.group === 'secondary');

  if (viewport === 'mobile') {
    return (
      <div
        className="mx-auto w-full max-w-[390px] rounded-2xl border overflow-hidden shadow-sm flex flex-col"
        style={{
          backgroundColor: tokens.canvas,
          borderColor: tokens.border,
          color: tokens.ink,
          minHeight: '720px',
          maxHeight: '780px',
        }}
      >
        {/* Mobile Top Bar (Compact, single row, < 56px) */}
        <header
          className="h-13 px-4 border-b flex items-center justify-between shrink-0"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <button
            type="button"
            onClick={() => onNavigate('page-01')}
            className="font-display text-lg font-semibold tracking-tight whitespace-nowrap"
            style={{ color: tokens.ink }}
          >
            Rhetora
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle prototype theme"
              className="w-10 h-10 rounded-lg flex items-center justify-center"
              style={{ color: tokens.inkSecondary }}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {!focusMode && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Open secondary navigation menu"
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{ color: tokens.inkSecondary }}
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            )}
          </div>
        </header>

        {/* Secondary Menu Sheet on Mobile */}
        {mobileMenuOpen && !focusMode && (
          <div
            className="border-b px-4 py-3 flex flex-col gap-1"
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            <p className="text-[11px] font-semibold px-2 py-1" style={{ color: tokens.inkMuted }}>
              More Learning Spaces &amp; Preferences
            </p>
            {secondaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = activePageId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left"
                  style={
                    isActive
                      ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                      : { color: tokens.inkSecondary }
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                onNavigate('page-03');
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-left"
              style={
                activePageId === 'page-03'
                  ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                  : { color: tokens.inkSecondary }
              }
            >
              <Target className="w-4 h-4 shrink-0" />
              <span>Active Lesson Workspace</span>
            </button>
          </div>
        )}

        {/* Mobile Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>

        {/* Mobile Bottom Navigation (Max 5 prioritized destinations, <= 15% viewport height) */}
        {!focusMode && (
          <nav
            aria-label="Mobile primary navigation"
            className="border-t px-1.5 py-1.5 grid grid-cols-5 shrink-0"
            style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
          >
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = activePageId === item.id;
              const shortLabel =
                item.label === 'Learning Path'
                  ? 'Path'
                  : item.label === 'Practice Hub'
                    ? 'Practice'
                    : item.label === 'Reading Studio'
                      ? 'Studio'
                      : item.label === 'Test Center'
                        ? 'Test'
                        : 'Home';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium min-h-[44px]"
                  style={{
                    color: isActive ? tokens.accent : tokens.inkMuted,
                    backgroundColor: isActive ? tokens.accentSoft : 'transparent',
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-full px-0.5">{shortLabel}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>
    );
  }

  // Desktop 1440px-proportioned Preview Shell
  return (
    <div
      className="w-full rounded-2xl border overflow-hidden shadow-sm flex"
      style={{
        backgroundColor: tokens.canvas,
        borderColor: tokens.border,
        color: tokens.ink,
        minHeight: '660px',
      }}
    >
      {!focusMode && (
        <aside
          className="w-60 shrink-0 border-r px-4 py-5 flex flex-col justify-between"
          style={{ backgroundColor: tokens.surface, borderColor: tokens.border }}
        >
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => onNavigate('page-01')}
                className="font-display text-xl font-semibold tracking-tight whitespace-nowrap"
                style={{ color: tokens.ink }}
              >
                Rhetora
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle prototype theme"
                className="p-2 rounded-lg transition-colors"
                style={{ color: tokens.inkMuted }}
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex flex-col gap-5">
              <div>
                <p className="px-2.5 mb-1.5 text-xs font-medium" style={{ color: tokens.inkMuted }}>
                  Learning Spaces
                </p>
                <nav aria-label="Desktop primary navigation" className="flex flex-col gap-1">
                  {primaryNav.map((item) => {
                    const Icon = item.icon;
                    const isActive = activePageId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-left"
                        style={
                          isActive
                            ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                            : { color: tokens.inkSecondary }
                        }
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => onNavigate('page-03')}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-left"
                    style={
                      activePageId === 'page-03'
                        ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                        : { color: tokens.inkSecondary }
                    }
                  >
                    <Target className="w-4 h-4 shrink-0" />
                    <span>Lesson Workspace</span>
                  </button>
                </nav>
              </div>

              <div className="border-t pt-4" style={{ borderColor: tokens.border }}>
                <p className="px-2.5 mb-1.5 text-xs font-medium" style={{ color: tokens.inkMuted }}>
                  Library &amp; Insights
                </p>
                <nav aria-label="Desktop secondary navigation" className="flex flex-col gap-1">
                  {secondaryNav
                    .filter((d) => d.id !== 'page-09')
                    .map((item) => {
                      const Icon = item.icon;
                      const isActive = activePageId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigate(item.id)}
                          className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-left"
                          style={
                            isActive
                              ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                              : { color: tokens.inkSecondary }
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                </nav>
              </div>
            </div>
          </div>

          {/* Learner Profile & Preferences Entry (Secondary Utility) */}
          <div className="border-t pt-4 flex flex-col gap-3" style={{ borderColor: tokens.border }}>
            <div className="px-2 flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: tokens.ink }}>
                Alya · Stage I
              </span>
              <span className="font-mono-num" style={{ color: tokens.accent }}>
                {streakEnabled ? '540 XP · 5d' : '540 XP'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('page-09')}
              className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap text-left transition-colors"
              style={
                activePageId === 'page-09'
                  ? { backgroundColor: tokens.accentSoft, color: tokens.accent }
                  : { color: tokens.inkMuted }
              }
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Preferences</span>
            </button>
          </div>
        </aside>
      )}

      <div className="flex-1 min-w-0 p-6 sm:p-8 overflow-y-auto">{children}</div>
    </div>
  );
}
