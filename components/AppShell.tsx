'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  Clock,
  Compass,
  Flame,
  FlaskConical,
  Home,
  Menu,
  Moon,
  PenLine,
  Settings,
  Sparkles,
  Sun,
  Target,
  X,
} from 'lucide-react';
import { useRhetora } from './AppContext';

const NAV_ITEMS = [
  { href: '/', label: 'Beranda', icon: Home },
  { href: '/path', label: 'Jalur Belajar', icon: Compass },
  { href: '/practice', label: 'Latihan', icon: Target },
  { href: '/test', label: 'Tes Waktu', icon: Clock },
  { href: '/generator', label: 'Generator AI', icon: Sparkles },
  { href: '/analytics', label: 'Analitik', icon: BarChart3 },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
];

export function AppShell({
  children,
  focusMode = false,
}: {
  children: React.ReactNode;
  focusMode?: boolean;
}) {
  const pathname = usePathname();
  const { summary, preferences, updatePreferences } = useRhetora();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (focusMode) {
    return (
      <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)]">
        {children}
      </div>
    );
  }

  const toggleTheme = () => {
    void updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' });
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
              active
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] lg:flex">
      {/* Desktop Left Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--surface)] border-r border-[var(--border)] px-5 py-6 justify-between">
        <div className="flex flex-col gap-8">
          <div className="flex items-center justify-between px-2">
            <Link
              href="/"
              className="font-display text-2xl font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap"
            >
              Rhetora
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={preferences.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex flex-col gap-6">
            <div>
              <p className="px-3 mb-2 text-xs font-medium text-[var(--ink-muted)]">
                Reading Path
              </p>
              {renderNavLinks()}
            </div>

            <div className="border-t border-[var(--border)] pt-5">
              <p className="px-3 mb-2 text-xs font-medium text-[var(--ink-muted)]">
                Eksperimental · V1.3
              </p>
              <Link
                href="/lab"
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  pathname === '/lab' || pathname.startsWith('/lab/')
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Intelligence Lab</span>
              </Link>
            </div>

            <div className="border-t border-[var(--border)] pt-5 px-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--writing)] mb-1">
                <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Writing Path</span>
              </div>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                16 chapter Task 1 & 2 dijadwalkan untuk fase berikutnya.
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--border)] pt-4 px-2 flex items-center justify-between text-xs text-[var(--ink-secondary)]">
          <div className="flex items-center gap-1.5 font-mono-num font-medium">
            <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span>{summary.totalXp} XP</span>
          </div>
          {summary.streakEnabled && (
            <div className="flex items-center gap-1 font-mono-num text-amber-700 dark:text-amber-400">
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{summary.streakDays} hr</span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-[var(--surface)] border-b border-[var(--border)] px-4 flex items-center justify-between">
        <Link
          href="/"
          className="font-display text-xl font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap"
        >
          Rhetora
        </Link>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-xs font-medium text-[var(--accent)] whitespace-nowrap">
            {summary.totalXp} XP
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={preferences.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            className="p-2 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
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
            className="p-2 rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]"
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
            className="fixed inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] h-full bg-[var(--surface)] border-r border-[var(--border)] p-5 flex flex-col gap-6">
            <div className="flex items-center justify-between px-2">
              <span className="font-display text-xl font-semibold">Rhetora</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup navigasi"
                className="p-2 rounded-lg text-[var(--ink-secondary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavLinks(() => setDrawerOpen(false))}
            <div className="border-t border-[var(--border)] pt-4">
              <Link
                href="/lab"
                onClick={() => setDrawerOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  pathname === '/lab'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Intelligence Lab (V1.1)</span>
              </Link>
            </div>
            <div className="mt-auto border-t border-[var(--border)] pt-4 px-2 text-xs text-[var(--ink-muted)]">
              <span className="font-medium text-[var(--writing)]">Writing Path</span> · Terjadwal pada fase mendatang.
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-9">
          {children}
        </div>
      </main>
    </div>
  );
}
