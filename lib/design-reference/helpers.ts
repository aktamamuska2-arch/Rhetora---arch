export type PrototypeTheme = 'light' | 'dark';
export type PrototypeViewport = 'desktop' | 'mobile';
export type LessonWorkspaceMode =
  | 'discover'
  | 'guided_practice'
  | 'mixed_drills'
  | 'mastery_challenge';

export type SkillDisplayStatus =
  | 'insufficient_data'
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'mastered';

export type TestCenterPhase = 'preparation' | 'active' | 'confirm' | 'results';

export interface ThemeTokenSet {
  name: string;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  secondaryAccent: string;
  secondarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  error: string;
  errorSoft: string;
}

export const RHETORA_THEMES: Record<PrototypeTheme, ThemeTokenSet> = {
  light: {
    name: 'Editorial Paper (Light)',
    canvas: '#F7F6F2',
    surface: '#FFFFFF',
    surfaceMuted: '#EFECE6',
    border: '#E2DFD7',
    ink: '#141918',
    inkSecondary: '#47524F',
    inkMuted: '#67736E',
    accent: '#0E6B5C',
    accentHover: '#0A5347',
    accentSoft: '#E7F3F0',
    accentInk: '#FFFFFF',
    secondaryAccent: '#4E6B1E',
    secondarySoft: '#EEF4E2',
    success: '#166534',
    successSoft: '#EAF6EE',
    warning: '#9A4A07',
    warningSoft: '#FDF3E7',
    error: '#9F1D1D',
    errorSoft: '#FDECEC',
  },
  dark: {
    name: 'Scholarly Slate (Dark)',
    canvas: '#0D1114',
    surface: '#141A1F',
    surfaceMuted: '#1B232A',
    border: '#27323C',
    ink: '#EFF2F0',
    inkSecondary: '#C2CBC7',
    inkMuted: '#8B9893',
    accent: '#2EC4AC',
    accentHover: '#22A893',
    accentSoft: '#122C28',
    accentInk: '#091412',
    secondaryAccent: '#A5C965',
    secondarySoft: '#1E2816',
    success: '#4ADE80',
    successSoft: '#12291C',
    warning: '#FBBF24',
    warningSoft: '#2B2110',
    error: '#F87171',
    errorSoft: '#2E1618',
  },
};

export function getThemeTokens(theme: PrototypeTheme): ThemeTokenSet {
  return RHETORA_THEMES[theme];
}

export interface ProgressSyncResult {
  currentStep: number;
  totalSteps: number;
  percent: number;
  counterLabel: string;
}

/**
 * Guarantees that numeric question counters and visual progress bars
 * always agree mathematically without drift or off-by-one mismatches.
 */
export function computeProgressSync(
  zeroBasedIndex: number,
  totalSteps: number,
  completedCount = 0
): ProgressSyncResult {
  const safeTotal = Math.max(1, totalSteps);
  const clampedIndex = Math.min(Math.max(0, zeroBasedIndex), safeTotal - 1);
  const currentStep = clampedIndex + 1;
  const effectiveCompleted = Math.min(safeTotal, Math.max(currentStep, completedCount));
  const percent = Math.round((effectiveCompleted / safeTotal) * 100);
  return {
    currentStep,
    totalSteps: safeTotal,
    percent,
    counterLabel: `${currentStep} / ${safeTotal}`,
  };
}

/**
 * Distinguishes insufficient data and not-started states from zero accuracy.
 * Missing data must never be represented as 0% performance.
 */
