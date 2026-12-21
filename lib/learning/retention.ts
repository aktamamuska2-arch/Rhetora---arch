import type { AttemptRecord } from '@/lib/rhetora/types';
import { SKILL_LABELS } from '@/lib/rhetora/curriculum';
import type { RetentionScheduleItem, RetentionStatus } from './types';

export const DEFAULT_RETENTION_INTERVALS_DAYS = [1, 3, 7, 14, 30];

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function addDaysIso(baseDate: Date, days: number): string {
  return new Date(baseDate.getTime() + days * MS_PER_DAY).toISOString();
}

export function buildRecallPromptForSkill(skillId: string, skillLabel: string): string {
  const prompts: Record<string, string> = {
    'structure.anatomy': 'Ingat kembali perbedaan kalimat topik dengan kalimat elaborasi/bukti dalam paragraf.',
    'structure.topic_sentence': 'Identifikasi posisi klaim utama paragraf sebelum contoh kuantitatif.',
    'comprehension.main_idea': 'Pisahkan inti argumen penulis dari detail contoh yang sempit.',
    'comprehension.supporting_detail': 'Verifikasi apakah sebuah fakta benar-benar mendukung klaim utama.',
    'strategy.skimming': 'Petakan fungsi tiap paragraf secara cepat sebelum membaca detail.',
    'strategy.scanning': 'Temukan jangkar sinonim atau angka target tanpa membaca ulang seluruh paragraf.',
    'cohesion.reference': 'Lacak entitas yang dirujuk kata penunjuk ("this shift", "such measures") ke kalimat sebelumnya.',
    'cohesion.transitions': 'Perhatikan arah logis penanda konsesi ("nevertheless", "while") antar klausa.',
    'vocab.context': 'Tebak makna kata polisemis memakai arah sentimen dan definisi konteks.',
    'vocab.collocation': 'Pilih pasangan kolokasi akademik yang tepat sesuai register bacaan.',
    'paraphrase.recognition': 'Waspadai pergeseran kuantifier ("some" → "all") dan modalitas ("may" → "will").',
    'paraphrase.equivalence': 'Cocokkan struktur aktif–pasif dan nominalisasi tanpa terjebak kata kembar.',
    'syntax.clauses': 'Tutup klausa sisipan di antara koma untuk menemukan subjek–predikat utama.',
    'syntax.nominalisation': 'Urai frasa benda abstrak kembali ke proses sebab–akibatnya.',
    'verification.fact_vs_claim': 'Bedakan FALSE (kontradiksi eksplisit) dari NOT GIVEN (bukti tidak memadai).',
    'evidence.selection': 'Kunci paragraf & kutipan persis yang mendukung atau membantah klaim.',
  };
  return prompts[skillId] ?? `Tinjau ulang prinsip inti dan bukti teks untuk ${skillLabel}.`;
}

export function deriveRetentionStatus(
  item: Pick<RetentionScheduleItem, 'nextReviewAt' | 'lastStatus' | 'reviewCount'>,
  now: Date = new Date()
): RetentionStatus {
  const isDue = new Date(item.nextReviewAt).getTime() <= now.getTime();
  if (item.lastStatus === 'struggle') return isDue ? 'due' : 'needs_reinforcement';
  if (isDue) return 'due';
  if (item.reviewCount >= 2 && item.lastStatus === 'unassisted_success') return 'strengthened';
  return 'scheduled';
}

