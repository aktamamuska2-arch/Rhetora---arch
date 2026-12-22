'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Clock,
  Compass,
  FlaskConical,
  GraduationCap,
  Home,
  Menu,
  Moon,
  Settings,
  Sparkles,
  Sun,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { useRhetora } from './AppContext';

const PRIMARY_NAV = [
  { href: '/', label: 'Beranda', shortLabel: 'Beranda', icon: Home },
  { href: '/matriculation', label: 'Matrikulasi', shortLabel: 'Matrik', icon: GraduationCap },
  { href: '/path', label: 'Jalur Belajar', shortLabel: 'Jalur', icon: Compass },
  { href: '/practice', label: 'Latihan', shortLabel: 'Latihan', icon: Target },
  { href: '/test', label: 'Tes Waktu', shortLabel: 'Tes', icon: Clock },
];

const SECONDARY_NAV = [
  { href: '/generator', label: 'Buat Soal AI', icon: Sparkles },
  { href: '/analytics', label: 'Analitik', icon: BarChart3 },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
];

function computeReaderLevel(totalXp: number): {
  level: number;
  title: string;
  currentXp: number;
  targetXp: number;
  percent: number;
} {
  const tiers = [
    { min: 0, max: 100, title: 'Reader' },
    { min: 100, max: 250, title: 'Skimmer' },
    { min: 250, max: 500, title: 'Analyst' },
    { min: 500, max: 900, title: 'Strategist' },
    { min: 900, max: 1500, title: 'Scholar' },
  ];
  const idx = tiers.findIndex((t) => totalXp < t.max);
  if (idx === -1) {
    return { level: 5, title: 'Scholar', currentXp: totalXp, targetXp: 1500, percent: 100 };
  }
  const tier = tiers[idx];
  const span = tier.max - tier.min;
  const into = Math.max(0, totalXp - tier.min);
  return {
    level: idx + 1,
    title: tier.title,
    currentXp: into,
    targetXp: span,
    percent: Math.min(100, Math.round((into / span) * 100)),
  };
}

export function AppShell({
  children,
  focusMode = false,
}: {
  children: React.ReactNode;
  focusMode?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { summary, preferences, updatePreferences } = useRhetora();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingNav, setPendingNav] = useState<{ href: string; fromPathname: string } | null>(null);
  const pendingHref = pendingNav && pendingNav.fromPathname === pathname ? pendingNav.href : null;

  if (focusMode) {
    return (
      <div className="min-h-screen rhetora-ambient-bg text-[var(--ink)]">
        {children}
      </div>
    );
  }

  const toggleTheme = () => {
    void updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' });
  };

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const handleNavStart = (href: string, onNavigate?: () => void) => {
    const cleanTarget = href.split('?')[0];
    if (cleanTarget !== pathname) {
      setPendingNav({ href, fromPathname: pathname });
    }
    onNavigate?.();
  };

  const levelInfo = computeReaderLevel(summary.totalXp);

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-1.5">
      {[...PRIMARY_NAV, ...SECONDARY_NAV].map((item) => {
        const active = isActive(item.href);
        const pending = pendingHref === item.href && !active;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            onMouseEnter={() => router.prefetch(item.href)}
            onFocus={() => router.prefetch(item.href)}
            onClick={() => handleNavStart(item.href, onNavigate)}
            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
              active
                ? 'rhetora-btn-gradient text-white font-semibold'
                : pending
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </span>
            {active && <Sparkles className="w-3.5 h-3.5 opacity-90 shrink-0" aria-hidden="true" />}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen rhetora-ambient-bg text-[var(--ink)] lg:flex">
      {pendingHref && (
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 z-50 h-0.5 bg-[var(--accent-soft)] overflow-hidden"
        >
          <div className="h-full w-1/2 rhetora-btn-gradient animate-pulse" />
        </div>
      )}

      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--surface)]/95 backdrop-blur-md border-r border-[var(--border)] px-5 py-6 justify-between">
        <div className="flex flex-col gap-7">
          <div className="flex items-center justify-between px-1.5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-5 rounded-full rhetora-btn-gradient shrink-0"
              />
              <span>Rhetora</span>
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={preferences.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="p-2 rounded-xl text-[var(--ink-muted)] hover:text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          {renderNavLinks()}
        </div>

        {/* Dynamic Reader Level & Lab Card */}
        <div className="rhetora-level-card border rounded-2xl p-4 flex flex-col gap-3">
          <div>
            <p className="font-display text-sm font-bold text-[var(--accent)]">
              Lv. {levelInfo.level} · {levelInfo.title}
            </p>
            <p className="font-mono-num text-[11px] text-[var(--ink-secondary)] mt-0.5">
              {levelInfo.currentXp} / {levelInfo.targetXp} XP
            </p>
            <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden mt-2">
              <div
                className="h-full rounded-full rhetora-btn-gradient transition-[width] duration-300"
                style={{ width: `${Math.max(4, levelInfo.percent)}%` }}
              />
            </div>
            <p className="text-[11px] text-[var(--ink-muted)] mt-1.5 font-mono-num">
              {summary.totalXp} XP{summary.streakEnabled ? ` · ${summary.streakDays} hr streak` : ''}
            </p>
          </div>

          <Link
            href="/lab"
            className={`pt-2.5 border-t border-[var(--border)] flex items-center gap-2 text-xs font-medium whitespace-nowrap transition-colors ${
              isActive('/lab')
                ? 'text-[var(--accent)] font-semibold'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 text-[var(--writing)] shrink-0" aria-hidden="true" />
            <span>Intelligence Lab</span>
          </Link>
        </div>
      </aside>

      {/* Mobile Compact Header (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[var(--surface)]/92 backdrop-blur-md border-b border-[var(--border)] px-4 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap"
        >
          <span aria-hidden="true" className="w-2 h-4 rounded-full rhetora-btn-gradient shrink-0" />
          <span>Rhetora</span>
        </Link>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-[var(--accent)] whitespace-nowrap px-2.5 py-1 rounded-lg bg-[var(--accent-soft)]">
            <Zap className="w-3 h-3" aria-hidden="true" />
            {summary.totalXp} XP
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={preferences.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="p-2 rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
          >
            {preferences.theme === 'dark' ? (
              <Sun className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-label={drawerOpen ? 'Tutup menu' : 'Buka menu'}
            className="p-2 rounded-xl text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
          >
            {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <button
            type="button"
            aria-label="Tutup latar menu"
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-68 max-w-[82vw] h-full bg-[var(--surface)] border-r border-[var(--border)] p-5 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between px-1.5">
                <span className="font-display text-xl font-bold">Rhetora</span>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Tutup navigasi"
                  className="p-2 rounded-xl text-[var(--ink-secondary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderNavLinks(() => setDrawerOpen(false))}
            </div>

            <Link
              href="/lab"
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                isActive('/lab')
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <FlaskConical className="w-4 h-4 text-[var(--writing)] shrink-0" aria-hidden="true" />
              <span>Intelligence Lab</span>
            </Link>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 pt-5 pb-20 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Thumb Nav */}
      <nav
        aria-label="Navigasi cepat"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[var(--surface)]/95 backdrop-blur-md border-t border-[var(--border)] grid grid-cols-5 px-1"
      >
        {PRIMARY_NAV.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              onTouchStart={() => router.prefetch(item.href)}
              onClick={() => handleNavStart(item.href)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                active || pendingHref === item.href
                  ? 'text-[var(--accent)] font-semibold'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
