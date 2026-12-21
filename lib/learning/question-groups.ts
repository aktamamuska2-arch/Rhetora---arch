import type {
  AttemptRecord,
  ChapterDefinition,
  ExerciseType,
  Passage,
  Question,
} from '@/lib/rhetora/types';
import { EXERCISE_TYPE_LABELS, SKILL_LABELS, STAGE_1_CHAPTERS } from '@/lib/rhetora/curriculum';
import { SEED_QUESTIONS } from '@/lib/rhetora/seed';
import type {
  EvidenceConfidence,
  LearnerGroupState,
  LearningStateKind,
  OrderedQuestionGroup,
  QuestionGroupDefinition,
  RetentionScheduleItem,
} from './types';

/**
 * Maps every curriculum skillId cleanly to a Canonical Competency Graph node ID
 * without duplicating nodes or mutating the frozen canonical graph.
 */
export function resolveCanonicalCompetencyIdForSkill(skillId: string): string {
  const directMap: Record<string, string> = {
    'structure.anatomy': 'comp:structure.anatomy',
    'structure.topic_sentence': 'comp:structure.anatomy',
    'comprehension.main_idea': 'comp:comprehension.main_idea',
    'comprehension.supporting_detail': 'comp:comprehension.main_idea',
    'strategy.skimming': 'comp:comprehension.main_idea',
    'strategy.scanning': 'comp:evidence.selection',
    'cohesion.reference': 'comp:cohesion.reference',
    'cohesion.transitions': 'comp:cohesion.reference',
    'vocab.context': 'comp:vocab.context',
    'vocab.collocation': 'comp:vocab.collocation',
    'paraphrase.recognition': 'comp:paraphrase.recognition',
    'paraphrase.equivalence': 'comp:paraphrase.recognition',
    'syntax.clauses': 'comp:syntax.clauses',
    'syntax.nominalisation': 'comp:syntax.clauses',
    'verification.fact_vs_claim': 'comp:verification.fact_vs_claim',
    'evidence.selection': 'comp:evidence.selection',
  };
  return directMap[skillId] ?? `comp:${skillId}`;
}

function buildGroupPurpose(
  chapter: ChapterDefinition,
  exerciseType: ExerciseType,
  skillLabel: string
): string {
  const map: Record<ExerciseType, string> = {
    matching_headings: `Memetakan fungsi struktural paragraf & topik sentral (${skillLabel}) secara terurut.`,
    multiple_choice: `Menguji pembedaan gagasan utama, parafrase, dan pengecoh dalam ${chapter.title}.`,
    true_false_not_given: `Memverifikasi klaim eksplisit vs kontradiksi vs ketiadaan bukti tanpa asumsi luar.`,
    short_answer: `Melatih ekstraksi fakta & scanning kata kunci sesuai batas kata presisi.`,
    sentence_completion: `Mengidentifikasi kata rujukan & struktur klausa untuk melengkapi proposisi teks.`,
    summary_completion: `Mengenali kesetaraan parafrase & hubungan antargagasan pada ringkasan akademik.`,
    vocabulary_in_context: `Menafsirkan makna kontekstual, polisemi, dan nuansa register akademik.`,
    evidence_identification: `Menunjuk paragraf bukti eksak dan rujukan anaforis antarkalimat.`,
  };
  return map[exerciseType] ?? `Membangun kompetensi ${skillLabel} secara bertahap.`;
}

function compareQuestionsDeterministically(
  a: Question,
  b: Question,
  preferredTypes: ExerciseType[]
): number {
  const aPref = preferredTypes.indexOf(a.type);
  const bPref = preferredTypes.indexOf(b.type);
  const rankA = aPref === -1 ? 99 : aPref;
  const rankB = bPref === -1 ? 99 : bPref;
  if (rankA !== rankB) return rankA - rankB;
  const passageCmp = a.passageId.localeCompare(b.passageId);
  if (passageCmp !== 0) return passageCmp;
  return a.id.localeCompare(b.id);
}

/**
 * Deterministically builds ordered Question Groups for a chapter:
 * Stage -> Chapter -> Competency / Learning Objective -> Question Group -> Ordered Questions.
 * Zero shuffling: groups and their inner questions preserve identical order across runs & reloads.
 */
