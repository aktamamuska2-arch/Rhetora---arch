import type { AttemptRecord, SkillMasteryRecord } from '@/lib/rhetora/types';
import { SKILL_LABELS } from '@/lib/rhetora/curriculum';
import type {
  EvidenceConfidence,
  LearningStateKind,
  MasteryEvidenceAssessment,
  RetentionScheduleItem,
} from './types';

export const MASTERY_POLICY = {
  minAttemptsForMastery: 4,
  minDistinctQuestions: 3,
  minDistinctPassages: 2,
  minUnassistedAccuracy: 0.75,
  minRecentAccuracy: 0.75,
};

/**
 * Computes transparent, evidence-grounded mastery assessment.
 * Refuses to mark a skill as mastered from a single easy or hint-assisted item.
 */
export function evaluateSkillEvidenceMastery(
  skillId: string,
  chapterId: string,
  attempts: AttemptRecord[],
  retentionItems: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): MasteryEvidenceAssessment {
  const relevant = attempts
    .filter((a) => (a.learnerId ?? 'default_learner') === learnerId && a.skillId === skillId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const skillLabel = SKILL_LABELS[skillId] ?? skillId;
  const totalAttempts = relevant.length;
  const distinctQuestions = new Set(relevant.map((a) => a.questionId)).size;
  const distinctPassages = new Set(relevant.map((a) => a.passageId)).size;

  if (totalAttempts === 0) {
    return {
      skillId,
      skillLabel,
      chapterId,
      totalAttempts: 0,
      distinctQuestions: 0,
      distinctPassages: 0,
      overallAccuracy: 0,
      unassistedAccuracy: 0,
      hintRate: 0,
      recentAccuracy: 0,
      transferVerified: false,
      confidence: 'insufficient_evidence',
      learningState: 'focus',
      masteryReady: false,
      summary: 'Belum ada observasi latihan pada kompetensi ini.',
    };
  }

  const overallAccuracy = relevant.filter((a) => a.correct).length / totalAttempts;
  const unassisted = relevant.filter((a) => !a.usedHint && !a.assistanceUsed);
  const unassistedAccuracy =
    unassisted.length > 0
      ? unassisted.filter((a) => a.correct).length / unassisted.length
      : 0;
  const hintRate = relevant.filter((a) => a.usedHint || a.assistanceUsed).length / totalAttempts;

  const recent = relevant.slice(-4);
  const recentAccuracy = recent.filter((a) => a.correct).length / recent.length;

  let confidence: EvidenceConfidence = 'insufficient_evidence';
  if (totalAttempts >= 2 && distinctQuestions >= 2) {
    confidence = distinctPassages >= 2 && totalAttempts >= 4 ? 'strong' : 'moderate';
  } else if (totalAttempts >= 2) {
    confidence = 'tentative';
  }

  const transferVerified =
    distinctPassages >= 2 &&
    unassisted.filter((a) => a.correct).length >= 2 &&
    recentAccuracy >= 0.75;

  const masteryReady =
    totalAttempts >= MASTERY_POLICY.minAttemptsForMastery &&
    distinctQuestions >= MASTERY_POLICY.minDistinctQuestions &&
    distinctPassages >= MASTERY_POLICY.minDistinctPassages &&
    unassisted.length >= 2 &&
    unassistedAccuracy >= MASTERY_POLICY.minUnassistedAccuracy &&
    recentAccuracy >= MASTERY_POLICY.minRecentAccuracy;

  const retentionItem = retentionItems.find(
    (r) => r.learnerId === learnerId && r.skillId === skillId
  );
  const isDueForRetention =
    Boolean(retentionItem) &&
    new Date(retentionItem!.nextReviewAt).getTime() <= now.getTime();

  let learningState: LearningStateKind = 'focus';
  if (isDueForRetention && totalAttempts >= 2) {
    learningState = 'retention';
  } else if (masteryReady) {
    learningState = 'retention';
  } else if (totalAttempts >= 2 && overallAccuracy >= 0.5) {
    learningState = 'consolidation';
  } else {
    learningState = 'focus';
  }

  let summary = '';
  if (confidence === 'insufficient_evidence') {
    summary = `Bukti belum memadai (${totalAttempts} observasi, ${distinctPassages} teks). Dibutuhkan minimal ${MASTERY_POLICY.minAttemptsForMastery} soal dari >= 2 teks sebelum diklaim dikuasai.`;
  } else if (masteryReady) {
    summary = `Penguasaan kuat lintas ${distinctPassages} teks (${Math.round(unassistedAccuracy * 100)}% mandiri). Siap dijaga lewat Long-Term Retention.`;
  } else if (learningState === 'consolidation') {
    summary = `Tahap Consolidation (${Math.round(overallAccuracy * 100)}% di ${distinctPassages} teks). Perkuat performa tanpa petunjuk pada teks baru.`;
  } else {
    summary = `Tahap Focus (${Math.round(overallAccuracy * 100)}% akurasi). Latih pemahaman inti dan verifikasi bukti paragraf.`;
  }

  return {
    skillId,
    skillLabel,
    chapterId,
    totalAttempts,
    distinctQuestions,
    distinctPassages,
    overallAccuracy,
    unassistedAccuracy,
    hintRate,
    recentAccuracy,
    transferVerified,
    confidence,
    learningState,
    masteryReady,
    summary,
  };
}

export function assessAllSkillMasteries(
  skills: SkillMasteryRecord[],
  attempts: AttemptRecord[],
  retentionItems: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): MasteryEvidenceAssessment[] {
  const seenSkillMap = new Map<string, string>();
  for (const s of skills) {
    seenSkillMap.set(s.skillId, s.chapterId);
  }
  for (const a of attempts) {
    if ((a.learnerId ?? 'default_learner') === learnerId && !seenSkillMap.has(a.skillId)) {
      seenSkillMap.set(a.skillId, a.chapterId);
    }
  }

  return [...seenSkillMap.entries()].map(([skillId, chapterId]) =>
    evaluateSkillEvidenceMastery(skillId, chapterId, attempts, retentionItems, learnerId, now)
  );
}
