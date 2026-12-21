import type {
  AttemptRecord,
  DifficultyLevel,
  ErrorCategory,
  MasteryState,
  Question,
  SkillMasteryRecord,
} from './types';
import { SKILL_LABELS } from './curriculum';

export const ADAPTIVE_CONFIG = {
  forgottenAfterDays: 14,
  masteredMinAttempts: 4,
  masteredAccuracyThreshold: 0.8,
  strugglingAccuracyThreshold: 0.55,
  recentWindowSize: 6,
};

export const ERROR_CATEGORY_LABELS: Record<ErrorCategory, string> = {
  tfng_false_vs_not_given: 'Tertukar antara FALSE dan NOT GIVEN',
  tfng_true_vs_not_given: 'Tertukar antara TRUE dan NOT GIVEN',
  tfng_polarity: 'Salah membaca kontradiksi TRUE/FALSE',
  evidence_mismatch: 'Salah memilih paragraf bukti',
  word_limit_exceeded: 'Melebihi batas kata yang diizinkan',
  paraphrase_gap: 'Belum menangkap parafrase teks',
  vocabulary_nuance: 'Nuansa kosakata kontekstual',
  heading_main_vs_detail: 'Memilih detail sempit alih-alih ide paragraf',
  distractor_trap: 'Terjebak opsi pengecoh',
  incomplete_answer: 'Jawaban belum diisi',
};

export function deriveMasteryState(
  record: Pick<SkillMasteryRecord, 'attempts' | 'correctCount' | 'recentOutcomes' | 'lastPracticedAt'>,
  now: Date = new Date()
): MasteryState {
  if (record.attempts === 0) return 'DEVELOPING';

  const lastDate = new Date(record.lastPracticedAt);
  const diffDays = (now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24);
  if (record.attempts >= ADAPTIVE_CONFIG.masteredMinAttempts && diffDays >= ADAPTIVE_CONFIG.forgottenAfterDays) {
    return 'FORGOTTEN';
  }

  const recent = record.recentOutcomes.slice(-ADAPTIVE_CONFIG.recentWindowSize);
  const recentAcc = recent.length > 0 ? recent.filter(Boolean).length / recent.length : 0;
  const overallAcc = record.correctCount / record.attempts;

  if (
    record.attempts >= ADAPTIVE_CONFIG.masteredMinAttempts &&
    recentAcc >= ADAPTIVE_CONFIG.masteredAccuracyThreshold &&
    overallAcc >= 0.72
  ) {
    return 'MASTERED';
  }

  if (record.attempts >= 2 && recentAcc < ADAPTIVE_CONFIG.strugglingAccuracyThreshold) {
    return 'STRUGGLING';
  }

  return 'DEVELOPING';
}

export function updateSkillMastery(
  existing: SkillMasteryRecord | undefined,
  attempt: AttemptRecord,
  skillLabel?: string
): SkillMasteryRecord {
  const prevAttempts = existing?.attempts ?? 0;
  const prevCorrect = existing?.correctCount ?? 0;
  const prevHints = existing?.totalHintsUsed ?? 0;
  const prevAvgTime = existing?.avgResponseTimeMs ?? 0;
  const nextAttempts = prevAttempts + 1;
  const nextRecent = [...(existing?.recentOutcomes ?? []), attempt.correct].slice(
    -ADAPTIVE_CONFIG.recentWindowSize
  );

  const nextAvgTime = Math.round(
    (prevAvgTime * prevAttempts + attempt.responseTimeMs) / nextAttempts
  );

  const updated: SkillMasteryRecord = {
    skillId: attempt.skillId,
    label: skillLabel ?? existing?.label ?? SKILL_LABELS[attempt.skillId] ?? attempt.skillId,
    chapterId: attempt.chapterId,
    attempts: nextAttempts,
    correctCount: prevCorrect + (attempt.correct ? 1 : 0),
    recentOutcomes: nextRecent,
    totalHintsUsed: prevHints + (attempt.usedHint ? 1 : 0),
    avgResponseTimeMs: nextAvgTime,
    lastPracticedAt: attempt.timestamp,
    lastErrorCategory: attempt.correct ? existing?.lastErrorCategory : attempt.errorCategory,
    state: 'DEVELOPING',
  };

  updated.state = deriveMasteryState(updated, new Date(attempt.timestamp));
  return updated;
}