export function updateRetentionScheduleItem(
  existing: RetentionScheduleItem | undefined,
  params: {
    learnerId?: string;
    skillId: string;
    skillLabel?: string;
    chapterId: string;
    groupId?: string;
    score: number;
    correct: boolean;
    usedHint: boolean;
    practicedAt: Date;
    intervalsDays?: number[];
  }
): RetentionScheduleItem {
  const learnerId = params.learnerId ?? 'default_learner';
  const intervals =
    params.intervalsDays && params.intervalsDays.length > 0
      ? params.intervalsDays
      : existing?.intervalsDays ?? DEFAULT_RETENTION_INTERVALS_DAYS;
  const skillLabel =
    params.skillLabel ?? existing?.skillLabel ?? SKILL_LABELS[params.skillId] ?? params.skillId;

  const isUnassistedSuccess = params.correct && params.score >= 0.75 && !params.usedHint;
  const isAssistedSuccess = params.correct || params.score >= 0.6;

  let nextIdx = existing?.intervalIndex ?? 0;
  let lastStatus: RetentionScheduleItem['lastStatus'] = 'struggle';
  let dueReason = `Jadwal pengulangan pertama untuk memperkuat ${skillLabel}.`;

  if (isUnassistedSuccess) {
    nextIdx = existing ? Math.min(intervals.length - 1, existing.intervalIndex + 1) : 1;
    lastStatus = 'unassisted_success';
    dueReason = `Recall mandiri berhasil — interval diperpanjang ke ${intervals[nextIdx]} hari.`;
  } else if (isAssistedSuccess) {
    nextIdx = existing ? existing.intervalIndex : 0;
    lastStatus = 'assisted_success';
    dueReason = `Berhasil dengan petunjuk/parsial — pertahankan interval ${intervals[nextIdx]} hari agar makin mandiri.`;
  } else {
    nextIdx = existing ? Math.max(0, existing.intervalIndex - 1) : 0;
    lastStatus = 'struggle';
    dueReason = `Terjadi kendala saat recall — interval diperpendek ke ${intervals[nextIdx]} hari untuk konsolidasi ulang.`;
  }

  const currentIntervalDays = intervals[nextIdx] ?? intervals[0];
  const nextReviewAt = addDaysIso(params.practicedAt, currentIntervalDays);
  const reviewCount = (existing?.reviewCount ?? 0) + 1;

  const draft: RetentionScheduleItem = {
    id: `${learnerId}:${params.skillId}`,
    learnerId,
    competencyKey: params.skillId,
    skillId: params.skillId,
    skillLabel,
    chapterId: params.chapterId,
    groupId: params.groupId ?? existing?.groupId,
    intervalIndex: nextIdx,
    intervalsDays: intervals,
    currentIntervalDays,
    lastPracticedAt: params.practicedAt.toISOString(),
    nextReviewAt,
    reviewCount,
    lastStatus,
    retentionStatus: 'scheduled',
    dueReason,
    promptToRecall: buildRecallPromptForSkill(params.skillId, skillLabel),
  };

  draft.retentionStatus = deriveRetentionStatus(draft, params.practicedAt);
  return draft;
}

export function refreshRetentionScheduleStates(
  items: RetentionScheduleItem[],
  now: Date = new Date()
): RetentionScheduleItem[] {
  return items.map((item) => {
    const status = deriveRetentionStatus(item, now);
    const isDue = new Date(item.nextReviewAt).getTime() <= now.getTime();
    let dueReason = item.dueReason;
    if (isDue) {
      const daysOverdue = Math.max(
        0,
        Math.floor((now.getTime() - new Date(item.lastPracticedAt).getTime()) / MS_PER_DAY)
      );
      dueReason =
        item.lastStatus === 'struggle'
          ? `Perlu penguatan ulang: sebelumnya ada kesalahan dan jeda ${daysOverdue} hari.`
          : `Jatuh tempo tinjauan berjarak (${daysOverdue} hari sejak latihan terakhir, interval ${item.currentIntervalDays} hari).`;
    }
    return {
      ...item,
      retentionStatus: status,
      dueReason,
    };
  });
}

export function getDueRetentionItems(
  items: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): RetentionScheduleItem[] {
  const refreshed = refreshRetentionScheduleStates(
    items.filter((i) => i.learnerId === learnerId),
    now
  );
  return refreshed
    .filter((i) => new Date(i.nextReviewAt).getTime() <= now.getTime())
    .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt));
}

export function getUpcomingRetentionItems(
  items: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): RetentionScheduleItem[] {
  const refreshed = refreshRetentionScheduleStates(
    items.filter((i) => i.learnerId === learnerId),
    now
  );
  return refreshed
    .filter((i) => new Date(i.nextReviewAt).getTime() > now.getTime())
    .sort((a, b) => a.nextReviewAt.localeCompare(b.nextReviewAt));
}

/**
 * Safely seeds initial retention schedule items from historical AttemptRecords
 * when upgrading from Rhetora V1.0–V1.3 without losing any user progress.
 */
export function backfillRetentionFromAttempts(
  existingItems: RetentionScheduleItem[],
  attempts: AttemptRecord[],
  learnerId = 'default_learner',
  now: Date = new Date()
): RetentionScheduleItem[] {
  const byId = new Map<string, RetentionScheduleItem>();
  for (const item of existingItems) {
    byId.set(item.id, item);
  }

  const orderedAttempts = [...attempts]
    .filter((a) => (a.learnerId ?? 'default_learner') === learnerId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  for (const att of orderedAttempts) {
    const id = `${learnerId}:${att.skillId}`;
    const existing = byId.get(id);
    // Do not overwrite if already up-to-date or newer than this attempt
    if (existing && existing.lastPracticedAt >= att.timestamp) continue;
    const updated = updateRetentionScheduleItem(existing, {
      learnerId,
      skillId: att.skillId,
      chapterId: att.chapterId,
      groupId: att.groupId,
      score: att.score,
      correct: att.correct,
      usedHint: att.usedHint,
      practicedAt: new Date(att.timestamp),
    });
    byId.set(id, updated);
  }

  return refreshRetentionScheduleStates([...byId.values()], now);
}