export function buildChapterQuestionGroups(
  chapter: ChapterDefinition,
  questions: Question[],
  passages: Passage[]
): QuestionGroupDefinition[] {
  const approvedPassageIds = new Set(
    passages.filter((p) => p.validationStatus === 'approved').map((p) => p.id)
  );
  const chapterApproved = questions
    .filter(
      (q) =>
        q.validationStatus === 'approved' &&
        q.chapterId === chapter.id &&
        approvedPassageIds.has(q.passageId)
    )
    .sort((a, b) => compareQuestionsDeterministically(a, b, chapter.preferredTypes));

  // Group strictly by exerciseType within the chapter so different exercise types
  // are never randomly mixed inside one Question Group.
  const buckets = new Map<ExerciseType, Question[]>();
  for (const q of chapterApproved) {
    const list = buckets.get(q.type) ?? [];
    list.push(q);
    buckets.set(q.type, list);
  }

  const orderedTypes: ExerciseType[] = [
    ...chapter.preferredTypes.filter((t) => buckets.has(t)),
    ...[...buckets.keys()]
      .filter((t) => !chapter.preferredTypes.includes(t))
      .sort((a, b) => a.localeCompare(b)),
  ];

  return orderedTypes.map((exerciseType, idx) => {
    const groupQuestions = [...(buckets.get(exerciseType) ?? [])].sort((a, b) => {
      const pCmp = a.passageId.localeCompare(b.passageId);
      if (pCmp !== 0) return pCmp;
      return a.id.localeCompare(b.id);
    });

    const primarySkillId = groupQuestions[0]?.skillId ?? chapter.skillIds[0] ?? 'comprehension.main_idea';
    const skillLabel =
      SKILL_LABELS[primarySkillId] ?? groupQuestions[0]?.skillLabel ?? primarySkillId;
    const typeLabel = EXERCISE_TYPE_LABELS[exerciseType] ?? exerciseType;
    const passageIds = [...new Set(groupQuestions.map((q) => q.passageId))].sort((a, b) =>
      a.localeCompare(b)
    );

    return {
      id: `${chapter.id}-grp-${String(idx + 1).padStart(2, '0')}-${exerciseType}`,
      stage: chapter.stage,
      chapterId: chapter.id,
      chapterNumber: chapter.number,
      competencyId: resolveCanonicalCompetencyIdForSkill(primarySkillId),
      skillId: primarySkillId,
      skillLabel,
      exerciseType,
      groupSequence: idx + 1,
      title: `${typeLabel} · ${skillLabel}`,
      pedagogicalPurpose: buildGroupPurpose(chapter, exerciseType, skillLabel),
      questionIds: groupQuestions.map((q) => q.id),
      passageIds,
      recommendedMinObservations: Math.min(4, Math.max(2, groupQuestions.length)),
    };
  });
}

export function buildAllStageQuestionGroups(
  chapters: ChapterDefinition[],
  questions: Question[],
  passages: Passage[]
): QuestionGroupDefinition[] {
  const sortedChapters = [...chapters].sort((a, b) => a.number - b.number);
  const groups: QuestionGroupDefinition[] = [];
  for (const ch of sortedChapters) {
    groups.push(...buildChapterQuestionGroups(ch, questions, passages));
  }
  return groups;
}

/**
 * Authored deterministic Stage I Question Group catalog derived from canonical Stage I chapters & seed questions.
 */
export const STAGE_1_QUESTION_GROUPS: QuestionGroupDefinition[] = (() => {
  const syntheticSeedPassages: Passage[] = [...new Set(SEED_QUESTIONS.map((q) => q.passageId))].map(
    (id) =>
      ({
        id,
        validationStatus: 'approved',
      }) as Passage
  );
  return buildAllStageQuestionGroups(STAGE_1_CHAPTERS, SEED_QUESTIONS, syntheticSeedPassages);
})();

function deriveConfidence(
  attemptsCount: number,
  distinctQuestions: number,
  distinctPassages: number
): EvidenceConfidence {
  if (attemptsCount < 2) return 'insufficient_evidence';
  if (attemptsCount < 4 || distinctQuestions < 2) return 'tentative';
  if (distinctPassages >= 2 && attemptsCount >= 4) return 'strong';
  return 'moderate';
}

/**
 * Separates learner-scoped state cleanly from static Question Group definitions.
 * Two distinct learners (`learnerId`) maintain completely independent states on the same QuestionGroupDefinition.
 */