/**
 * Rewards meaningful accuracy and difficulty without ever penalising wrong answers.
 */
export function calculateExerciseXp(
  correct: boolean,
  score: number,
  difficulty: DifficultyLevel,
  usedHint: boolean,
  isMasteryChallenge: boolean
): number {
  if (!correct && score <= 0) {
    // Effort acknowledgment only — never subtracts XP or punishes learners.
    return 2;
  }
  const base = 10 + difficulty * 3;
  const hintMultiplier = usedHint ? 0.8 : 1;
  const challengeMultiplier = isMasteryChallenge ? 1.35 : 1;
  return Math.max(4, Math.round(base * Math.max(0.4, score) * hintMultiplier * challengeMultiplier));
}

export interface AdaptiveRecommendation {
  skillId: string;
  label: string;
  state: MasteryState;
  reasonId: string;
  chapterId: string;
  recommendedQuestions: Question[];
}

export function buildAdaptiveRecommendations(
  skills: SkillMasteryRecord[],
  questions: Question[],
  recentAttempts: AttemptRecord[],
  limit = 4
): AdaptiveRecommendation[] {
  const approved = questions.filter((q) => q.validationStatus === 'approved');
  const recentlyAnsweredIds = new Set(
    recentAttempts.slice(-12).map((a) => a.questionId)
  );

  const priorityRank: Record<MasteryState, number> = {
    STRUGGLING: 4,
    FORGOTTEN: 3,
    DEVELOPING: 2,
    MASTERED: 1,
  };

  const sorted = [...skills]
    .filter((s) => s.attempts > 0)
    .sort((a, b) => {
      const stateDiff = priorityRank[b.state] - priorityRank[a.state];
      if (stateDiff !== 0) return stateDiff;
      const accA = a.correctCount / a.attempts;
      const accB = b.correctCount / b.attempts;
      return accA - accB;
    })
    .slice(0, limit);

  return sorted.map((skill) => {
    const matching = approved.filter((q) => q.skillId === skill.skillId);
    const freshFirst = [
      ...matching.filter((q) => !recentlyAnsweredIds.has(q.id)),
      ...matching.filter((q) => recentlyAnsweredIds.has(q.id)),
    ].slice(0, 5);

    const acc = Math.round((skill.correctCount / skill.attempts) * 100);
    let reasonId = `Akurasi saat ini ${acc}%. Perkuat konsistensi pada konteks teks berbeda.`;
    if (skill.state === 'STRUGGLING') {
      const errLabel = skill.lastErrorCategory
        ? ERROR_CATEGORY_LABELS[skill.lastErrorCategory]
        : 'kesalahan berulang';
      reasonId = `Perlu latihan terarah (${acc}%): pola tersering adalah ${errLabel.toLowerCase()}.`;
    } else if (skill.state === 'FORGOTTEN') {
      reasonId = 'Sudah cukup lama tidak ditinjau. Lakukan penyegaran singkat.';
    } else if (skill.state === 'MASTERED') {
      reasonId = `Dikuasai stabil (${acc}%). Pertahankan dengan konteks baru.`;
    }

    return {
      skillId: skill.skillId,
      label: skill.label,
      state: skill.state,
      reasonId,
      chapterId: skill.chapterId,
      recommendedQuestions: freshFirst,
    };
  });
}

/**
 * Estimates an internal learning indicator ONLY — never an official IELTS or CEFR certification.
 */
export function estimateInternalProficiency(accuracyPercent: number): {
  cefrIndicator: string;
  bandIndicator: string;
} {
  if (accuracyPercent >= 90) return { cefrIndicator: 'C1+ (Indikator)', bandIndicator: '7.5 – 8.0' };
  if (accuracyPercent >= 80) return { cefrIndicator: 'C1 (Indikator)', bandIndicator: '7.0 – 7.5' };
  if (accuracyPercent >= 70) return { cefrIndicator: 'B2+ tinggi (Indikator)', bandIndicator: '6.5' };
  if (accuracyPercent >= 55) return { cefrIndicator: 'B2+ (Indikator)', bandIndicator: '5.5 – 6.0' };
  return { cefrIndicator: 'B2 fondasi (Indikator)', bandIndicator: '5.0 – 5.5' };
}