export function classifySkillDisplayState(input: {
  attemptsCount: number;
  accuracyPercent: number | null;
  completedLessons: number;
  totalLessons: number;
}): {
  status: SkillDisplayStatus;
  label: string;
  displayMetric: string;
} {
  if (input.attemptsCount === 0 && input.completedLessons === 0) {
    return {
      status: 'not_started',
      label: 'Not Started',
      displayMetric: '—',
    };
  }
  if (input.attemptsCount > 0 && input.attemptsCount < 3) {
    return {
      status: 'insufficient_data',
      label: 'Insufficient Data',
      displayMetric: `${input.attemptsCount}/3 minimum items`,
    };
  }
  if (
    input.completedLessons >= input.totalLessons &&
    (input.accuracyPercent ?? 0) >= 85
  ) {
    return {
      status: 'mastered',
      label: 'Mastered',
      displayMetric: `${input.accuracyPercent ?? 0}%`,
    };
  }
  if (input.completedLessons >= input.totalLessons) {
    return {
      status: 'completed',
      label: 'Completed',
      displayMetric: `${input.accuracyPercent ?? 0}%`,
    };
  }
  return {
    status: 'in_progress',
    label: 'In Progress',
    displayMetric:
      input.accuracyPercent !== null ? `${input.accuracyPercent}%` : 'Active',
  };
}

export interface ModeScaffoldingProfile {
  mode: LessonWorkspaceMode;
  title: string;
  pedagogicalRole: string;
  hintsAllowed: boolean;
  strategyBannerVisible: boolean;
  instantFeedback: boolean;
  contextNovelty: 'annotated_intro' | 'chapter_passage' | 'multi_skill_mix' | 'unseen_transfer';
  primaryActionLabel: string;
}

export function getModeScaffoldingConfig(
  mode: LessonWorkspaceMode
): ModeScaffoldingProfile {
  switch (mode) {
    case 'discover':
      return {
        mode: 'discover',
        title: 'Discover',
        pedagogicalRole: 'Pengenalan konsep, contoh beranotasi, dan latihan pengamatan awal.',
        hintsAllowed: true,
        strategyBannerVisible: true,
        instantFeedback: true,
        contextNovelty: 'annotated_intro',
        primaryActionLabel: 'Lanjut ke Latihan Pengenalan',
      };
    case 'guided_practice':
      return {
        mode: 'guided_practice',
        title: 'Guided Practice',
        pedagogicalRole: 'Latihan terstruktur per Question Group dengan panduan strategi & rujukan bukti.',
        hintsAllowed: true,
        strategyBannerVisible: true,
        instantFeedback: true,
        contextNovelty: 'chapter_passage',
        primaryActionLabel: 'Periksa Jawaban & Lihat Bukti',
      };
    case 'mixed_drills':
      return {
        mode: 'mixed_drills',
        title: 'Mixed Drills',
        pedagogicalRole: 'Latihan mandiri lintas keterampilan terkait tanpa ketergantungan pada langkah panduan.',
        hintsAllowed: false,
        strategyBannerVisible: false,
        instantFeedback: true,
        contextNovelty: 'multi_skill_mix',
        primaryActionLabel: 'Kirim Jawaban Drill',
      };
    case 'mastery_challenge':
      return {
        mode: 'mastery_challenge',
        title: 'Mastery Challenge',
        pedagogicalRole: 'Asesmen ketuntasan pada konteks teks baru dengan bantuan minimal (target ≥ 75%).',
        hintsAllowed: false,
        strategyBannerVisible: false,
        instantFeedback: false,
        contextNovelty: 'unseen_transfer',
        primaryActionLabel: 'Kunci Jawaban Tantangan',
      };
  }
}

export interface BankItem {
  id: string;
  title: string;
  stem: string;
  domainId: string;
  domainLabel: string;
  exerciseType: string;
  exerciseTypeLabel: string;
  cefr: 'B2' | 'B2+' | 'C1';
  difficulty: 1 | 2 | 3 | 4;
  groupContext: string;
  chapterLabel: string;
  actionLabel: string;
}

export function filterBankItems(
  items: BankItem[],
  query: string,
  domainId: string,
  exerciseType: string
): BankItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (domainId !== 'all' && item.domainId !== domainId) return false;
    if (exerciseType !== 'all' && item.exerciseType !== exerciseType) return false;
    if (!q) return true;
    const hay = `${item.title} ${item.stem} ${item.domainLabel} ${item.exerciseTypeLabel} ${item.groupContext}`.toLowerCase();
    return hay.includes(q);
  });
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