export function deriveLearnerGroupState(
  group: QuestionGroupDefinition,
  attempts: AttemptRecord[],
  retentionSchedule: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): LearnerGroupState {
  const questionIdSet = new Set(group.questionIds);
  const relevantAttempts = attempts
    .filter((a) => {
      const attLearner = a.learnerId ?? 'default_learner';
      if (attLearner !== learnerId) return false;
      return a.groupId === group.id || questionIdSet.has(a.questionId);
    })
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));

  const attemptsCount = relevantAttempts.length;
  const correctCount = relevantAttempts.filter((a) => a.correct).length;
  const unassistedCorrectCount = relevantAttempts.filter(
    (a) => a.correct && !a.usedHint && !a.assistanceUsed
  ).length;
  const distinctPassagesAttempted = [...new Set(relevantAttempts.map((a) => a.passageId))];
  const distinctQuestionsAttempted = [...new Set(relevantAttempts.map((a) => a.questionId))];
  const lastPracticedAt =
    relevantAttempts.length > 0
      ? relevantAttempts[relevantAttempts.length - 1].timestamp
      : null;

  const confidence = deriveConfidence(
    attemptsCount,
    distinctQuestionsAttempted.length,
    distinctPassagesAttempted.length
  );

  // Check if any retention schedule item for this group or skill is currently due
  const dueRetention = retentionSchedule.find((item) => {
    if (item.learnerId !== learnerId) return false;
    const matchesTarget = item.groupId === group.id || item.skillId === group.skillId;
    if (!matchesTarget) return false;
    return new Date(item.nextReviewAt).getTime() <= now.getTime();
  });

  const acc = attemptsCount > 0 ? correctCount / attemptsCount : 0;
  const unassistedRate = attemptsCount > 0 ? unassistedCorrectCount / attemptsCount : 0;
  const recent = relevantAttempts.slice(-4);
  const recentAcc = recent.length > 0 ? recent.filter((a) => a.correct).length / recent.length : 0;

  let learningState: LearningStateKind = 'focus';
  if (dueRetention && attemptsCount >= 2) {
    learningState = 'retention';
  } else if (
    attemptsCount >= group.recommendedMinObservations &&
    unassistedRate >= 0.7 &&
    acc >= 0.75 &&
    recentAcc >= 0.75
  ) {
    learningState = 'retention';
  } else if (attemptsCount >= 2 && acc >= 0.5) {
    learningState = 'consolidation';
  } else {
    learningState = 'focus';
  }

  return {
    key: `${learnerId}:${group.id}`,
    learnerId,
    groupId: group.id,
    stage: group.stage,
    chapterId: group.chapterId,
    competencyId: group.competencyId,
    skillId: group.skillId,
    learningState,
    attemptsCount,
    correctCount,
    unassistedCorrectCount,
    distinctPassagesAttempted,
    distinctQuestionsAttempted,
    confidence,
    lastPracticedAt,
    updatedAt: now.toISOString(),
  };
}

export function hydrateOrderedQuestionGroups(
  groups: QuestionGroupDefinition[],
  questions: Question[],
  attempts: AttemptRecord[],
  retentionSchedule: RetentionScheduleItem[],
  learnerId = 'default_learner',
  now: Date = new Date()
): OrderedQuestionGroup[] {
  const qMap = new Map(questions.map((q) => [q.id, q]));

  return groups.map((definition) => {
    const groupQuestions = definition.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is Question => Boolean(q));
    const state = deriveLearnerGroupState(
      definition,
      attempts,
      retentionSchedule,
      learnerId,
      now
    );

    let stateReason = 'Belum ada observasi cukup — masuk fase Focus untuk pemahaman awal.';
    if (state.learningState === 'focus' && state.attemptsCount > 0) {
      const pct = Math.round((state.correctCount / state.attemptsCount) * 100);
      stateReason = `Akurasi saat ini ${pct}% (${state.attemptsCount} percobaan) — perlu pendalaman terfokus.`;
    } else if (state.learningState === 'consolidation') {
      const pct = Math.round((state.correctCount / Math.max(1, state.attemptsCount)) * 100);
      stateReason = `Mulai stabil (${pct}%), perkuat kemandirian & konsistensi lintas bacaan.`;
    } else if (state.learningState === 'retention') {
      stateReason = 'Kompetensi siap dijaga dalam jadwal pengulangan berjarak jangka panjang.';
    }

    return {
      definition,
      questions: groupQuestions,
      learnerState: state.learningState,
      stateReason,
    };
  });
}
