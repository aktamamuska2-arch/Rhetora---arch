import React, { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { DashboardView } from '@/components/views/DashboardView';
import type { LessonType } from '@/lib/rhetora/types';

// Route-level code splitting keeps initial load fast and navigation instant.
const loadPathView = () => import('@/components/views/PathView');
const loadPracticeView = () => import('@/components/views/PracticeView');
const loadTimedTestView = () => import('@/components/views/TimedTestView');
const loadGeneratorView = () => import('@/components/views/GeneratorView');
const loadAnalyticsView = () => import('@/components/views/AnalyticsView');
const loadSettingsView = () => import('@/components/views/SettingsView');
const loadMatriculationDashboard = () => import('@/components/matriculation/MatriculationDashboard');
const PathView = lazy(() =>
  loadPathView().then((m) => ({ default: m.PathView }))
);
const PracticeView = lazy(() =>
  loadPracticeView().then((m) => ({ default: m.PracticeView }))
);
const TimedTestView = lazy(() =>
  loadTimedTestView().then((m) => ({ default: m.TimedTestView }))
);
const GeneratorView = lazy(() =>
  loadGeneratorView().then((m) => ({ default: m.GeneratorView }))
);
const AnalyticsView = lazy(() =>
  loadAnalyticsView().then((m) => ({ default: m.AnalyticsView }))
);
const SettingsView = lazy(() =>
  loadSettingsView().then((m) => ({ default: m.SettingsView }))
);
const IntelligenceLabView = lazy(() =>
  import('@/components/views/IntelligenceLabView').then((m) => ({
    default: m.IntelligenceLabView,
  }))
);
const LessonPlayerView = lazy(() =>
  import('@/components/views/LessonPlayerView').then((m) => ({ default: m.LessonPlayerView }))
);
const MatriculationDashboard = lazy(() =>
  loadMatriculationDashboard().then((m) => ({
    default: m.MatriculationDashboard,
  }))
);
const MatriculationSessionView = lazy(() =>
  import('@/components/matriculation/MatriculationSessionView').then((m) => ({
    default: m.MatriculationSessionView,
  }))
);
const DesignReferenceStudio = lazy(() =>
  import('@/components/design-reference/DesignReferenceStudio').then((m) => ({
    default: m.DesignReferenceStudio,
  }))
);

const VALID_LESSON_TYPES = new Set<LessonType>([
  'discover',
  'guided_practice',
  'mixed_drills',
  'mastery_challenge',
]);

function RouteFallback() {
  return (
    <div className="min-h-[45vh] flex items-center justify-center px-6">
      <div className="flex items-center gap-3 text-sm text-[var(--ink-muted)]">
        <span
          className="w-4 h-4 rounded-full border-2 border-[var(--accent)]/30 border-t-[var(--accent)] animate-spin"
          aria-hidden="true"
        />
        <span>Memuat halaman...</span>
      </div>
    </div>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function IdleRoutePrefetcher() {
  useEffect(() => {
    const warm = () => {
      void loadPathView();
      void loadPracticeView();
      void loadTimedTestView();
      void loadGeneratorView();
      void loadAnalyticsView();
      void loadSettingsView();
      void loadMatriculationDashboard();
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 900);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}

function PracticeRoute() {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode');
  const passageId = searchParams.get('passageId') ?? undefined;
  const initialTab =
    mode === 'extensive' ? 'extensive' : mode === 'bank' ? 'bank' : 'hub';
  return (
    <AppShell>
      <PracticeView initialTab={initialTab} initialPassageId={passageId} />
    </AppShell>
  );
}

function LessonRoute() {
  const { chapterId = '', lessonType = '' } = useParams<{
    chapterId: string;
    lessonType: string;
  }>();
  const [searchParams] = useSearchParams();
  const resolvedType: LessonType = VALID_LESSON_TYPES.has(lessonType as LessonType)
    ? (lessonType as LessonType)
    : 'guided_practice';

  return (
    <LessonPlayerView
      chapterId={chapterId}
      lessonType={resolvedType}
      preferredGroupId={searchParams.get('groupId') ?? undefined}
      preferredPassageId={searchParams.get('passageId') ?? undefined}
    />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <IdleRoutePrefetcher />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route
            path="/"
            element={
              <AppShell>
                <DashboardView />
              </AppShell>
            }
          />
          <Route
            path="/path"
            element={
              <AppShell>
                <PathView />
              </AppShell>
            }
          />
          <Route path="/practice" element={<PracticeRoute />} />
          <Route
            path="/test"
            element={
              <AppShell>
                <TimedTestView />
              </AppShell>
            }
          />
          <Route
            path="/generator"
            element={
              <AppShell>
                <GeneratorView />
              </AppShell>
            }
          />
          <Route
            path="/analytics"
            element={
              <AppShell>
                <AnalyticsView />
              </AppShell>
            }
          />
          <Route
            path="/settings"
            element={
              <AppShell>
                <SettingsView />
              </AppShell>
            }
          />
          <Route
            path="/lab"
            element={
              <AppShell>
                <IntelligenceLabView />
              </AppShell>
            }
          />
          <Route
            path="/matriculation"
            element={
              <AppShell>
                <MatriculationDashboard />
              </AppShell>
            }
          />
          <Route
            path="/matriculation/session"
            element={
              <AppShell focusMode>
                <main className="min-h-screen w-full px-4 sm:px-6 py-4 sm:py-8">
                  <MatriculationSessionView />
                </main>
              </AppShell>
            }
          />
          <Route path="/lesson/:chapterId/:lessonType" element={<LessonRoute />} />
          <Route path="/design-reference" element={<DesignReferenceStudio />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
